import path from 'node:path';
import type { OwnRun, ServerEvent } from '@dev-cockpit/shared';
import type { query } from '@anthropic-ai/claude-agent-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp, type App } from '../../app.js';
import { ClaudeAgentSdkClient } from '../../llm/claude-agent-sdk.client.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { LlmError, type LlmClient } from '../../llm/llm-client.js';
import { makeTempHome } from '../../test/temp-home.js';
import { AgentDisabledError, AgentRunError, ClaudeOffError, type AgentJob } from './agent-runner.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { llm?: LlmClient; demo?: boolean; home?: string; offline?: boolean } = {}) {
  const llm = options.llm ?? new DemoLlmClient();
  const demoLlm = llm as DemoLlmClient;
  const app = await createApp({
    config: {
      port: 4000,
      home: options.home ?? temp.create(),
      demo: options.demo ?? false,
      offline: options.offline,
    },
    system: { openTerminal: async () => undefined },
    llm: options.demo ? undefined : llm,
  });
  apps.push(app);
  return { app, llm: demoLlm };
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const summarySchema = z.object({ summary: z.string(), tags: z.array(z.string()) });
const job: AgentJob<z.infer<typeof summarySchema>> = {
  agent: 'scribe',
  kind: 'log',
  task: 'scribe.meeting-log',
  title: 'Log họp · Sprint Review',
  system: 'Bạn là Scribe.',
  prompt: 'Tóm tắt transcript sau…',
  schema: summarySchema,
};

describe('AgentRunner', () => {
  it('runs a job with the model and effort from Settings and records the run', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => ({
      output: { summary: 'Chốt demo 27/11', tags: ['sprint'] },
      costUsd: 0.02,
      tokens: 41_000,
      durationMs: 120_000,
      contextPercent: 6,
    }));
    const events: ServerEvent[] = [];
    app.bus.subscribe((event) => events.push(event));

    const { output, run } = await app.agents.run(job);

    expect(output).toEqual({ summary: 'Chốt demo 27/11', tags: ['sprint'] });
    expect(run).toMatchObject({
      agent: 'scribe',
      kind: 'log',
      key: 'LOG',
      title: 'Log họp · Sprint Review',
      status: 'done',
      model: 'Haiku 5.5',
      effort: 'low',
      costUsd: 0.02,
      tokens: 41_000,
      durationMs: 120_000,
      contextPercent: 6,
      error: null,
    });
    expect(llm.requests[0]).toMatchObject({
      task: 'scribe.meeting-log',
      model: 'claude-haiku-5-5',
      effort: 'low',
      system: 'Bạn là Scribe.',
      title: 'LOG · Scribe',
    });
    expect(llm.requests[0]?.schema).toMatchObject({ type: 'object', required: ['summary', 'tags'] });
    // Claude Code refuses a schema that names a JSON Schema dialect.
    expect(llm.requests[0]?.schema).not.toHaveProperty('$schema');
    expect(llm.requests[0]?.tools).toBeUndefined();
    // running → done
    expect(events.filter((event) => event.type === 'own-runs.changed')).toHaveLength(2);
  });

  it('follows a model change made on the Settings screen', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => ({ output: { summary: '', tags: [] } }));
    app.settings.update({ models: { scribe: 'Opus 5.5' }, efforts: { scribe: 'xhigh' } });

    const { run } = await app.agents.run(job);
    expect(run).toMatchObject({ model: 'Opus 5.5', effort: 'xhigh' });
    expect(llm.requests[0]).toMatchObject({ model: 'claude-opus-5-5', effort: 'xhigh' });
  });

  it('gives only read-only tools, and only when the job names a folder to read', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => ({ output: { summary: '', tags: [] } }));
    const folder = path.join(temp.create(), 'logs');

    await app.agents.run({ ...job, readFrom: folder });
    expect(llm.requests[0]).toMatchObject({ cwd: folder, tools: ['Read', 'Glob', 'Grep'] });
  });

  it('refuses to run an agent that is switched off, without recording a run', async () => {
    const { app, llm } = await start();
    app.settings.update({ on: { scribe: false } });

    await expect(app.agents.run(job)).rejects.toBeInstanceOf(AgentDisabledError);
    expect(app.agents.isEnabled('scribe')).toBe(false);
    expect(app.ownRuns.list()).toEqual([]);
    expect(llm.requests).toEqual([]);
  });

  it('treats every agent as switched off while the server is offline', async () => {
    const { app, llm } = await start({ offline: true });

    expect(app.agents.isEnabled('scribe')).toBe(false);
    await expect(app.agents.run(job)).rejects.toBeInstanceOf(ClaudeOffError);
    expect(app.ownRuns.list()).toEqual([]);
    expect(llm.requests).toEqual([]);
  });

  it('marks the run failed when Claude fails', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => {
      throw new LlmError('Chưa đăng nhập Claude Code');
    });

    const error = await app.agents.run(job).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AgentRunError);
    expect((error as AgentRunError).message).toBe('Chưa đăng nhập Claude Code');
    expect(app.ownRuns.list()[0]).toMatchObject({ status: 'failed', error: 'Chưa đăng nhập Claude Code' });
  });

  it('marks the run failed when an agent never answers, instead of leaving it running', async () => {
    const hanging = (() => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    })) as unknown as typeof query;
    const { app } = await start({ llm: new ClaudeAgentSdkClient({ query: hanging, inactivityMs: 60_000 }) });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    const outcome = app.agents.run(job).catch((caught: unknown) => caught);
    await vi.advanceTimersByTimeAsync(60_000);
    const error = await outcome;
    vi.useRealTimers();

    expect(error).toBeInstanceOf(AgentRunError);
    expect((error as AgentRunError).message).toBe('Agent không phản hồi trong 1 phút');
    expect(app.ownRuns.list()[0]).toMatchObject({
      status: 'failed',
      error: 'Agent không phản hồi trong 1 phút',
    });
    expect(app.ownRuns.list().filter((run) => run.status === 'running')).toEqual([]);
  });

  it('marks the run failed when the answer does not match the schema', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => ({ output: { summary: 42 } }));

    await expect(app.agents.run(job)).rejects.toThrow('Kết quả của agent không đúng định dạng');
    expect(app.ownRuns.list()[0]?.status).toBe('failed');
  });
});

describe('own runs', () => {
  it('lists runs newest first and lets the caller describe what a run produced', async () => {
    const { app, llm } = await start();
    llm.register('scribe.meeting-log', () => ({ output: { summary: '', tags: [] } }));
    const first = await app.agents.run(job);
    const second = await app.agents.run({ ...job, title: 'Log họp · Daily' });
    app.ownRuns.describe(first.run.id, ['meeting_sprint-review_20261120.md'], 'Log đầy đủ + tóm tắt');

    const list = (await app.server.inject({ method: 'GET', url: '/api/own-runs' })).json() as OwnRun[];
    expect(list.map((run) => run.id)).toEqual([second.run.id, first.run.id]);
    expect(list[1]).toMatchObject({
      outputs: ['meeting_sprint-review_20261120.md'],
      end: 'Log đầy đủ + tóm tắt',
      status: 'done',
    });
  });

  it('fails runs left running by a previous server process', async () => {
    const home = temp.create();
    const first = await start({ home });
    first.app.ownRuns.start({
      agent: 'supervisor',
      kind: 'grade',
      title: 'Đánh giá',
      model: 'Fable 5.2',
      effort: 'high',
      startedAt: new Date(),
    });
    await first.app.server.close();
    apps.length = 0;

    const second = await start({ home });
    expect(second.app.ownRuns.list()[0]).toMatchObject({
      status: 'failed',
      error: 'Server dừng khi agent đang chạy',
    });
  });

  it('demo mode lists the dashboard-agent runs of the design and never calls Claude', async () => {
    const { app } = await start({ demo: true });
    const list = app.ownRuns.list();
    expect(list.map((run) => [run.key, run.agent])).toEqual([
      ['PLAN', 'planner'],
      ['ASSIST', 'assistant'],
      ['PLAN', 'planner'],
      ['PLAN', 'planner'],
      ['GRADE', 'supervisor'],
      ['PLAN', 'planner'],
      ['PLAN', 'planner'],
      ['LOG', 'scribe'],
    ]);
    expect(list.filter((run) => run.status === 'waiting').map((run) => run.id)).toEqual(['pl3']);
    expect(list.find((run) => run.key === 'GRADE')).toMatchObject({
      costUsd: 9.4,
      tokens: 880_000,
      contextPercent: 44,
    });
    await expect(app.agents.run(job)).rejects.toThrow('Không có dữ liệu mẫu cho scribe.meeting-log');
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Clock } from '../../clock.js';
import { DbHandle, IN_MEMORY, migrate } from '../../db/database.js';
import { KvRepo, kvMigrations } from '../../db/kv.repo.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { LlmError, LlmTimeoutError } from '../../llm/llm-client.js';
import { EventBus } from '../../realtime/event-bus.js';
import { SettingsService } from '../settings/settings.service.js';
import { AgentRunner, type AgentJob } from './agent-runner.js';
import { AgentSessionsRepo, agentSessionsMigrations, contextLimit } from './agent-sessions.js';
import { OwnRunsService, ownRunsMigrations } from './own-runs.service.js';

const dbs: DbHandle[] = [];
afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
});

const schema = z.object({ reply: z.string() });

function harness() {
  let current = new Date(2026, 10, 22, 9, 0, 0);
  const clock: Clock = { now: () => new Date(current) };
  const db = new DbHandle(IN_MEMORY);
  dbs.push(db);
  migrate(db.get(), [...kvMigrations, ...ownRunsMigrations, ...agentSessionsMigrations]);
  const bus = new EventBus();
  const settings = new SettingsService(new KvRepo(db), bus);
  const runs = new OwnRunsService(db, bus);
  const llm = new DemoLlmClient();
  let session = 0;
  let contextTokens = 10_000;
  llm.register('assistant.chat', (request) => ({
    output: { reply: `trả lời ${request.prompt}` },
    sessionId: request.resume ?? `s-${++session}`,
    tokens: 1_000,
    costUsd: 0.01,
    durationMs: 2_000,
    contextPercent: 5,
    contextTokens,
    contextWindow: 1_000_000,
  }));
  const agents = new AgentRunner(settings, llm, runs, clock, true, new AgentSessionsRepo(db));
  const ask = (prompt: string, session: AgentJob<unknown>['session']) =>
    agents.run({
      agent: 'assistant',
      kind: 'assist',
      task: 'assistant.chat',
      title: prompt,
      system: 'Bạn là Trợ lý.',
      prompt,
      schema,
      session,
    });
  return {
    llm,
    runs,
    settings,
    ask,
    setNow: (date: Date) => (current = date),
    setContextTokens: (tokens: number) => (contextTokens = tokens),
  };
}

const CHAT = { key: 'assistant.chat', newEachDay: true, sameRun: true };

describe('continued sessions', () => {
  it('continues the same session and adds every answer to one run', async () => {
    const h = harness();
    const first = await h.ask('câu 1', CHAT);
    const second = await h.ask('câu 2', CHAT);

    expect(h.llm.requests.map((request) => request.resume)).toEqual([undefined, 's-1']);
    expect(second.run.id).toBe(first.run.id);
    expect(h.runs.list()).toHaveLength(1);
    expect(second.run).toMatchObject({
      title: 'câu 1',
      status: 'done',
      sessionId: 's-1',
      tokens: 2_000,
      durationMs: 4_000,
    });
    expect(second.run.costUsd).toBeCloseTo(0.02);
  });

  it('starts a new session on a new day', async () => {
    const h = harness();
    await h.ask('hôm qua', CHAT);
    h.setNow(new Date(2026, 10, 23, 8, 0, 0));
    const today = await h.ask('hôm nay', CHAT);

    expect(h.llm.requests[1]?.resume).toBeUndefined();
    expect(today.run.sessionId).toBe('s-2');
    expect(h.runs.list()).toHaveLength(2);
  });

  it('starts a new session when the context nears the limit', async () => {
    const h = harness();
    h.setContextTokens(contextLimit(1_000_000));
    await h.ask('dài', CHAT);
    h.setContextTokens(10_000);
    await h.ask('mới', CHAT);

    expect(h.llm.requests[1]?.resume).toBeUndefined();
    expect(contextLimit(1_000_000)).toBe(300_000);
    expect(contextLimit(200_000)).toBe(140_000);
  });

  it('starts a new session when the model changes', async () => {
    const h = harness();
    await h.ask('câu 1', CHAT);
    h.settings.update({ models: { ...h.settings.getAll().models, assistant: 'Opus 5.5' } });
    await h.ask('câu 2', CHAT);

    expect(h.llm.requests[1]?.resume).toBeUndefined();
  });

  it('keeps one run per job without sameRun, while continuing the session', async () => {
    const h = harness();
    const first = await h.ask('đề xuất 1', { key: 'planner:task-1' });
    const second = await h.ask('đề xuất 2', { key: 'planner:task-1' });
    await h.ask('task khác', { key: 'planner:task-2' });

    expect(h.llm.requests.map((request) => request.resume)).toEqual([undefined, 's-1', undefined]);
    expect(second.run.id).not.toBe(first.run.id);
    expect(h.runs.list()).toHaveLength(3);
  });

  it('answers in a new session when the old one cannot be continued, and keeps the old run as it was', async () => {
    const h = harness();
    const first = await h.ask('câu 1', CHAT);
    const answer = h.llm['answers'].get('assistant.chat')!;
    h.llm.register('assistant.chat', (request) => {
      if (request.resume) throw new LlmError('No conversation found with session ID: s-1');
      return answer(request);
    });
    const second = await h.ask('câu 2', CHAT);

    expect(h.llm.requests.map((request) => request.resume)).toEqual([undefined, 's-1', undefined]);
    expect(second.run.id).not.toBe(first.run.id);
    expect(h.runs.get(first.run.id)).toMatchObject({ status: 'done', error: null, tokens: 1_000 });
    expect(second.run).toMatchObject({ status: 'done', sessionId: 's-2' });
  });

  it('does not retry an agent that was given up on: that would only wait again', async () => {
    const h = harness();
    await h.ask('câu 1', CHAT);
    h.llm.register('assistant.chat', () => {
      throw new LlmTimeoutError('Agent không phản hồi trong 10 phút');
    });
    const error = await h.ask('câu 2', CHAT).catch((caught: unknown) => caught);

    expect((error as Error).message).toBe('Agent không phản hồi trong 10 phút');
    // One attempt in the continued session, none in a new one.
    expect(h.llm.requests.map((request) => request.resume)).toEqual([undefined, 's-1']);
    expect(h.runs.list().filter((run) => run.status === 'failed')).toHaveLength(1);
    // The session is kept, so the next message can still continue it.
    h.llm.register('assistant.chat', (request) => ({
      output: { reply: 'ok' },
      sessionId: request.resume ?? 's-9',
      tokens: 1,
      costUsd: 0,
      durationMs: 1,
      contextPercent: 1,
    }));
    await h.ask('câu 3', CHAT);
    expect(h.llm.requests.at(-1)?.resume).toBe('s-1');
  });

  it('starts a new session every time when the job does not ask to continue one', async () => {
    const h = harness();
    await h.ask('a', undefined);
    await h.ask('b', undefined);
    expect(h.llm.requests.map((request) => request.resume)).toEqual([undefined, undefined]);
    expect(h.runs.list()).toHaveLength(2);
  });
});

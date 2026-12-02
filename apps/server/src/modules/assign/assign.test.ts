import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { AssignDraft, AssignRequest, JiraIssue, PullRequest } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { makeTempHome } from '../../test/temp-home.js';
import type { AgentSessionOpener, AgentSessionOptions } from './agent-session-opener.js';
import { prRef, slug } from './assign.service.js';

const temp = makeTempHome();
const apps: App[] = [];

afterEach(async () => {
  vi.useRealTimers();
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const ISSUE: JiraIssue = {
  key: 'PROJ-150',
  title: 'Thêm rate limit cho API đăng nhập',
  type: 'Task',
  priority: 'Cao',
  status: 'To Do',
  statusCategory: 'todo',
  due: '2026-11-25',
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: 'https://acme.atlassian.net/browse/PROJ-150',
  mine: true,
};

const pr = (number: number, detail: Partial<PullRequest> = {}): PullRequest => ({
  number,
  title: 'Thông báo realtime cho người chơi',
  repo: 'acme/gameboard-web',
  url: `https://github.com/acme/gameboard-web/pull/${number}`,
  author: 'quanghuy',
  branch: 'feature/PROJ-145-notify',
  ticket: 'PROJ-145',
  ci: 'pass',
  review: 'mine',
  mergedAt: null,
  meta: 'PROJ-145 · của quanghuy',
  ...detail,
});

class FakeOpener implements AgentSessionOpener {
  readonly opened: { cwd: string; options: AgentSessionOptions }[] = [];
  async open(cwd: string, options: AgentSessionOptions): Promise<void> {
    this.opened.push({ cwd, options });
  }
}

async function start(options: { workspace?: boolean; demo?: boolean } = {}) {
  const workspace = temp.create();
  for (const repo of ['gameboard-api', 'gameboard-web']) {
    mkdirSync(path.join(workspace, repo, '.git'), { recursive: true });
  }
  const opener = new FakeOpener();
  const llm = new DemoLlmClient();
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: options.demo ?? false },
    system: { openTerminal: async () => undefined },
    llm: options.demo ? undefined : llm,
    agentSessions: opener,
  });
  apps.push(app);
  if (!options.demo) {
    if (options.workspace !== false) {
      await app.server.inject({
        method: 'POST',
        url: '/api/storage/change-folder',
        payload: { target: 'workspace', folder: workspace },
      });
    }
    app.jira.replace([ISSUE], new Date());
    app.prs.replace([pr(218), pr(219, { ci: 'fail', review: 'open', ticket: null, branch: 'fix/e2e' })]);
  }
  const draft = async (source: string, ref: string) => {
    const response = await app.server.inject({
      method: 'GET',
      url: `/api/assign/draft?source=${source}&ref=${encodeURIComponent(ref)}`,
    });
    return { status: response.statusCode, body: response.json() as AssignDraft };
  };
  const assign = (payload: AssignRequest) =>
    app.server.inject({ method: 'POST', url: '/api/assign', payload });
  return { app, opener, llm, draft, assign, workspace };
}

const request = (detail: Partial<AssignRequest> = {}): AssignRequest => ({
  source: 'jira',
  ref: 'PROJ-150',
  kind: 'Làm ticket',
  agent: { kind: 'session' },
  model: 'Opus 5.5',
  effort: 'high',
  repo: 'gameboard-api',
  branch: 'feature/PROJ-150-them-rate-limit',
  instructions: 'Làm ticket theo quy trình của plugin',
  startAt: null,
  ...detail,
});

describe('the "Giao cho agent" dialog', () => {
  it('fills in a Jira ticket: a Claude Code session in a workspace repository, and the dashboard agents', async () => {
    const { draft } = await start();
    const { status, body } = await draft('jira', 'PROJ-150');

    expect(status).toBe(200);
    expect(body.task).toEqual({
      chip: 'Jira · Task',
      key: 'PROJ-150',
      title: 'Thêm rate limit cho API đăng nhập',
      meta: 'Ưu tiên Cao · To Do · hạn 25/11',
    });
    expect(body.kind).toBe('Làm ticket');
    expect(body.suggested).toEqual({ kind: 'session' });
    expect(body.session).toMatchObject({ name: 'Claude Code', model: 'Opus 5.5', effort: 'high' });
    expect(body.sessionName).toBe('PROJ-150');
    expect(body.repos).toEqual(['gameboard-api', 'gameboard-web']);
    expect(body.own.map((option) => [option.name, option.model])).toEqual([
      ['Supervisor', 'Opus 5.5'],
      ['Scribe', 'Haiku 5.5'],
      ['Planner', 'Sonnet 5.5'],
      ['Assistant', 'Haiku 5.5'],
    ]);
    expect(body.branch).toBe('feature/PROJ-150-them-rate-limit-cho-api-dang-nhap');
    expect(body.steps).toContain('1. Đọc ticket PROJ-150: Thêm rate limit cho API đăng nhập');
  });

  it('fills in a PR to review with its repository first, and a failing PR as a CI fix', async () => {
    const { draft } = await start();
    const review = (await draft('pr', prRef(pr(218)))).body;
    expect(review.kind).toBe('Review PR');
    expect(review.task).toMatchObject({ chip: 'PR · chờ bạn review', key: '#218' });
    expect(review.repos).toEqual(['gameboard-web', 'gameboard-api']);
    expect(review.sessionName).toBe('PROJ-145');
    expect(review.branch).toBe('feature/PROJ-145-notify');
    expect(review.steps).toContain('không tự gửi lên GitHub');

    const fix = (await draft('pr', prRef(pr(219)))).body;
    expect(fix.kind).toBe('Sửa CI lỗi');
    expect(fix.task.chip).toBe('PR · CI lỗi');
    expect(fix.sessionName).toBe('PR #219');
  });

  it('suggests a read-only agent when the workspace has no repository, and answers 404 for unknown work', async () => {
    const { draft } = await start({ workspace: false });
    const { body } = await draft('jira', 'PROJ-150');
    expect(body.repos).toEqual([]);
    expect(body.suggested).toEqual({ kind: 'own', agent: 'supervisor' });
    expect((await draft('jira', 'PROJ-999')).status).toBe(404);
  });
});

describe('handing work to a Claude Code session', () => {
  it('opens a session in the repository with the model, effort, a name and the work as its first message', async () => {
    const { assign, opener, workspace } = await start();
    const response = await assign(request());

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      state: 'started',
      title: 'Đã mở session PROJ-150',
      meta: 'Opus 5.5 · high · gameboard-api · feature/PROJ-150-them-rate-limit',
    });
    expect(opener.opened).toEqual([
      {
        cwd: path.join(workspace, 'gameboard-api'),
        options: {
          model: 'claude-opus-5-5',
          effort: 'high',
          name: 'PROJ-150',
          prompt: [
            'Làm ticket PROJ-150: Thêm rate limit cho API đăng nhập',
            'Link: https://acme.atlassian.net/browse/PROJ-150',
            'Branch: feature/PROJ-150-them-rate-limit',
            '',
            'Làm ticket theo quy trình của plugin',
          ].join('\n'),
        },
      },
    ]);
  });

  it('uses the model chosen for this hand-over, and names a PR session after its ticket', async () => {
    const { assign, opener, workspace } = await start();
    await assign(
      request({
        source: 'pr',
        ref: prRef(pr(218)),
        kind: 'Review PR',
        model: 'Sonnet 5.5',
        effort: 'medium',
        repo: 'gameboard-web',
        branch: 'feature/PROJ-145-notify',
      }),
    );
    expect(opener.opened[0]).toMatchObject({
      cwd: path.join(workspace, 'gameboard-web'),
      options: { name: 'PROJ-145', model: 'claude-sonnet-5-5', effort: 'medium' },
    });
    expect(opener.opened[0]?.options.prompt).toContain(
      'Link: https://github.com/acme/gameboard-web/pull/218',
    );
  });

  it('refuses a repository outside the workspace, a missing repository and a malformed request', async () => {
    const { assign, opener } = await start();
    expect((await assign(request({ repo: 'other-repo' }))).statusCode).toBe(400);
    expect((await assign(request({ repo: '..' }))).statusCode).toBe(400);
    expect((await assign(request({ repo: null }))).statusCode).toBe(400);
    expect((await assign(request({ branch: 'feature/x; rm -rf /' }))).statusCode).toBe(400);
    expect(opener.opened).toEqual([]);
  });

  it('keeps work for later and starts it once when its time comes', async () => {
    // The app reads the time from its clock: fix it at mid-morning, so that 23:59 is later and 00:00 has
    // passed whatever the real time is.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 10, 0));
    const { app, assign, opener } = await start();
    const response = await assign(request({ startAt: '23:59' }));
    expect(response.json()).toMatchObject({ state: 'scheduled', title: 'Đã lên lịch PROJ-150' });
    expect(opener.opened).toEqual([]);

    app.db.get().prepare("UPDATE assign_jobs SET start_at = '00:00'").run();
    await app.assign.runDue();
    expect(opener.opened).toHaveLength(1);
    await app.assign.runDue();
    expect(opener.opened).toHaveLength(1);
  });
});

describe('handing work to a dashboard agent', () => {
  it('runs it read-only with the chosen model, and posts the answer in the assistant conversation', async () => {
    const { app, assign, llm, opener } = await start();
    llm.register('assign.run', () => ({ output: { reply: 'Ticket cần thêm middleware rate limit.' } }));
    const response = await assign(
      request({
        kind: 'Đọc và tóm tắt',
        agent: { kind: 'own', agent: 'assistant' },
        model: 'Sonnet 5.5',
        effort: 'low',
        repo: null,
        branch: null,
      }),
    );
    expect(response.json()).toEqual({
      state: 'running',
      title: 'Đang chạy PROJ-150 · Assistant',
      meta: 'Sonnet 5.5 · low · chỉ đọc',
    });
    await app.assign.idle();

    expect(opener.opened).toEqual([]);
    expect(llm.requests[0]).toMatchObject({
      task: 'assign.run',
      model: 'claude-sonnet-5-5',
      effort: 'low',
      tools: ['Read', 'Glob', 'Grep'],
    });
    expect(llm.requests[0]?.prompt).toContain('Làm ticket theo quy trình của plugin');
    expect(app.ownRuns.list()[0]).toMatchObject({
      agent: 'assistant',
      title: 'PROJ-150 · Đọc và tóm tắt',
      model: 'Sonnet 5.5',
    });
    expect(app.assistant.messages().at(-1)?.text).toBe(
      'PROJ-150 · Assistant:\nTicket cần thêm middleware rate limit.',
    );
  });
});

describe('demo mode', () => {
  it('fills in the sample ticket with the sample repositories and pretends to open the session', async () => {
    const { draft, assign, opener } = await start({ demo: true });
    const { body } = await draft('jira', 'PROJ-150');
    expect(body.suggested).toEqual({ kind: 'session' });
    expect(body.repos).toEqual(['gameboard-api', 'gameboard-web', 'platform-infra']);
    const response = await assign(request());
    expect(response.json()).toMatchObject({ state: 'started', title: 'Đã mở session PROJ-150' });
    expect(opener.opened).toEqual([]);
  });
});

describe('slug', () => {
  it('keeps branch names short and ASCII', () => {
    expect(slug('Thêm rate limit cho API đăng nhập')).toBe('them-rate-limit-cho-api-dang-nhap');
    expect(slug('Đổi   tên --- bảng')).toBe('doi-ten-bang');
    expect(slug('x'.repeat(60))).toHaveLength(40);
  });
});

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { AssignDraft, AssignRequest, JiraIssue, PullRequest, Team } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { makeTempHome } from '../../test/temp-home.js';
import type { AgentSessionOpener, AgentSessionOptions } from './agent-session-opener.js';
import { prRef, slug } from './assign.service.js';

const temp = makeTempHome();
const apps: App[] = [];

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const agent = (name: string, model: string, role = `vai trò ${name}`) => ({
  name,
  model,
  role,
  file: `agents/${name.toLowerCase().replace(' ', '-')}.md`,
});

const GAME: Team = {
  id: 'game',
  name: 'Team Game',
  plugin: 'aidd-game',
  path: '~/.claude/plugins/aidd-game',
  repos: ['gameboard-api', 'gameboard-web'],
  flow: '',
  agents: [agent('Develop', 'Sonnet 5.5'), agent('QA', 'Sonnet 5.5'), agent('Team Lead', 'Opus 5.5')],
  scannedAt: null,
};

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

async function start(options: { team?: boolean; demo?: boolean } = {}) {
  const workspace = temp.create();
  for (const repo of ['gameboard-api', 'gameboard-web']) {
    mkdirSync(path.join(workspace, repo, '.git'), { recursive: true });
  }
  const opener = new FakeOpener();
  const llm = new DemoLlmClient();
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: options.demo ?? false },
    system: { pickFolder: async () => workspace, openTerminal: async () => undefined },
    llm: options.demo ? undefined : llm,
    agentSessions: opener,
  });
  apps.push(app);
  if (!options.demo) {
    await app.server.inject({
      method: 'POST',
      url: '/api/storage/change-folder',
      payload: { target: 'workspace' },
    });
    if (options.team !== false) app.teams.insert({ ...GAME, pluginDir: path.join(workspace, 'aidd-game') });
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
  agent: { kind: 'team', teamId: 'game', agent: 'Team Lead' },
  model: 'Opus 5.5',
  effort: 'high',
  repo: 'gameboard-api',
  branch: 'feature/PROJ-150-them-rate-limit',
  instructions: 'Làm ticket theo luồng của plugin',
  startAt: null,
  ...detail,
});

describe('the "Giao cho agent" dialog', () => {
  it('fills in a Jira ticket: Team Lead of the team first, the team agents in phase order, the dashboard agents', async () => {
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
    expect(body.suggested).toEqual({ kind: 'team', teamId: 'game', agent: 'Team Lead' });
    expect(body.teams[0]?.agents.map((option) => [option.name, option.model, option.effort])).toEqual([
      ['Team Lead', 'Opus 5.5', 'high'],
      ['Develop', 'Sonnet 5.5', 'high'],
      ['QA', 'Sonnet 5.5', 'high'],
    ]);
    expect(body.teams[0]?.repos).toEqual(['gameboard-api', 'gameboard-web']);
    expect(body.own.map((option) => [option.name, option.model])).toEqual([
      ['Supervisor', 'Opus 5.5'],
      ['Scribe', 'Haiku 5.5'],
      ['Planner', 'Sonnet 5.5'],
      ['Assistant', 'Haiku 5.5'],
    ]);
    expect(body.branch).toBe('feature/PROJ-150-them-rate-limit-cho-api-dang-nhap');
    expect(body.steps).toContain('1. Đọc ticket PROJ-150: Thêm rate limit cho API đăng nhập');
  });

  it('fills in a PR to review with Develop and its repository first, and a failing PR as a CI fix', async () => {
    const { draft } = await start();
    const review = (await draft('pr', prRef(pr(218)))).body;
    expect(review.kind).toBe('Review PR');
    expect(review.task).toMatchObject({ chip: 'PR · chờ bạn review', key: '#218' });
    expect(review.suggested).toEqual({ kind: 'team', teamId: 'game', agent: 'Develop' });
    expect(review.teams[0]?.repos).toEqual(['gameboard-web', 'gameboard-api']);
    expect(review.branch).toBe('feature/PROJ-145-notify');
    expect(review.steps).toContain('không tự gửi lên GitHub');

    const fix = (await draft('pr', prRef(pr(219)))).body;
    expect(fix.kind).toBe('Sửa CI lỗi');
    expect(fix.task.chip).toBe('PR · CI lỗi');
  });

  it('suggests no agent when no AIDD team is set up, and answers 404 for unknown work', async () => {
    const { draft } = await start({ team: false });
    const { body } = await draft('jira', 'PROJ-150');
    expect(body.teams).toEqual([]);
    expect(body.suggested).toBeNull();
    expect((await draft('jira', 'PROJ-999')).status).toBe(404);
  });
});

describe('handing work to an agent of a team', () => {
  it('opens a Claude Code session in the repository with the agent, model, effort and a name Agent & phase recognises', async () => {
    const { assign, opener, workspace } = await start();
    const response = await assign(request());

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      state: 'started',
      title: 'Đã mở session PROJ-150 · Team Lead',
      meta: 'Opus 5.5 · high · gameboard-api · feature/PROJ-150-them-rate-limit',
    });
    expect(opener.opened).toEqual([
      {
        cwd: path.join(workspace, 'gameboard-api'),
        options: {
          agent: 'aidd-game:team-lead',
          model: 'claude-opus-5-5',
          effort: 'high',
          name: 'PROJ-150 · Team Lead',
          prompt:
            'Làm ticket PROJ-150: Thêm rate limit cho API đăng nhập\nBranch: feature/PROJ-150-them-rate-limit\n\nLàm ticket theo luồng của plugin',
        },
      },
    ]);
  });

  it('names a PR review after its Jira ticket, so the session joins that run', async () => {
    const { assign, opener } = await start();
    await assign(
      request({
        source: 'pr',
        ref: prRef(pr(218)),
        kind: 'Review PR',
        agent: { kind: 'team', teamId: 'game', agent: 'Develop' },
        model: 'Sonnet 5.5',
        repo: 'gameboard-web',
        branch: 'feature/PROJ-145-notify',
      }),
    );
    expect(opener.opened[0]?.options).toMatchObject({
      name: 'PROJ-145 · Develop',
      agent: 'aidd-game:develop',
    });
  });

  it("refuses a repository that is not the team's, an unknown agent and a malformed request", async () => {
    const { assign, opener } = await start();
    expect((await assign(request({ repo: 'other-repo' }))).statusCode).toBe(400);
    expect(
      (await assign(request({ agent: { kind: 'team', teamId: 'game', agent: 'Design' } }))).statusCode,
    ).toBe(400);
    expect((await assign(request({ branch: 'feature/x; rm -rf /' }))).statusCode).toBe(400);
    expect(opener.opened).toEqual([]);
  });

  it('keeps work for later and starts it when its time comes', async () => {
    const { app, assign, opener } = await start();
    const response = await assign(request({ startAt: '23:59' }));
    expect(response.json()).toMatchObject({ state: 'scheduled', title: 'Đã lên lịch PROJ-150 · Team Lead' });
    expect(opener.opened).toEqual([]);

    app.db.get().prepare("UPDATE assign_jobs SET start_at = '00:00'").run();
    await app.assign.runDue();
    expect(opener.opened).toHaveLength(1);
    await app.assign.runDue();
    expect(opener.opened).toHaveLength(1);
  });
});

describe('a plugin that is not shaped like an AIDD team (agent-skills)', () => {
  // As scanned from the real plugin: no repositories declared, no model in the agents' front matter,
  // and no Team Lead / Develop roles.
  const SKILLS: Team = {
    id: 'agent-skills',
    name: 'Team Agent Skills',
    plugin: 'agent-skills',
    path: '~/.claude/plugins/agent-skills',
    repos: [],
    flow: '',
    agents: ['Accessibility Auditor', 'Code Reviewer', 'Security Auditor', 'Test Engineer'].map((name) =>
      agent(name, '—'),
    ),
    scannedAt: null,
  };

  it('offers every workspace repository, suggests the reviewer for a review, and says the model is not from the plugin', async () => {
    const { app, draft, assign, opener, workspace } = await start({ team: false });
    app.teams.insert({ ...SKILLS, pluginDir: path.join(workspace, 'agent-skills') });

    const review = (await draft('pr', prRef(pr(218)))).body;
    expect(review.teams[0]?.repos).toEqual(['gameboard-web', 'gameboard-api']);
    expect(review.suggested).toEqual({ kind: 'team', teamId: 'agent-skills', agent: 'Code Reviewer' });
    expect(review.teams[0]?.agents[0]).toMatchObject({ model: 'Sonnet 5.5', modelUnset: true });
    expect(review.teams[0]?.agents.find((option) => option.name === 'Code Reviewer')?.flag).toBe(
      'agent-skills:code-reviewer',
    );

    const response = await assign(
      request({
        source: 'pr',
        ref: prRef(pr(218)),
        kind: 'Review PR',
        agent: { kind: 'team', teamId: 'agent-skills', agent: 'Code Reviewer' },
        model: 'Sonnet 5.5',
        repo: 'gameboard-web',
        branch: 'feature/PROJ-145-notify',
      }),
    );
    expect(response.statusCode).toBe(200);
    expect(opener.opened[0]).toMatchObject({
      cwd: path.join(workspace, 'gameboard-web'),
      options: { agent: 'agent-skills:code-reviewer', name: 'PROJ-145 · Code Reviewer' },
    });
    expect(
      (
        await assign(
          request({
            agent: { kind: 'team', teamId: 'agent-skills', agent: 'Code Reviewer' },
            repo: 'not-in-workspace',
          }),
        )
      ).statusCode,
    ).toBe(400);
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
    expect(llm.requests[0]?.prompt).toContain('Làm ticket theo luồng của plugin');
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
  it('fills in the sample ticket and pretends to open the session', async () => {
    const { draft, assign, opener } = await start({ demo: true });
    const { body } = await draft('jira', 'PROJ-150');
    expect(body.suggested).toEqual({ kind: 'team', teamId: 'game', agent: 'Team Lead' });
    const repo = body.teams[0]?.repos[0] ?? null;
    const response = await assign(request({ repo }));
    expect(response.json()).toMatchObject({ state: 'started' });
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

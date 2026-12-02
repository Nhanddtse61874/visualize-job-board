import type { AgentRun, JiraBoard, JiraIssue, TicketWork } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { DEMO_NOW, fixedClock } from '../../clock.js';
import { makeTempHome } from '../../test/temp-home.js';
import { boardRunsByTicket, JiraBoardService, type JiraBoardSources } from './jira-board.service.js';

const temp = makeTempHome();
const apps: App[] = [];

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const ticket = (key: string, change: Partial<JiraIssue> = {}): JiraIssue => ({
  key,
  title: `Việc ${key}`,
  type: 'Task',
  priority: 'TB',
  status: 'To Do',
  statusCategory: 'todo',
  due: null,
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: `https://acme.atlassian.net/browse/${key}`,
  mine: true,
  assignee: 'Nhan',
  ...change,
});

const role = (name: string) => ({
  id: name.toLowerCase(),
  name,
  model: 'Sonnet 5.5',
  color: '#7FB2FF',
  icon: '',
  task: '',
});
const phase = (
  name: string,
  st: AgentRun['phases'][number]['st'],
  change: Partial<AgentRun['phases'][number]> = {},
) => ({
  role: role(name),
  st,
  startedAt: st === 'pending' ? null : '2026-11-20T02:00:00.000Z',
  durationMs: st === 'pending' ? null : 600_000,
  tokens: st === 'pending' ? null : 1000,
  costUsd: st === 'pending' ? null : 0.5,
  contextPercent: null,
  rounds: 1,
  out: [],
  error: null,
  sessionId: st === 'pending' ? null : `session-${name}`,
  settledAt: null,
  ...change,
});
const run = (
  key: string,
  type: string,
  phases: AgentRun['phases'],
  change: Partial<AgentRun> = {},
): AgentRun => ({
  id: `run-${key}-${type}`,
  lead: false,
  manual: 0,
  team: 'Game',
  plugin: 'aidd',
  parent: null,
  key,
  job: null,
  title: key,
  type,
  date: '2026-11-20',
  end: '',
  doneAt: null,
  loops: [],
  phases,
  handoffs: phases.slice(1).map(() => ({ st: 'pending' as const, at: null, files: [] })),
  ...change,
});

function sources(change: Partial<JiraBoardSources> = {}): JiraBoardSources {
  return {
    mine: () => [],
    project: async () => null,
    projects: () => [],
    work: () => new Map(),
    runs: () => new Map(),
    syncedAt: () => '2026-11-20T03:13:00.000Z',
    ...change,
  };
}
const clock = fixedClock(DEMO_NOW);

describe('boardRunsByTicket', () => {
  it("groups ticket runs by key, newest first, and leaves out the dashboard's own agents", () => {
    const older = run('PROJ-1', 'Task', [phase('Claude Code', 'failed', { error: 'rate_limit' })], {
      id: 'old',
      date: '2026-11-18',
    });
    const newer = run(
      'PROJ-1',
      'Task',
      [phase('Design', 'done'), phase('Develop', 'running'), phase('QA', 'pending')],
      { id: 'new' },
    );
    const byKey = boardRunsByTicket([older, newer, run('ASSIST', 'Assist', [phase('Assistant', 'done')])]);

    expect([...byKey.keys()]).toEqual(['PROJ-1']);
    expect(byKey.get('PROJ-1')?.map((entry) => entry.id)).toEqual(['new', 'old']);
    expect(byKey.get('PROJ-1')?.[0]?.phases).toEqual([
      {
        name: 'Design',
        model: 'Sonnet 5.5',
        state: 'done',
        durationMs: 600_000,
        tokens: 1000,
        costUsd: 0.5,
        error: null,
        sessionId: 'session-Design',
      },
      expect.objectContaining({ name: 'Develop', state: 'running' }),
      expect.objectContaining({ name: 'QA', state: 'pending', sessionId: null }),
    ]);
    expect(byKey.get('PROJ-1')?.[1]?.phases[0]).toMatchObject({ state: 'failed', error: 'rate_limit' });
  });

  it('shows a finished phase whose handoff waits for the user as waiting, and a skipped one as not reached', () => {
    const waiting = run(
      'PROJ-2',
      'Sub-task',
      [phase('Design', 'done'), phase('Develop', 'pending'), phase('QA', 'skipped')],
      {
        handoffs: [
          { st: 'waiting', at: null, files: ['design.md'] },
          { st: 'pending', at: null, files: [] },
        ],
      },
    );
    expect(
      boardRunsByTicket([waiting])
        .get('PROJ-2')?.[0]
        ?.phases.map((entry) => entry.state),
    ).toEqual(['waiting', 'pending', 'pending']);
  });

  it('shows a last phase that waits for review as waiting', () => {
    const review = run('PROJ-3', 'Task', [phase('Claude Code', 'waiting')]);
    expect(
      boardRunsByTicket([review])
        .get('PROJ-3')?.[0]
        ?.phases.map((entry) => entry.state),
    ).toEqual(['waiting']);
  });
});

describe('JiraBoardService', () => {
  it('lists my tickets with their agent state and runs', async () => {
    const work = new Map<string, TicketWork>([
      ['PROJ-1', { status: 'running', text: 'Develop · đang chạy' }],
    ]);
    const board = await new JiraBoardService(
      sources({
        mine: () => [
          ticket('PROJ-1'),
          ticket('PROJ-2'),
          ticket('PROJ-3', { type: 'Sub-task', parentKey: 'PROJ-2' }),
          ticket('PROJ-4', { type: 'Sub-task', parentKey: 'PROJ-2', mine: false, assignee: undefined }),
          ticket('PROJ-5', {
            status: 'Done',
            statusCategory: 'done',
            resolvedAt: '2026-11-18T03:00:00.000Z',
          }),
        ],
        work: () => work,
        runs: () => boardRunsByTicket([run('PROJ-1', 'Task', [phase('Develop', 'running')])]),
      }),
      clock,
    ).get('mine');

    expect(board).toMatchObject({
      scope: 'mine',
      projects: [],
      site: 'acme.atlassian.net',
      jql: 'assignee = currentUser() AND (statusCategory != Done OR resolved >= -14d)',
      today: '2026-11-20',
      syncedAt: '2026-11-20T03:13:00.000Z',
    });
    expect(board.searchUrl).toBe(
      `https://acme.atlassian.net/issues/?jql=${encodeURIComponent('assignee = currentUser() AND (statusCategory != Done OR resolved >= -14d)')}`,
    );
    expect(
      board.tickets.map((entry) => [
        entry.key,
        entry.work.status,
        entry.work.text,
        entry.assignee,
        entry.runs.length,
      ]),
    ).toEqual([
      ['PROJ-1', 'running', 'Develop · đang chạy', 'Nhan', 1],
      ['PROJ-2', 'idle', 'Chưa chạy agent', 'Nhan', 0],
      ['PROJ-3', 'you', 'Bạn làm', 'Nhan', 0],
      ['PROJ-4', 'idle', 'Chưa chạy', null, 0],
      ['PROJ-5', 'done', 'Xong', 'Nhan', 0],
    ]);
  });

  it('lists every ticket of the configured projects, marking the ones that are mine', async () => {
    const board = await new JiraBoardService(
      sources({
        mine: () => [ticket('KAN-1')],
        projects: () => ['KAN'],
        project: async () => [
          ticket('KAN-1', { mine: false }),
          ticket('KAN-2', { mine: false, assignee: 'Minh Anh' }),
        ],
      }),
      clock,
    ).get('project');

    expect(board.jql).toBe('project in (KAN) AND (statusCategory != Done OR resolved >= -14d)');
    expect(board.projects).toEqual(['KAN']);
    expect(board.tickets.map((entry) => [entry.key, entry.mine, entry.assignee])).toEqual([
      ['KAN-1', true, 'Nhan'],
      ['KAN-2', false, 'Minh Anh'],
    ]);
  });

  it('has nothing to show for "Cả project" until projects are configured', async () => {
    const board = await new JiraBoardService(sources({ mine: () => [ticket('KAN-1')] }), clock).get(
      'project',
    );
    expect(board).toMatchObject({ scope: 'project', projects: [], tickets: [] });
  });
});

describe('routes', () => {
  async function start(demo: boolean): Promise<App> {
    const app = await createApp({
      config: { port: 4000, home: temp.create(), demo },
      system: { openTerminal: async () => undefined },
      jiraSource: { listMyIssues: async () => [] },
      openUrl: async () => undefined,
    });
    apps.push(app);
    return app;
  }
  const board = async (app: App, query = ''): Promise<JiraBoard> =>
    (await app.server.inject({ method: 'GET', url: `/api/jira-board${query}` })).json() as JiraBoard;

  it('serves the board, empty before Jira was read, and rejects an unknown scope', async () => {
    const app = await start(false);
    expect(await board(app)).toMatchObject({ scope: 'mine', site: '', searchUrl: null, tickets: [] });
    expect((await app.server.inject({ method: 'GET', url: '/api/jira-board?scope=all' })).statusCode).toBe(
      400,
    );
  });

  it('demo mode shows the Jira screen of the design', async () => {
    const app = await start(true);
    const mine = await board(app);
    const review = mine.tickets.find((entry) => entry.key === 'PROJ-151');
    expect(review?.work).toEqual({ status: 'waiting', text: 'Claude Code xong · chờ bạn duyệt' });
    expect(review?.runs[0]?.phases.map((entry) => [entry.name, entry.state])).toEqual([
      ['Claude Code', 'waiting'],
    ]);
    const open = mine.tickets.filter((entry) => entry.statusCategory !== 'done');
    expect(open.filter((entry) => entry.type !== 'Sub-task')).toHaveLength(7);
    expect(open.filter((entry) => entry.type === 'Sub-task')).toHaveLength(7);
    expect(mine.tickets.filter((entry) => entry.statusCategory === 'done')).toHaveLength(7);
    expect(mine.tickets.find((entry) => entry.key === 'PROJ-153')).toMatchObject({
      due: '2026-11-18',
      work: { status: 'failed', text: 'Claude Code · lỗi' },
    });
    expect(
      mine.tickets
        .find((entry) => entry.key === 'PROJ-149')
        ?.runs[0]?.phases.map((entry) => [entry.name, entry.state]),
    ).toEqual([
      ['Design', 'done'],
      ['Develop', 'done'],
      ['QA', 'failed'],
    ]);

    const project = await board(app, '?scope=project');
    expect(project.projects).toEqual(['PROJ']);
    expect([...new Set(project.tickets.map((entry) => entry.assignee))]).toEqual(
      expect.arrayContaining(['Minh Anh', 'Quang Huy', 'Thu Trang']),
    );

    const description = await app.server.inject({
      method: 'GET',
      url: '/api/jira/issues/PROJ-149/description',
    });
    expect(description.json().description).toContain('Viết test E2E cho luồng vào lobby');
  });
});

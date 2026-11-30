import type { BoardRun, BoardTicket, JiraBoard } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildJiraView,
  EMPTY_FILTERS,
  type DescriptionState,
  type JiraActions,
  type JiraUiState,
} from './jira.view';

const NOW = new Date(2026, 10, 20, 10, 15);

const ticket = (key: string, change: Partial<BoardTicket> = {}): BoardTicket => ({
  key,
  title: `Việc ${key}`,
  type: 'Task',
  priority: 'TB',
  status: 'To Do',
  statusCategory: 'todo',
  due: null,
  parentKey: null,
  resolvedAt: null,
  sprint: 'Sprint 23',
  url: `https://acme.atlassian.net/browse/${key}`,
  mine: true,
  assignee: 'Nhan',
  work: { status: 'idle', text: 'Chưa chạy agent' },
  runs: [],
  ...change,
});

const run: BoardRun = {
  id: 'run-1',
  date: '2026-11-20',
  phases: [
    {
      name: 'Design',
      model: 'Opus 5.5',
      state: 'done',
      durationMs: 720_000,
      tokens: 470_000,
      costUsd: 0.84,
      error: null,
      sessionId: 's-design',
    },
    {
      name: 'Develop',
      model: 'Sonnet 5.5',
      state: 'done',
      durationMs: 1_320_000,
      tokens: 1_100_000,
      costUsd: 2.1,
      error: null,
      sessionId: 's-dev',
    },
    {
      name: 'QA',
      model: 'Sonnet 5.5',
      state: 'failed',
      durationMs: 900_000,
      tokens: 640_000,
      costUsd: 1.2,
      error: '3/24 test fail',
      sessionId: 's-qa',
    },
  ],
};

const TICKETS: BoardTicket[] = [
  ticket('PROJ-150', { priority: 'Cao', due: '2026-11-20' }),
  ticket('PROJ-153', { due: '2026-11-18', work: { status: 'failed', text: 'Claude Code · lỗi' } }),
  ticket('PROJ-140', {
    type: 'Story',
    priority: 'Cao',
    status: 'In Progress',
    statusCategory: 'doing',
    due: '2026-11-25',
    work: { status: 'waiting', text: 'Team Lead ✓ · 1 chờ bạn · 1 lỗi' },
  }),
  ticket('PROJ-149', {
    type: 'Sub-task',
    priority: 'Cao',
    status: 'In Progress',
    statusCategory: 'doing',
    parentKey: 'PROJ-140',
    due: '2026-11-21',
    work: { status: 'failed', text: 'QA · lỗi 3/24 test' },
    runs: [run],
  }),
  ticket('PROJ-152', { type: 'Sub-task', parentKey: 'PROJ-140', priority: 'Thấp' }),
  ticket('PROJ-131', {
    type: 'Story',
    status: 'Done',
    statusCategory: 'done',
    resolvedAt: new Date(2026, 10, 18, 16).toISOString(),
    work: { status: 'done', text: 'Xong' },
  }),
  ticket('PROJ-155', { mine: false, assignee: 'Minh Anh', due: '2026-11-27' }),
];

function board(change: Partial<JiraBoard> = {}): JiraBoard {
  return {
    scope: 'mine',
    projects: ['PROJ'],
    site: 'acme.atlassian.net',
    jql: 'assignee = currentUser() AND (statusCategory != Done OR resolved >= -14d)',
    searchUrl: 'https://acme.atlassian.net/issues/?jql=x',
    today: '2026-11-20',
    syncedAt: new Date(2026, 10, 20, 10, 13).toISOString(),
    tickets: TICKETS.filter((entry) => entry.mine),
    ...change,
  };
}

function actions(): JiraActions {
  return {
    setScope: vi.fn(),
    setFilter: vi.fn(),
    clearFilters: vi.fn(),
    select: vi.fn(),
    toggle: vi.fn(),
    assign: vi.fn(),
    openSession: vi.fn(),
  };
}

const UI: JiraUiState = { ...EMPTY_FILTERS, sel: '', collapsed: {} };
const view = (
  data = board(),
  ui: Partial<JiraUiState> = {},
  act = actions(),
  description: DescriptionState | null = null,
) => buildJiraView(data, { ...UI, ...ui }, NOW, act, description);

describe('header and filters', () => {
  it('names the site, the last sync and the search', () => {
    const v = view();
    expect(v.siteLine).toBe('acme.atlassian.net · đồng bộ 2 phút trước');
    expect(v.jql).toContain('assignee = currentUser()');
    expect(v.searchUrl).toBe('https://acme.atlassian.net/issues/?jql=x');
    expect(view(board({ site: '', searchUrl: null, tickets: [] })).siteLine).toBe(
      'Chưa đọc được ticket nào từ Jira',
    );
  });

  it('switches scope, and says how to enable "Cả project" when no project is configured', () => {
    const act = actions();
    const v = view(board({ scope: 'project', projects: [], tickets: [] }), {}, act);
    expect(v.projectsConfigured).toBe(false);
    expect(v.projectStyle).toContain('cursor:not-allowed');
    expect(v.emptyLine).toBe('Thêm JIRA_PROJECT_URLS vào .env để xem cả project.');
    v.pickMine();
    expect(act.setScope).toHaveBeenCalledWith('mine');
  });

  it('filters by type, priority, agent state, due date and text, and counts what is shown', () => {
    expect(view(board(), { type: 'Sub-task' }).shown).toBe('2');
    expect(view(board(), { prio: 'Cao' }).tree.map((row) => row.key)).toEqual([
      'PROJ-150',
      'PROJ-140',
      'PROJ-149',
    ]);
    expect(view(board(), { agent: 'failed' }).tree.map((row) => row.key)).toEqual(['PROJ-153', 'PROJ-149']);
    expect(view(board(), { due: 'overdue' }).tree.map((row) => row.key)).toEqual(['PROJ-153']);
    expect(view(board(), { due: 'week' }).tree.map((row) => row.key)).toEqual(['PROJ-140', 'PROJ-149']);
    expect(view(board(), { q: 'proj-15' }).tree.map((row) => row.key)).toEqual([
      'PROJ-150',
      'PROJ-153',
      'PROJ-152',
    ]);
    const v = view(board(), { prio: 'Cao' });
    expect([v.shown, v.total, v.hasFilter]).toEqual(['3', '6', true]);
  });

  it('lists the assignees of "Cả project" with "Bạn" first, and filters by one', () => {
    const data = board({ scope: 'project', tickets: TICKETS });
    expect(view(data).whoOptions.map((option) => option.label)).toEqual(['Tất cả', 'Bạn', 'Minh Anh']);
    expect(view(data, { who: 'Minh Anh' }).tree.map((row) => row.key)).toEqual(['PROJ-155']);
  });
});

describe('numbers and charts', () => {
  it('counts open tickets, overdue, due today and agent phases', () => {
    expect(view().kpis.map((kpi) => [kpi.label, kpi.value, kpi.sub])).toEqual([
      ['Ticket đang mở', '3', '+ 2 sub-task'],
      ['Quá hạn', '1', 'PROJ-153'],
      ['Đến hạn hôm nay', '1', 'PROJ-150'],
      ['Phase agent đang chạy', '0', '0 chờ bạn · 1 lỗi'],
      ['Xong · 14 ngày', '1', 'theo ngày resolved'],
    ]);
  });

  it('labels every bar with its name and count', () => {
    const [status, priority, agent] = view().bars;
    expect(status?.rows.map((row) => [row.label, row.n])).toEqual([
      ['To Do', '3'],
      ['In Progress', '2'],
      ['Done', '1'],
    ]);
    expect(priority?.rows.map((row) => [row.label, row.n])).toEqual([
      ['Cao', '3'],
      ['TB', '1'],
      ['Thấp', '1'],
    ]);
    expect(agent?.rows.find((row) => row.label === 'Lỗi')?.n).toBe('2');
    expect(status?.rows[0]?.barStyle).toContain('width:100%');
  });

  it('draws the tickets finished on each of the last 14 days', () => {
    const v = view();
    expect(v.doneDays).toHaveLength(14);
    expect(v.doneDays[11]).toMatchObject({ label: '1', tip: '18/11: 1 ticket xong' });
    expect(v.doneDays[13]?.label).toBe('');
    expect([v.doneFrom, v.doneTo]).toEqual(['07/11', 'Hôm nay 20/11']);
  });
});

describe('tree and pipelines', () => {
  it('nests sub-tasks under their ticket, and folds them away on request', () => {
    const act = actions();
    const rows = view(board(), {}, act).tree;
    expect(rows.map((row) => row.key)).toEqual([
      'PROJ-150',
      'PROJ-153',
      'PROJ-140',
      'PROJ-149',
      'PROJ-152',
      'PROJ-131',
    ]);
    const parent = rows.find((row) => row.key === 'PROJ-140');
    expect(parent).toMatchObject({
      canToggle: true,
      expanded: true,
      toggleLabel: 'Gập sub-task của PROJ-140',
    });
    parent?.toggle();
    expect(act.toggle).toHaveBeenCalledWith('PROJ-140');
    expect(view(board(), { collapsed: { 'PROJ-140': true } }).tree.map((row) => row.key)).not.toContain(
      'PROJ-149',
    );
  });

  it('draws each phase as its character in the Chibi theme only', () => {
    expect(
      view()
        .tree.find((entry) => entry.key === 'PROJ-149')
        ?.phases.every((p) => p.look === null),
    ).toBe(true);
    const chibi = buildJiraView(board(), UI, NOW, actions(), null, true);
    const row = chibi.tree.find((entry) => entry.key === 'PROJ-149');
    expect(row?.phases.map((phase) => phase.look)).toEqual([
      { role: 'design', mood: 'done', tired: false },
      { role: 'dev', mood: 'done', tired: false },
      { role: 'qa', mood: 'error', tired: false },
    ]);
  });

  it('shows the phases of the latest run with their state and duration', () => {
    const row = view().tree.find((entry) => entry.key === 'PROJ-149');
    expect(row?.phases.map((phase) => [phase.name, phase.meta, phase.notFirst])).toEqual([
      ['Design', ' 12m', false],
      ['Develop', ' 22m', true],
      ['QA', ' 15m', true],
    ]);
    expect(row?.phases[2]?.tip).toBe('QA · Sonnet 5.5 · Lỗi · 15m · $1.20 · 3/24 test fail');
    expect(view().tree.find((entry) => entry.key === 'PROJ-150')).toMatchObject({
      noRun: true,
      agent: 'Chưa chạy agent',
    });
  });

  it('writes the due date relative to today', () => {
    const rows = view().tree;
    expect(rows.find((row) => row.key === 'PROJ-153')?.dueText).toBe('Quá hạn 2 ngày');
    expect(rows.find((row) => row.key === 'PROJ-150')?.dueText).toBe('Hạn hôm nay');
    expect(rows.find((row) => row.key === 'PROJ-140')?.dueText).toBe('Hạn 25/11');
    expect(rows.find((row) => row.key === 'PROJ-131')?.dueText).toBe('Xong 18/11');
  });
});

describe('due timeline and board', () => {
  it('lays 22 days from a week ago, puts open tickets on their due day and marks the late ones', () => {
    const v = view();
    expect(v.days).toHaveLength(22);
    expect(v.days[0]?.dm).toBe('13/11');
    expect(v.days[7]).toMatchObject({ wd: 'Hôm nay', dm: '20/11' });
    expect(v.days[5]?.items.map((item) => item.key)).toEqual(['PROJ-153']);
    expect(v.days[5]?.items[0]?.style).toContain('box-shadow:0 0 0 1px #FF7F7F');
    expect(v.noDue.map((item) => item.key)).toEqual(['PROJ-152']);
  });

  it('has a column per Jira status with its tickets and sub-tasks, and hands a failed one over again', () => {
    const act = actions();
    const cols = view(board(), {}, act).cols;
    expect(cols.map((col) => [col.name, col.count])).toEqual([
      ['TO DO', '2'],
      ['IN PROGRESS', '1 · 2 sub'],
      ['DONE', '1'],
    ]);
    const failed = cols[0]?.cards.find((card) => card.key === 'PROJ-153');
    expect(failed?.assign).toBe('Giao lại cho agent');
    failed?.openAssign();
    expect(act.assign).toHaveBeenCalledWith('PROJ-153');
  });
});

describe('detail panel', () => {
  it('is closed until a ticket is chosen, and closes again', () => {
    const act = actions();
    expect(view().hasSel).toBe(false);
    const v = view(board(), { sel: 'PROJ-149' }, act);
    expect(v.hasSel).toBe(true);
    v.closeSel();
    expect(act.select).toHaveBeenCalledWith(null);
  });

  it('shows the facts, the description as it loads, and every phase of every run', () => {
    const act = actions();
    const loading = view(board(), { sel: 'PROJ-149' }, act, {
      key: 'PROJ-149',
      loading: true,
      text: null,
      error: null,
    });
    expect(loading.sel?.desc).toBe('Đang đọc mô tả từ Jira…');
    const v = view(board(), { sel: 'PROJ-149' }, act, {
      key: 'PROJ-149',
      loading: false,
      text: 'Viết test E2E',
      error: null,
    });
    const sel = v.sel;
    expect(sel?.desc).toBe('Viết test E2E');
    expect(sel?.facts.map((fact) => [fact.k, fact.v])).toEqual([
      ['Trạng thái', 'In Progress'],
      ['Người được giao', 'Bạn'],
      ['Hạn', '21/11'],
      ['Sprint', 'Sprint 23'],
      ['Ticket cha', 'PROJ-140'],
      ['Agent', 'QA · lỗi 3/24 test'],
    ]);
    expect(sel?.runs[0]).toMatchObject({ head: 'Lần chạy 20/11 · 3 phase', total: '$4.14' });
    expect(sel?.runs[0]?.phases[2]).toMatchObject({
      label: 'Lỗi',
      time: 'Thời lượng 15m',
      tokens: '640k token',
      cost: '$1.20',
      hasError: true,
      error: '3/24 test fail',
      canOpen: true,
    });
    sel?.runs[0]?.phases[2]?.openSession();
    expect(act.openSession).toHaveBeenCalledWith('s-qa');
    expect(sel?.assign).toBe('Giao lại cho agent');
  });

  it('lists the sub-tasks of a parent, says when there is no run, and shows a missing description', () => {
    const sel = view(board(), { sel: 'PROJ-140' }, actions(), {
      key: 'PROJ-140',
      loading: false,
      text: null,
      error: null,
    }).sel;
    expect(sel?.subs.map((sub) => sub.key)).toEqual(['PROJ-149', 'PROJ-152']);
    expect(sel?.subInfo).toBe('0/2 xong');
    expect(sel?.noRun).toBe(true);
    expect(sel?.desc).toBe('Ticket không có mô tả.');
  });
});

import type { BoardRun, BoardTicket, JiraBoard } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildJiraView,
  EMPTY_FILTERS,
  type DescriptionState,
  type JiraActions,
  type JiraUiState,
  type JiraView,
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
    setView: vi.fn(),
    setFolded: vi.fn(),
  };
}

const UI: JiraUiState = { ...EMPTY_FILTERS, sel: '', collapsed: {}, view: 'list' };
const view = (
  data = board(),
  ui: Partial<JiraUiState> = {},
  act = actions(),
  description: DescriptionState | null = null,
) => buildJiraView(data, { ...UI, ...ui }, NOW, act, description);

/** The ticket row of a key (not a context row), for fields only ticket rows have. */
const rowIn = (v: JiraView, key: string) => {
  const row = v.tree.find((entry) => entry.key === key);
  return row && !row.ghost ? row : undefined;
};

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
    const failed = view(board(), { agent: 'failed' }).tree;
    expect(failed.map((row) => row.key)).toEqual(['PROJ-153', 'PROJ-140', 'PROJ-149']);
    expect(failed.find((row) => row.key === 'PROJ-140')?.ghost).toBe(true);
    expect(view(board(), { due: 'overdue' }).tree.map((row) => row.key)).toEqual(['PROJ-153']);
    expect(view(board(), { due: 'week' }).tree.map((row) => row.key)).toEqual(['PROJ-140', 'PROJ-149']);
    expect(view(board(), { q: 'proj-15' }).tree.map((row) => row.key)).toEqual([
      'PROJ-150',
      'PROJ-153',
      'PROJ-140',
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
    expect(rowIn(view(), 'PROJ-149')?.phases.every((p) => p.look === null)).toBe(true);
    const chibi = buildJiraView(board(), UI, NOW, actions(), null, true);
    const row = rowIn(chibi, 'PROJ-149');
    expect(row?.phases.map((phase) => phase.look)).toEqual([
      { role: 'design', mood: 'done', tired: false },
      { role: 'dev', mood: 'done', tired: false },
      { role: 'qa', mood: 'error', tired: false },
    ]);
  });

  it('shows the phases of the latest run with their state and duration', () => {
    const row = rowIn(view(), 'PROJ-149');
    expect(row?.phases.map((phase) => [phase.name, phase.meta, phase.notFirst])).toEqual([
      ['Design', ' 12m', false],
      ['Develop', ' 22m', true],
      ['QA', ' 15m', true],
    ]);
    expect(row?.phases[2]?.tip).toBe('QA · Sonnet 5.5 · Lỗi · 15m · $1.20 · 3/24 test fail');
    expect(rowIn(view(), 'PROJ-150')).toMatchObject({
      noRun: true,
      agent: 'Chưa chạy agent',
    });
  });

  it('writes the due date relative to today', () => {
    const v = view();
    expect(rowIn(v, 'PROJ-153')?.dueText).toBe('Quá hạn 2 ngày');
    expect(rowIn(v, 'PROJ-150')?.dueText).toBe('Hạn hôm nay');
    expect(rowIn(v, 'PROJ-140')?.dueText).toBe('Hạn 25/11');
    expect(rowIn(v, 'PROJ-131')?.dueText).toBe('Xong 18/11');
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

  it('has a column per Jira status and hands a failed one over again', () => {
    const act = actions();
    const cols = view(board(), {}, act).cols;
    expect(cols.map((col) => [col.name, col.count])).toEqual([
      ['TO DO', '2 · 1 sub'],
      ['IN PROGRESS', '1 · 1 sub'],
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
      ['Ticket cha', 'PROJ-140 · Việc PROJ-140'],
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

describe('list and board', () => {
  const LIST_HINT = 'Ticket cha → sub-task · bên phải là pipeline agent của lần chạy gần nhất';
  const BOARD_HINT =
    'Cột theo trạng thái Jira · mỗi ticket và sub-task nằm ở cột của chính nó · cột Done giữ 14 ngày';

  it('shows the list by default and says what each view is for', () => {
    const act = actions();
    const v = view(board(), {}, act);
    expect([v.isList, v.isBoard, v.listOn, v.boardOn]).toEqual([true, false, true, false]);
    expect(v.viewHint).toBe(LIST_HINT);
    v.pickBoard();
    expect(act.setView).toHaveBeenCalledWith('board');
    v.pickList();
    expect(act.setView).toHaveBeenCalledWith('list');

    const b = view(board(), { view: 'board' });
    expect([b.isList, b.isBoard]).toEqual([false, true]);
    expect(b.viewHint).toBe(BOARD_HINT);
    expect(b.boardStyle).toContain('background:#2A3142');
  });

  it('shows every matching ticket exactly once, in the list and on the board', () => {
    const filters: Partial<JiraUiState>[] = [
      {},
      { agent: 'failed' },
      { q: 'proj-15' },
      { type: 'Sub-task' },
      { prio: 'Cao' },
    ];
    for (const ui of filters) {
      const v = view(board(), ui);
      const listed = v.tree.flatMap((row) => (row.ghost ? [] : [row.key]));
      expect(listed).toHaveLength(Number(v.shown));
      expect(new Set(listed).size).toBe(listed.length);
      const carded = v.cols.flatMap((col) => col.cards.map((card) => card.key));
      expect([...listed].sort()).toEqual([...carded].sort());
    }
  });
});

describe('list: parent → sub-task', () => {
  it('sums up the sub-tasks on their parent, one segment each, whatever the filters', () => {
    const parent = rowIn(view(), 'PROJ-140');
    expect(parent).toMatchObject({ hasKids: true, kidsInfo: '0/2 sub-task xong' });
    expect(parent?.kidSegs.map((seg) => seg.tip)).toEqual([
      'PROJ-149 · QA · lỗi 3/24 test',
      'PROJ-152 · Chưa chạy agent',
    ]);
    expect(parent?.kidSegs[0]?.style).toContain('background:#FF7F7F');
    expect(parent?.kidSegs[1]?.style).toContain('background:#6B7280');
    // PROJ-152 is filtered out, yet the progress of its parent still counts it.
    expect(rowIn(view(board(), { prio: 'Cao' }), 'PROJ-140')?.kidsInfo).toBe('0/2 sub-task xong');
  });

  it('indents sub-tasks and marks them as children', () => {
    const v = view();
    expect(rowIn(v, 'PROJ-149')).toMatchObject({ isChild: true });
    expect(rowIn(v, 'PROJ-149')?.rowStyle).toContain('padding:10px 18px 10px 46px');
    expect(rowIn(v, 'PROJ-149')?.rowStyle).toContain('background:#101217');
    expect(rowIn(v, 'PROJ-140')?.isChild).toBe(false);
    expect(rowIn(v, 'PROJ-140')?.rowStyle).toContain('10px 18px 10px 18px');
  });

  it('keeps the parent of a matching sub-task as a context row', () => {
    const v = view(board(), { agent: 'failed' });
    expect(v.tree.find((row) => row.key === 'PROJ-140')).toMatchObject({
      ghost: true,
      title: 'Việc PROJ-140',
      ghostNote: 'Ticket cha · không khớp bộ lọc',
      url: 'https://acme.atlassian.net/browse/PROJ-140',
      linkLabel: 'Mở PROJ-140 trong Jira',
      canToggle: true,
    });
    expect(v.shown).toBe('2');
  });

  it('names a parent outside the scope from its sub-tasks, once', () => {
    const orphan = (key: string) =>
      ticket(key, { type: 'Sub-task', parentKey: 'PROJ-99', parentTitle: 'Story của Minh Anh' });
    const v = view(board({ tickets: [orphan('PROJ-160'), orphan('PROJ-161')] }));
    expect(v.tree.map((row) => row.key)).toEqual(['PROJ-99', 'PROJ-160', 'PROJ-161']);
    expect(v.tree[0]).toMatchObject({
      ghost: true,
      title: 'Story của Minh Anh',
      ghostNote: 'Ticket cha · ngoài phạm vi đang xem',
      url: 'https://acme.atlassian.net/browse/PROJ-99',
    });
    const card = view(board({ tickets: [orphan('PROJ-160')] })).cols.flatMap((col) => col.cards)[0];
    expect(card?.parentLine).toBe('Thuộc PROJ-99 · Story của Minh Anh');
  });

  it('folds a context row like a parent, and folds or unfolds every parent at once', () => {
    const act = actions();
    const open = view(board(), { agent: 'failed' }, act);
    expect(open.foldAllLabel).toBe('Gập tất cả');
    open.foldAll();
    expect(act.setFolded).toHaveBeenCalledWith(['PROJ-140']);

    const folded = view(board(), { agent: 'failed', collapsed: { 'PROJ-140': true } }, act);
    expect(folded.tree.map((row) => row.key)).toEqual(['PROJ-153', 'PROJ-140']);
    expect(folded.foldAllLabel).toBe('Mở tất cả');
    folded.foldAll();
    expect(act.setFolded).toHaveBeenLastCalledWith([]);

    expect(view(board(), { q: 'PROJ-153' }).canFoldAll).toBe(false);
  });
});

describe('board', () => {
  it('puts every sub-task in the column of its own status, with its parent named', () => {
    const cols = view().cols;
    expect(cols[0]?.cards.map((card) => card.key)).toEqual(['PROJ-150', 'PROJ-153', 'PROJ-152']);
    expect(cols[0]?.cards[2]).toMatchObject({
      isChild: true,
      parentLine: 'Thuộc PROJ-140 · Việc PROJ-140',
      assign: 'Giao cho agent',
    });
    expect(cols[1]?.cards.map((card) => card.key)).toEqual(['PROJ-140', 'PROJ-149']);
    expect(cols[1]?.cards[0]).toMatchObject({ hasKids: true, kidsInfo: '0/2 xong' });
    expect(cols[1]?.cards[0]?.kidSegs).toHaveLength(2);
  });

  it('says when nothing matches', () => {
    expect(view(board({ tickets: [] })).boardEmpty).toBe(true);
    expect(view().boardEmpty).toBe(false);
  });
});

describe('old finished tickets', () => {
  const longAgo = new Date(2026, 9, 28, 9).toISOString();
  const old = (key: string, change: Partial<BoardTicket> = {}) =>
    ticket(key, {
      status: 'Done',
      statusCategory: 'done',
      resolvedAt: longAgo,
      work: { status: 'done', text: 'Xong' },
      ...change,
    });
  const tickets = [
    ...TICKETS.filter((entry) => entry.mine),
    old('PROJ-120'),
    old('PROJ-121', { type: 'Sub-task', parentKey: 'PROJ-140' }),
  ];

  it('are not shown in the list or on the board, and not counted', () => {
    const v = view(board({ tickets }));
    const base = view();
    const listed = v.tree.flatMap((row) => (row.ghost ? [] : [row.key]));
    expect(listed).not.toContain('PROJ-120');
    expect(listed).not.toContain('PROJ-121');
    const carded = v.cols.flatMap((col) => col.cards.map((card) => card.key));
    expect(carded).not.toContain('PROJ-120');
    expect(carded).not.toContain('PROJ-121');
    expect([v.shown, v.total]).toEqual([base.shown, base.total]);
    expect(v.kpis[4]).toMatchObject({ label: 'Xong · 14 ngày', value: '1' });
    expect(v.bars[0]?.rows.find((row) => row.label === 'Done')?.n).toBe('1');
  });

  it('still count in the progress of their parent', () => {
    const v = view(board({ tickets }));
    expect(rowIn(v, 'PROJ-140')).toMatchObject({ kidsInfo: '1/3 sub-task xong' });
    expect(v.cols.flatMap((col) => col.cards).find((card) => card.key === 'PROJ-140')).toMatchObject({
      kidsInfo: '1/3 xong',
    });
  });

  it('keep a finished ticket of the last 14 days (today-13 … today), and one whose date Jira did not send', () => {
    const edge = old('PROJ-122', { resolvedAt: new Date(2026, 10, 7, 9).toISOString() });
    const dayBefore = old('PROJ-124', { resolvedAt: new Date(2026, 10, 6, 9).toISOString() });
    const undated = old('PROJ-123', { resolvedAt: null });
    const v = view(board({ tickets: [edge, dayBefore, undated] }));
    expect(v.tree.map((row) => row.key)).toEqual(['PROJ-122', 'PROJ-123']);
    expect(v.doneFrom).toBe('07/11');
  });

  it('leave no empty column and no empty bar for a status only they have', () => {
    const closed = old('PROJ-125', { status: 'Closed' });
    const v = view(board({ tickets: [...TICKETS.filter((entry) => entry.mine), closed] }));
    expect(v.cols.map((col) => col.name)).toEqual(['TO DO', 'IN PROGRESS', 'DONE']);
    expect(v.bars[0]?.rows.map((row) => row.label)).not.toContain('Closed');
  });
});

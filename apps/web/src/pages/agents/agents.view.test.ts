import {
  summarizeRuns,
  type AgentHandoff,
  type AgentPhase,
  type AgentRole,
  type AgentRun,
  type AgentRunsOverview,
  type HandoffState,
  type PhaseState,
  type SessionChatMessage,
} from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { DATE_ORDER_OPTIONS } from '../../lib/sort';
import {
  INITIAL_AGENTS_STATE,
  buildAgentsView,
  formatClock,
  formatDayMonth,
  openingPhaseOf,
  quickRanges,
  selectionOf,
  type AgentsActions,
  type AgentsState,
  type ParentRow,
  type RunRow,
} from './agents.view';

// ---- A slice of the design's sample data ---------------------------------------------------------

const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString();
const MINUTE = 60_000;

const ROLES: Record<string, AgentRole> = {
  lead: {
    id: 'lead',
    name: 'Team Lead',
    model: 'Opus 5.5',
    color: '#7FB2FF',
    icon: 'M1 1',
    task: 'phân tích requirement và rã task',
  },
  design: {
    id: 'design',
    name: 'Design',
    model: 'Opus 5.5',
    color: '#B3A6FF',
    icon: 'M2 2',
    task: 'thiết kế giải pháp',
  },
  dev: {
    id: 'dev',
    name: 'Develop',
    model: 'Sonnet 5.5',
    color: '#5FD49C',
    icon: 'M3 3',
    task: 'implement theo design',
  },
  qa: {
    id: 'qa',
    name: 'QA',
    model: 'Sonnet 5.5',
    color: '#F2B33D',
    icon: 'M4 4',
    task: 'viết UT, ST và chạy test',
  },
  claude: {
    id: 'claude-code',
    name: 'Claude Code',
    model: 'Opus 5.5',
    color: '#5FD49C',
    icon: 'M6 6',
    task: 'làm việc được giao trong repo',
  },
  scribe: {
    id: 'scribe',
    name: 'Scribe',
    model: 'Haiku 5.5',
    color: '#4FD1C5',
    icon: 'M5 5',
    task: 'sửa chính tả, phân loại và tóm tắt log họp',
  },
};

function ph(role: string, st: PhaseState, detail: Partial<AgentPhase> = {}): AgentPhase {
  return {
    role: ROLES[role] as AgentRole,
    st,
    startedAt: null,
    durationMs: null,
    tokens: null,
    costUsd: null,
    contextPercent: null,
    rounds: 1,
    out: [],
    error: null,
    sessionId: null,
    settledAt: null,
    ...detail,
  };
}
const ho = (st: HandoffState, time: string | null = null, files: string[] = []): AgentHandoff => ({
  st,
  at: time,
  files,
});
function run(id: string, key: string, title: string, detail: Partial<AgentRun>): AgentRun {
  return {
    id,
    lead: false,
    manual: 0,
    team: 'Team Game',
    plugin: 'aidd-game',
    parent: null,
    key,
    job: null,
    title,
    type: 'Sub-task',
    date: '2026-11-20',
    end: 'Chưa có PR',
    doneAt: null,
    loops: [],
    phases: [],
    handoffs: [],
    ...detail,
  };
}
const ran = (
  day: number,
  hour: number,
  minute: number,
  minutes: number,
  tokens: number,
  costUsd: number,
  ctx: number,
) => ({
  startedAt: at(day, hour, minute),
  durationMs: minutes * MINUTE,
  tokens,
  costUsd,
  contextPercent: ctx,
});

const RUNS: AgentRun[] = [
  run('p140', 'PROJ-140', 'Lobby realtime v2', {
    lead: true,
    type: 'Story',
    end: 'Rã thành 4 sub-task',
    doneAt: at(20, 8, 11),
    phases: [
      ph('lead', 'done', { ...ran(20, 7, 55, 16, 120_000, 1.15, 21), out: ['requirement.md', 'tasks.md'] }),
    ],
  }),
  run('r1', 'PROJ-142', 'Refactor lobby socket handlers', {
    parent: 'PROJ-140',
    end: 'PR #221 · CI đang chạy',
    phases: [
      ph('design', 'done', { ...ran(20, 9, 42, 22, 210_000, 2.05, 31), out: ['design.md'] }),
      ph('dev', 'running', { ...ran(20, 10, 5, 18, 412_000, 3.84, 38), out: ['PR #221 (đang làm)'] }),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('done', at(20, 10, 5), ['design.md']), ho('pending', null, ['PR #221', 'diff'])],
  }),
  run('r2', 'PROJ-147', 'Migration bảng sessions', {
    parent: 'PROJ-140',
    phases: [
      ph('design', 'waiting', {
        ...ran(20, 8, 45, 19, 168_000, 1.62, 27),
        out: ['design.md', 'migration-plan.md'],
      }),
      ph('dev', 'pending'),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('waiting', null, ['design.md', 'migration-plan.md']), ho('pending')],
  }),
  run('r3', 'PROJ-149', 'E2E test lobby', {
    parent: 'PROJ-140',
    end: 'PR #219 · CI lỗi E2E',
    phases: [
      ph('design', 'skipped'),
      ph('dev', 'done', { ...ran(20, 8, 15, 26, 301_000, 1.71, 33), out: ['PR #219'] }),
      ph('qa', 'failed', { ...ran(20, 9, 48, 15, 233_000, 1.2, 27), out: ['test-report.md (3/24 fail)'] }),
    ],
    handoffs: [ho('skip'), ho('done', at(20, 9, 48), ['PR #219'])],
  }),
  run('r11', 'PROJ-152', 'Chặn join khi phòng đầy', {
    parent: 'PROJ-140',
    phases: [ph('design', 'pending'), ph('dev', 'pending'), ph('qa', 'pending')],
    handoffs: [ho('pending'), ho('pending')],
  }),
  run('r5', 'PROJ-138', 'Fix reconnect khi mất mạng', {
    type: 'Bug',
    date: '2026-11-19',
    end: 'PR #212 đã merge',
    loops: [{ from: 3, to: 2, at: at(19, 8, 31), note: '2 test reconnect fail' }],
    phases: [
      ph('lead', 'done', { ...ran(19, 7, 40, 9, 58_000, 0.55, 12), out: ['tasks.md'] }),
      ph('design', 'skipped'),
      ph('dev', 'done', { ...ran(19, 7, 50, 31, 640_000, 5.95, 52), rounds: 2, out: ['PR #212'] }),
      ph('qa', 'done', {
        ...ran(19, 8, 22, 12, 110_000, 0.64, 16),
        rounds: 2,
        out: ['test-report.md (18/18 pass)'],
      }),
    ],
    handoffs: [ho('skip'), ho('done', at(19, 7, 50), ['tasks.md']), ho('done', at(19, 8, 22), ['PR #212'])],
  }),
  run('r7', 'LOG', 'Log họp · Design review màn hình kết quả', {
    team: 'Cá nhân',
    plugin: 'dev-cockpit',
    type: 'Log',
    date: '2026-11-16',
    end: 'Log đầy đủ + tóm tắt',
    phases: [ph('scribe', 'done', { ...ran(16, 15, 5, 2, 41_000, 0.02, 6), out: ['meeting_x.md'] })],
  }),
  ...['PROJ-131', 'PROJ-125', 'PROJ-120', 'PROJ-118'].map((key, index) =>
    run(`old${index}`, key, `Việc cũ ${index + 1}`, {
      type: 'Story',
      date: `2026-11-0${4 - index}`,
      end: 'PR đã merge',
      phases: [ph('dev', 'done', ran(4 - index, 9, 0, 10, 1000, 1, 5))],
    }),
  ),
];

/** A ticket given to a plain Claude Code session: it stopped and waits for the user's review. */
const REVIEW = run('cc1', 'PROJ-151', 'Cập nhật tài liệu deploy', {
  team: 'Cá nhân',
  plugin: 'claude-code',
  type: 'Task',
  phases: [ph('claude', 'waiting', { ...ran(20, 9, 30, 6, 95_000, 0.48, 11), out: ['deploy-guide.md'] })],
});

function overviewOf(runs: AgentRun[] = RUNS): AgentRunsOverview {
  return {
    runs,
    roster: [ROLES.lead as AgentRole, ROLES.scribe as AgentRole],
    today: { tokens: 2_410_000, costUsd: 15.52 },
    summary: summarizeRuns(runs),
    active: [],
    tickets: [],
  };
}

function actions() {
  return {
    setState: vi.fn<AgentsActions['setState']>(),
    send: vi.fn<AgentsActions['send']>(),
    openSession: vi.fn<AgentsActions['openSession']>(),
    approve: vi.fn<AgentsActions['approve']>(),
  } satisfies AgentsActions;
}
const NOW = new Date(2026, 10, 20, 10, 15);
function view(state: Partial<AgentsState> = {}, chat: SessionChatMessage[] = [], given = actions()) {
  return buildAgentsView(
    { overview: overviewOf(), chat, now: NOW },
    { ...INITIAL_AGENTS_STATE, ...state },
    given,
  );
}
const asRun = (row: RunRow | ParentRow | undefined): RunRow => {
  if (!row?.isRun) throw new Error('expected a run row');
  return row;
};
const asParent = (row: RunRow | ParentRow | undefined): ParentRow => {
  if (!row?.isParent) throw new Error('expected a parent row');
  return row;
};

describe('formatting', () => {
  it('shows times and dates the way the design does', () => {
    expect(formatClock(at(20, 9, 5))).toBe('09:05');
    expect(formatClock(null)).toBe('');
    expect(formatDayMonth('2026-11-03')).toBe('03/11');
  });

  it('computes the quick ranges from today instead of a fixed date', () => {
    expect(quickRanges(NOW)).toEqual([
      { label: 'Hôm nay', from: '2026-11-20', to: '2026-11-20' },
      { label: '7 ngày', from: '2026-11-14', to: '2026-11-20' },
      { label: 'Tháng này', from: '2026-11-01', to: '2026-11-30' },
      { label: 'Tất cả', from: '', to: '' },
    ]);
    expect(quickRanges(new Date(2027, 0, 3))).toMatchObject([
      { from: '2027-01-03', to: '2027-01-03' },
      { from: '2026-12-28', to: '2027-01-03' },
      { from: '2027-01-01', to: '2027-01-31' },
      {},
    ]);
  });
});

describe('selection', () => {
  it('opens on the first run with a running phase, at that phase', () => {
    expect(selectionOf(RUNS, { run: null, phase: 0 })).toMatchObject({ run: { id: 'r1' }, phase: 1 });
    expect(selectionOf([], { run: null, phase: 0 })).toBeNull();
    expect(selectionOf(RUNS.slice(0, 1), { run: null, phase: 0 })).toMatchObject({
      run: { id: 'p140' },
      phase: 0,
    });
  });

  it('keeps the chosen run and phase, and falls back when the run is gone', () => {
    expect(selectionOf(RUNS, { run: 'r5', phase: 2 })).toMatchObject({ run: { id: 'r5' }, phase: 2 });
    expect(selectionOf(RUNS, { run: 'r5', phase: 9 })?.phase).toBe(3);
    expect(selectionOf(RUNS, { run: 'gone', phase: 2 })).toMatchObject({ run: { id: 'r1' }, phase: 1 });
  });

  it('opens a run on its running, failed or waiting phase, else on the last one', () => {
    const byId = (id: string) => RUNS.find((candidate) => candidate.id === id) as AgentRun;
    expect(openingPhaseOf(byId('r1'))).toBe(1);
    expect(openingPhaseOf(byId('r3'))).toBe(2);
    expect(openingPhaseOf(byId('r2'))).toBe(0);
    expect(openingPhaseOf(byId('r11'))).toBe(2);
  });
});

describe('header', () => {
  it('counts runs and phases for the KPI row', () => {
    const v = view();
    expect(v.kpis.map((kpi) => [kpi.label, kpi.value])).toEqual([
      ['Lần chạy đang mở', '3'],
      ['Phase đang chạy', '1'],
      ['Chờ bạn xác nhận', '1'],
      ['Phase lỗi', '1'],
      ['Token hôm nay', '2.41M'],
      ['Chi phí hôm nay', '$15.52'],
    ]);
    expect(v.kpis[2]?.dotStyle).toBe(
      'display:inline-block;width:8px;height:8px;border-radius:50%;background:#F2B33D',
    );
    expect(v.activeRuns).toBe('1');
    expect(v.runCount).toBe('11');
    expect(v.plugin).toBe('aidd-game');
  });

  it('lists the roster and the legend', () => {
    const v = view();
    expect(v.roster.map((chip) => [chip.name, chip.model])).toEqual([
      ['Team Lead', 'Opus 5.5'],
      ['Scribe', 'Haiku 5.5'],
    ]);
    expect(v.roster[0]?.dotStyle).toBe('width:7px;height:7px;border-radius:50%;background:#7FB2FF');
    expect(v.legend.map((entry) => entry.label)).toEqual([
      'Hoàn tất',
      'Đang chạy',
      'Chờ bạn',
      'Lỗi',
      'Chưa tới',
      'Bỏ qua',
    ]);
    expect(v.legend[5]?.dotStyle).toContain('border:1.5px dashed #6B7385');
  });
});

describe('run list', () => {
  it('groups sub-task runs under their parent ticket, five groups per page', () => {
    const v = view();
    expect(v.runRows.map((row) => [row.isParent ? 'parent' : 'run', row.key])).toEqual([
      ['parent', 'PROJ-140'],
      ['run', 'PROJ-142'],
      ['run', 'PROJ-147'],
      ['run', 'PROJ-149'],
      ['run', 'PROJ-152'],
      ['run', 'PROJ-138'],
      ['run', 'LOG'],
      ['run', 'PROJ-131'],
      ['run', 'PROJ-125'],
    ]);
    expect(v.rpg).toMatchObject({ show: true, info: 'Hiển thị 1–5 / 7', pages: 2, page: 0 });
    expect(v.noRuns).toBe(false);
  });

  it('summarises a parent ticket: sub-task count, worst state, total cost, one segment per sub-task', () => {
    const parent = asParent(view().runRows[0]);
    expect(parent).toMatchObject({
      title: 'Lobby realtime v2',
      type: 'Story',
      chev: '▾',
      expanded: true,
      pressed: false,
      subCount: '4 sub-task',
      status: '0/4 xong · 1 chờ bạn · 1 lỗi · 1 đang chạy',
      cost: '$11.57',
    });
    expect(parent.statusStyle).toContain('color:#F2B33D');
    expect(parent.segs.map((segment) => segment.label)).toEqual([
      'Team Lead (ticket cha) · Hoàn tất',
      'PROJ-142 · Develop · đang chạy',
      'PROJ-147 · Chờ xác nhận bàn giao → Develop',
      'PROJ-149 · QA · lỗi',
      'PROJ-152 · Chưa bắt đầu',
    ]);
    expect(parent.segs[0]?.style).toContain('border:2px solid #7FB2FF;background:#7FB2FF');
    expect(parent.segs[1]?.style).toBe(
      'flex:1;height:6px;border-radius:999px;background:#7FB2FF;animation:dcpulse 1.4s ease-out infinite',
    );
    expect(parent.style).toContain('background:#181B23');
  });

  it('counts the sub-tasks the user does by hand and a Team Lead that is not finished', () => {
    const runs = RUNS.map((entry) =>
      entry.id === 'p140'
        ? { ...entry, manual: 1, phases: [ph('lead', 'running', ran(20, 7, 55, 16, 1, 1, 1))] }
        : entry,
    );
    const v = buildAgentsView(
      { overview: overviewOf(runs), chat: [], now: NOW },
      INITIAL_AGENTS_STATE,
      actions(),
    );
    expect(asParent(v.runRows[0])).toMatchObject({
      subCount: '4 sub-task · +1 bạn tự làm',
      status: 'Team Lead · đang chạy · 1 chờ bạn · 1 lỗi · 1 đang chạy',
    });
  });

  it('draws a run row with one dot per phase and marks the selected one', () => {
    const rows = view().runRows;
    const selected = asRun(rows[1]);
    expect(selected).toMatchObject({
      date: '20/11',
      title: 'Refactor lobby socket handlers',
      type: 'Sub-task',
      status: 'Develop · đang chạy',
      cost: '$5.89',
      pressed: true,
    });
    expect(selected.style).toContain(
      'min-height:46px;padding:8px 18px;background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF',
    );
    expect(selected.treeStyle).toContain('border-left:1.5px solid #3A404D');
    expect(selected.typeStyle).toBe(
      'font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;flex-shrink:0;color:#9CC2FF;background:rgba(156,194,255,0.14)',
    );
    expect(selected.dots.map((dot) => dot.label)).toEqual([
      'Design: Hoàn tất',
      'Develop: Đang chạy',
      'QA: Chưa tới',
    ]);
    expect(selected.dots[1]?.style).toBe(
      'width:22px;height:6px;border-radius:999px;background:#7FB2FF;animation:dcpulse 1.4s ease-out infinite',
    );

    const skipped = asRun(rows[3]);
    expect(skipped.dots[0]?.style).toBe(
      'width:22px;height:6px;border-radius:999px;border:1px dashed #4A5160;box-sizing:border-box',
    );
    expect(skipped.statusStyle).toContain('color:#FF8F8F');

    const notStarted = asRun(rows[4]);
    expect(notStarted).toMatchObject({ status: 'Chưa bắt đầu', cost: '—', pressed: false });
    expect(notStarted.style).toContain('background:#111319');

    const single = asRun(rows[5]);
    expect(single).toMatchObject({ date: '19/11', type: 'Bug', cost: '$7.14' });
    expect(single.treeStyle).toBe('display:none');
    expect(single.style).toContain('min-height:52px;padding:8px 18px;background:transparent');
  });

  it('folds a parent ticket and selects runs', () => {
    const given = actions();
    const open = view({}, [], given);
    asParent(open.runRows[0]).toggle();
    expect(given.setState).toHaveBeenLastCalledWith({ collapsed: { 'PROJ-140': true } });

    const folded = view({ collapsed: { 'PROJ-140': true } }, [], given);
    expect(folded.runRows.map((row) => row.key).slice(0, 2)).toEqual(['PROJ-140', 'PROJ-138']);
    expect(asParent(folded.runRows[0])).toMatchObject({ chev: '▸', expanded: false });
    asParent(folded.runRows[0]).toggle();
    expect(given.setState).toHaveBeenLastCalledWith({ collapsed: { 'PROJ-140': false } });

    asRun(open.runRows[3]).pick();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'r3', phase: 2, tab: 'chat', draft: '' });
    asParent(open.runRows[0]).pick();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'p140', phase: 0, tab: 'chat', draft: '' });
  });

  it('filters by text, also through the parent ticket, and by date', () => {
    const byParentTitle = view({ q: '  LOBBY realtime v2 ' });
    expect(byParentTitle.runRows.map((row) => row.key)).toEqual([
      'PROJ-140',
      'PROJ-142',
      'PROJ-147',
      'PROJ-149',
      'PROJ-152',
    ]);
    expect(byParentTitle.rpg.show).toBe(false);

    const one = view({ q: 'migration' });
    expect(one.runRows.map((row) => row.key)).toEqual(['PROJ-140', 'PROJ-147']);
    expect(asParent(one.runRows[0]).subCount).toBe('4 sub-task · 1 khớp lọc');

    const old = view({ from: '2026-11-01', to: '2026-11-16' });
    expect(old.runRows.map((row) => row.key)).toEqual([
      'LOG',
      'PROJ-131',
      'PROJ-125',
      'PROJ-120',
      'PROJ-118',
    ]);
    expect(old.rpg.info).toBe('Hiển thị 1–5 / 5');

    const none = view({ q: 'không có' });
    expect(none.noRuns).toBe(true);
    expect(none.runRows).toEqual([]);
    expect(none.rpg.info).toBe('Hiển thị 0–0 / 0');
    // The selected run stays on screen whatever the filter.
    expect(none.run?.key).toBe('PROJ-142');
  });

  it('orders the run groups newest or oldest first', () => {
    const oldest = view({ sort: 'asc' });
    expect(oldest.runRows.map((row) => row.key)).toEqual([
      'PROJ-118',
      'PROJ-120',
      'PROJ-125',
      'PROJ-131',
      'LOG',
    ]);
    expect(oldest.rpg.info).toBe('Hiển thị 1–5 / 7');
    expect(view({ sort: 'asc', page: 1 }).runRows.map((row) => row.key)).toEqual([
      'PROJ-138',
      'PROJ-140',
      'PROJ-142',
      'PROJ-147',
      'PROJ-149',
      'PROJ-152',
    ]);
    const given = actions();
    const newest = view({}, [], given);
    expect(newest.rsort).toMatchObject({ value: 'desc', options: DATE_ORDER_OPTIONS });
    newest.rsort.onChange('asc');
    expect(given.setState).toHaveBeenLastCalledWith({ sort: 'asc', page: 0 });
  });

  it('orders groups of the same day by their start time, in both directions', () => {
    const assist = run('as1', 'ASSIST', 'Trợ lý', {
      team: 'Cá nhân',
      plugin: 'dev-cockpit',
      type: 'Assist',
      phases: [ph('claude', 'done', ran(20, 8, 0, 5, 1000, 0.01, 4))],
    });
    const p146 = run('r9', 'PROJ-146', 'Fix join', {
      phases: [ph('dev', 'done', ran(20, 9, 20, 10, 1000, 0.5, 8))],
    });
    // Server order: the dashboard's own run after the tickets, whatever the start times are.
    const given = [...RUNS.slice(0, 5), p146, assist, ...RUNS.slice(5)];
    const keys = (sort: 'asc' | 'desc', page = 0) =>
      buildAgentsView(
        { overview: overviewOf(given), chat: [], now: NOW },
        { ...INITIAL_AGENTS_STATE, sort, page },
        actions(),
      ).runRows.map((row) => row.key);
    expect(keys('desc').slice(0, 1)).toEqual(['PROJ-146']);
    expect(keys('desc')).toEqual(expect.arrayContaining(['ASSIST', 'PROJ-140']));
    expect(keys('desc').indexOf('ASSIST')).toBeLessThan(keys('desc').indexOf('PROJ-140'));
    // Oldest first: the 20/11 groups close the list, earliest start first.
    const oldest = keys('asc', 1);
    expect(oldest.indexOf('PROJ-140')).toBeLessThan(oldest.indexOf('ASSIST'));
    expect(oldest.indexOf('ASSIST')).toBeLessThan(oldest.indexOf('PROJ-146'));
  });

  it('pages through the groups and resets the page when the filter changes', () => {
    const given = actions();
    const second = view({ page: 1 }, [], given);
    expect(second.runRows.map((row) => row.key)).toEqual(['PROJ-120', 'PROJ-118']);
    expect(second.rpg.info).toBe('Hiển thị 6–7 / 7');
    expect(view({ page: 9 }).rpg.page).toBe(1);

    second.setPage(0);
    expect(given.setState).toHaveBeenLastCalledWith({ page: 0 });
    second.onQ('lobby');
    expect(given.setState).toHaveBeenLastCalledWith({ q: 'lobby', page: 0 });
    second.rc.onChange('2026-11-01', '');
    expect(given.setState).toHaveBeenLastCalledWith({ from: '2026-11-01', to: '', page: 0 });
  });
});

describe('phase graph', () => {
  it('describes the selected run and its siblings', () => {
    const given = actions();
    const { run: selected } = view({}, [], given);
    expect(selected).toMatchObject({
      hasParent: true,
      parentKey: 'PROJ-140',
      parentTitle: 'Lobby realtime v2',
      key: 'PROJ-142',
      title: 'Refactor lobby socket handlers',
      plugin: 'aidd-game',
      sub: 'Team Game · plugin aidd-game · Sub-task · 20/11 · 3 phase · Develop · đang chạy · tổng $5.89',
    });
    expect(selected?.sibs.map((sibling) => [sibling.key, sibling.pressed])).toEqual([
      ['PROJ-140 · Team Lead', false],
      ['PROJ-142', true],
      ['PROJ-147', false],
      ['PROJ-149', false],
      ['PROJ-152', false],
    ]);
    expect(selected?.sibs[2]?.label).toBe('Migration bảng sessions · Chờ xác nhận bàn giao → Develop');
    expect(selected?.sibs[2]?.dotStyle).toBe('width:7px;height:7px;border-radius:50%;background:#F2B33D');
    selected?.sibs[0]?.pick();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'p140', phase: 0, tab: 'chat', draft: '' });

    expect(view({ run: 'r5' }).run).toMatchObject({ hasParent: false, sibs: [] });
    expect(view({ run: 'p140' }).run).toMatchObject({ hasParent: true, parentKey: 'PROJ-140' });
  });

  it('places START, three phase nodes and END on the 1100px canvas', () => {
    const { fl } = view();
    expect(
      fl?.nodes.map((node) => node.style.match(/left:(\d+)px;top:56px;width:164px;height:132px/)?.[1]),
    ).toEqual(['212', '468', '724']);
    expect(fl?.start.style).toContain('position:absolute;left:20px;top:92px;width:100px;height:60px');
    expect(fl?.end.style).toContain('position:absolute;left:980px;top:92px;width:100px;height:60px');
    expect(fl?.start).toMatchObject({
      cap: 'TỪ PROJ-140',
      label: 'Team Lead',
      aria: 'Xem session Team Lead của ticket cha PROJ-140',
    });
    expect(fl?.start.style).toContain(
      'cursor:pointer;background:rgba(127,178,255,0.1);border:1px solid rgba(127,178,255,0.55)',
    );
    expect(fl?.end.label).toBe('PR #221 · CI đang chạy');
    expect(fl?.end.style).toContain('background:#12141A;border:1px dashed #3A404D;color:#8A93A2');
  });

  it('draws each phase node from its state', () => {
    const { fl } = view();
    expect(fl?.nodes[1]).toMatchObject({
      name: 'Develop',
      model: 'Sonnet 5.5',
      session: 'PROJ-142 · Develop',
      statusLabel: 'Đang chạy',
      time: '18m',
      cost: '$3.84',
      ctx: '38%',
      pressed: true,
      multi: false,
      aria: 'Phase Develop, Đang chạy',
    });
    expect(fl?.nodes[1]?.style).toContain(
      'background:linear-gradient(180deg,#232A38 0%,#181B23 100%);border:1px solid #5FD49C;border-top:3px solid #5FD49C;box-shadow:0 0 0 3px rgba(95,212,156,0.22),0 14px 30px -12px rgba(95,212,156,0.6)',
    );
    expect(fl?.nodes[1]?.dotStyle).toContain('animation:dcpulse 1.4s ease-out infinite');
    expect(fl?.nodes[0]?.style).toContain(
      'background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid rgba(179,166,255,0.35);border-top:3px solid #B3A6FF;box-shadow:0 10px 24px -16px rgba(0,0,0,0.95)',
    );
    expect(fl?.nodes[2]).toMatchObject({ statusLabel: 'Chưa tới', time: '—', cost: '—', ctx: '—' });

    const skipped = view({ run: 'r3' }).fl?.nodes[0];
    expect(skipped?.statusLabel).toBe('Bỏ qua · cấu hình team');
    expect(skipped?.style).toContain('background:#12141A;border:1px dashed #3A404D;opacity:0.6');
  });

  it('shows no character in the default theme', () => {
    const v = view();
    expect(v.fl?.nodes.every((node) => node.look === null)).toBe(true);
    expect(v.sel?.look).toBeNull();
  });

  it('gives each phase its character in the Chibi theme; the running one acts out its work', () => {
    const v = buildAgentsView(
      { overview: overviewOf(), chat: [], now: NOW, chibi: true },
      INITIAL_AGENTS_STATE,
      actions(),
    );
    expect(v.fl?.nodes.map((node) => [node.look?.role, node.look?.mood, node.look?.scene])).toEqual([
      ['design', 'done', null],
      ['dev', 'working', 'code'],
      ['qa', 'idle', null],
    ]);
    expect(v.sel?.look).toMatchObject({ role: 'dev', mood: 'working', scene: 'code', tired: false });
  });

  it('draws the handoff edges and cards between the nodes', () => {
    const { fl } = view();
    expect(fl?.edges.map((edge) => edge.d)).toEqual([
      'M 120 122 L 204 122',
      'M 376 122 L 460 122',
      'M 632 122 L 716 122',
      'M 888 122 L 972 122',
    ]);
    // Done, flowing into the running phase, not there yet, not there yet.
    expect(
      fl?.edges.map((edge) => edge.style.replace('fill:none;stroke-width:2;stroke-linecap:round;', '')),
    ).toEqual([
      'stroke:#5FD49C',
      'stroke:#5FD49C;stroke-dasharray:6 6;animation:dcflow 1s linear infinite',
      'stroke:#6B7385;stroke-dasharray:4 6',
      'stroke:#6B7385;stroke-dasharray:4 6',
    ]);
    expect(fl?.edges[0]?.drop).toBe('M 166 126 L 166 228');
    expect(fl?.edges[3]?.drop).toBe('M 0 0');
    expect(fl?.edges[3]?.dropStyle).toBe('stroke:none');
    expect(fl?.edges[0]?.head).toContain('left:203px;top:117px');

    expect(fl?.cards.map((card) => [card.label, card.files, card.canApprove])).toEqual([
      ['Từ PROJ-140 · Đã bàn giao · 08:11 → Design', ['requirement.md', 'tasks.md'], false],
      ['Đã bàn giao · 10:05 → Develop', ['design.md'], false],
      ['Chưa tới → QA', ['PR #221', 'diff'], false],
    ]);
    expect(fl?.cards[0]?.style).toContain('left:78px;top:228px;width:176px');
    expect(fl?.cards[0]?.style).toContain('background:#161A21;border:1px solid rgba(95,212,156,0.5)');
    expect(fl?.cards[2]?.style).toContain('border:1px dashed rgba(107,115,133,0.5)');
  });

  it('offers "Mở session để xác nhận" on a handoff that waits for the user', () => {
    const given = actions();
    const { fl } = view({ run: 'r2' }, [], given);
    expect(fl?.cards[1]).toMatchObject({
      label: 'Chờ bạn xác nhận → Develop',
      files: ['design.md', 'migration-plan.md'],
      canApprove: true,
    });
    expect(fl?.cards[1]?.style).toContain(
      'background:rgba(242,179,61,0.08);border:1px solid rgba(242,179,61,0.5);animation:dcpulsea 1.8s ease-out infinite',
    );
    fl?.cards[1]?.approve();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'r2', phase: 0, tab: 'chat', draft: '' });
    expect(given.openSession).toHaveBeenCalledExactlyOnceWith('r2', 0);
  });

  it('shows skipped phases, a standalone ticket and the loop back', () => {
    const { fl } = view({ run: 'r5' });
    // Four phases: the gap shrinks so everything fits.
    expect(fl?.nodes.map((node) => node.style.match(/left:(\d+)px/)?.[1])).toEqual([
      '161',
      '366',
      '570',
      '775',
    ]);
    expect(fl?.start).toMatchObject({ cap: 'START', label: 'PROJ-138', aria: 'Bắt đầu PROJ-138' });
    expect(fl?.start.style).toContain('cursor:default;background:#161A21;border:1px solid #3A404D');
    expect(fl?.end.style).toContain(
      'background:rgba(76,195,138,0.10);border:1px solid #4CC38A;color:#5FD49C',
    );
    expect(fl?.cards.map((card) => [card.label, card.files])).toEqual([
      ['Bỏ qua phase → Design', ['cấu hình team']],
      ['Đã bàn giao · 07:50 → Develop', ['tasks.md']],
      ['Đã bàn giao · 08:22 → QA', ['PR #212']],
    ]);
    expect(fl?.nodes[2]).toMatchObject({ multi: true, rounds: '2' });
    expect(fl?.loops).toHaveLength(1);
    expect(fl?.loops[0]).toMatchObject({
      d: 'M 857 56 C 857 14, 652 14, 652 48',
      label: '↻ QA trả về 08:31 · Develop dùng lại session cũ',
    });
    expect(fl?.loops[0]?.labelStyle).toContain('left:605px;top:4px;width:300px');
    expect(fl?.loops[0]?.head).toContain('left:647px;top:47px');
  });
});

describe('review of a finished agent', () => {
  const reviewView = (state: Partial<AgentsState> = {}, given = actions(), review = REVIEW) =>
    buildAgentsView(
      { overview: overviewOf([...RUNS, review]), chat: [], now: NOW },
      { ...INITIAL_AGENTS_STATE, ...state },
      given,
    );

  it('offers "Duyệt kết quả" on a last phase that waits for the user', () => {
    const given = actions();
    const v = reviewView({ run: 'cc1' }, given);
    expect(v.sel).toMatchObject({
      statusLabel: 'Chờ bạn',
      canReview: true,
      canApprove: false,
      toName: 'END',
    });
    expect(v.sel?.pillStyle).toContain('color:#F2B33D');
    v.sel?.review();
    expect(given.approve).toHaveBeenCalledTimes(1);
    expect(given.approve).toHaveBeenCalledWith('cc1', 0);
    expect(v.fl?.nodes[0]).toMatchObject({ statusLabel: 'Chờ bạn', aria: 'Phase Claude Code, Chờ bạn' });
    expect(v.fl?.end.style).toContain('border:1px dashed #3A404D');
    expect(v.events.at(-1)).toMatchObject({
      t: 'bây giờ',
      who: 'Claude Code',
      text: 'đã xong, chờ bạn duyệt kết quả: deploy-guide.md.',
    });
  });

  it('lists a run that waits for review in amber and counts it', () => {
    const v = reviewView({ q: 'PROJ-151' });
    const row = asRun(v.runRows[0]);
    expect(row.status).toBe('Claude Code xong · chờ bạn duyệt');
    expect(row.statusStyle).toContain('color:#F2B33D');
    expect(row.dots[0]?.label).toBe('Claude Code: Chờ bạn');
    const all = reviewView();
    expect(all.kpis.map((kpi) => [kpi.label, kpi.value]).slice(0, 3)).toEqual([
      ['Lần chạy đang mở', '4'],
      ['Phase đang chạy', '1'],
      ['Chờ bạn xác nhận', '2'],
    ]);
  });

  it('shows an approved last phase as done', () => {
    const approved = { ...REVIEW, phases: REVIEW.phases.map((phase) => ({ ...phase, st: 'done' as const })) };
    const v = reviewView({ run: 'cc1' }, actions(), approved);
    expect(v.sel).toMatchObject({ canReview: false, statusLabel: 'Hoàn tất' });
    expect(v.events.at(-1)).toMatchObject({ t: '✓', who: 'END', text: 'Chưa có PR.' });
  });

  it('leaves the proposals of the dashboard agents to their own screens', () => {
    const plan = run('pl1', 'PLAN', 'Giảm thời gian vào lobby', {
      team: 'Cá nhân',
      plugin: 'dev-cockpit',
      type: 'Plan',
      end: 'Chờ bạn duyệt',
      phases: [ph('scribe', 'waiting', ran(19, 21, 1, 4, 58_000, 0.47, 9))],
    });
    const v = reviewView({ run: 'pl1' }, actions(), plan);
    expect(v.sel).toMatchObject({ canReview: false, proposalIn: 'Việc cá nhân', statusLabel: 'Chờ bạn' });
  });

  it('waves in the Chibi theme: a phase that hands over is done, the one that waits is waiting', () => {
    const chibi = (run: string) =>
      buildAgentsView(
        { overview: overviewOf([...RUNS, REVIEW]), chat: [], now: NOW, chibi: true },
        { ...INITIAL_AGENTS_STATE, run },
        actions(),
      ).fl?.nodes.map((node) => node.look?.mood);
    expect(chibi('r2')).toEqual(['done', 'waiting', 'idle']);
    expect(chibi('cc1')).toEqual(['waiting']);
  });
});

describe('handoff timeline', () => {
  const lines = (v: ReturnType<typeof view>) =>
    v.events.map((event) => `${event.t} ${event.who} ${event.text}`);

  it('tells the story of a sub-task run in time order', () => {
    expect(lines(view())).toEqual([
      '08:11 Team Lead rã ticket cha PROJ-140 và bàn giao requirement.md, tasks.md (phần PROJ-142) cho Design.',
      '09:42 Design bắt đầu session “PROJ-142 · Design” để thiết kế giải pháp.',
      '10:05 Design bàn giao design.md cho Develop.',
      '10:05 Develop bắt đầu session “PROJ-142 · Develop” để implement theo design.',
    ]);
    expect(view().events[0]?.whoStyle).toBe('font-weight:700;color:#7FB2FF');
    expect(view().events[0]?.dotStyle).toContain('border:2px solid #7FB2FF');
  });

  it('puts skipped phases, a waiting handoff and the end after the timed events', () => {
    expect(lines(view({ run: 'r2' })).at(-1)).toBe(
      'bây giờ Design đã xong, AIDD chờ bạn xác nhận trong session để bàn giao design.md, migration-plan.md cho Develop.',
    );
    expect(lines(view({ run: 'r3' }))).toEqual([
      '08:11 Team Lead rã ticket cha PROJ-140 và bàn giao requirement.md, tasks.md (phần PROJ-149) cho Develop.',
      '08:15 Develop bắt đầu session “PROJ-149 · Develop” để implement theo design.',
      '09:48 Develop bàn giao PR #219 cho QA.',
      '09:48 QA bắt đầu session “PROJ-149 · QA” để viết UT, ST và chạy test.',
      '09:48 QA báo lỗi: test-report.md (3/24 fail).',
      '— Design được bỏ qua theo cấu hình team cho loại Sub-task.',
    ]);
    expect(lines(view({ run: 'r5' }))).toEqual([
      '07:40 Team Lead bắt đầu session “PROJ-138 · Team Lead” để phân tích requirement và rã task.',
      '07:50 Team Lead bàn giao tasks.md cho Develop.',
      '07:50 Develop bắt đầu session “PROJ-138 · Develop” để implement theo design.',
      '08:22 Develop bàn giao PR #212 cho QA.',
      '08:22 QA bắt đầu session “PROJ-138 · QA” để viết UT, ST và chạy test.',
      '08:31 QA trả về Develop (2 test reconnect fail) → Develop tiếp tục trong session cũ “PROJ-138 · Develop”, lượt 2.',
      '— Design được bỏ qua theo cấu hình team cho loại Bug.',
      '✓ END PR #212 đã merge.',
    ]);
  });

  it('prefers the reason the session gave for a failure', () => {
    const runs = RUNS.map((entry) =>
      entry.id === 'r3'
        ? {
            ...entry,
            phases: entry.phases.map((phase) =>
              phase.st === 'failed' ? { ...phase, error: 'rate_limit' } : phase,
            ),
          }
        : entry,
    );
    const v = buildAgentsView(
      { overview: overviewOf(runs), chat: [], now: NOW },
      { ...INITIAL_AGENTS_STATE, run: 'r3' },
      actions(),
    );
    expect(v.events.map((event) => event.text)).toContain('báo lỗi: rate_limit.');
  });
});

describe('session panel', () => {
  it('describes the selected phase', () => {
    const { sel } = view();
    expect(sel).toMatchObject({
      runId: 'r1',
      phase: 1,
      name: 'Develop',
      model: 'Sonnet 5.5',
      session: 'PROJ-142 · Develop',
      statusLabel: 'Đang chạy',
      isPending: false,
      isSkipped: false,
      hasSession: true,
      placeholder: 'Nhắn cho agent Develop… (Enter để gửi)',
      fromName: 'Design',
      toName: 'QA',
      inputs: ['design.md'],
      outputs: ['PR #221 (đang làm)'],
      canApprove: false,
    });
    expect(sel?.metrics).toEqual([
      { label: 'Thời gian', value: '18m' },
      { label: 'Token', value: '412k' },
      { label: 'Chi phí', value: '$3.84' },
      { label: 'Context', value: '38%' },
    ]);
    expect(sel?.info).toEqual([
      { k: 'Team · plugin', v: 'Team Game · aidd-game' },
      { k: 'Agent', v: 'Develop' },
      { k: 'Model', v: 'Sonnet 5.5 (theo plugin)' },
      { k: 'Session', v: 'PROJ-142 · Develop' },
      { k: 'Số lượt chạy', v: '1' },
      { k: 'Bắt đầu', v: '10:05' },
      { k: 'Thư mục bàn giao', v: '.planning/PROJ-142/' },
      { k: 'Nhiệm vụ', v: 'implement theo design' },
    ]);
    expect(sel?.pillStyle).toBe(
      'font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;color:#7FB2FF;background:rgba(127,178,255,0.14)',
    );
  });

  it('names where the first phase gets its input from and where the last one hands over to', () => {
    expect(view({ run: 'r1', phase: 0 }).sel).toMatchObject({
      fromName: 'PROJ-140 · Team Lead',
      toName: 'Develop',
      inputs: ['Jira PROJ-142', 'PROJ-140/requirement.md', 'PROJ-140/tasks.md'],
      outputs: ['design.md'],
    });
    expect(view({ run: 'r5', phase: 0 }).sel).toMatchObject({
      fromName: 'START · PROJ-138',
      inputs: ['Jira PROJ-138'],
    });
    expect(view({ run: 'r5', phase: 3 }).sel).toMatchObject({ toName: 'END', inputs: ['PR #212'] });
    expect(view({ run: 'r5', phase: 2 }).sel?.info[4]).toEqual({
      k: 'Số lượt chạy',
      v: '2 · dùng lại session cũ, không tạo mới',
    });
    expect(view({ run: 'r7' }).sel).toMatchObject({
      session: 'LOG · Scribe',
      fromName: 'START · LOG',
      toName: 'END',
    });
  });

  it('knows a phase that has not started, was skipped, or waits for the user', () => {
    expect(view({ run: 'r1', phase: 2 }).sel).toMatchObject({
      isPending: true,
      hasSession: false,
      statusLabel: 'Chưa tới',
      outputs: ['—'],
      inputs: ['PR #221', 'diff'],
    });
    expect(view({ run: 'r1', phase: 2 }).sel?.info[5]).toEqual({ k: 'Bắt đầu', v: '—' });
    expect(view({ run: 'r3', phase: 0 }).sel).toMatchObject({
      isSkipped: true,
      hasSession: false,
      statusLabel: 'Bỏ qua',
    });
    expect(view({ run: 'r2', phase: 0 }).sel).toMatchObject({
      canApprove: true,
      canReview: false,
      statusLabel: 'Chờ bạn',
      toName: 'Develop',
    });
  });

  it('styles the chat bubbles by kind and labels them', () => {
    const chat: SessionChatMessage[] = [
      { kind: 'from', text: 'Nhận bàn giao: design.md' },
      { kind: 'assistant', text: 'Mình là agent Develop' },
      { kind: 'tool', text: 'Read .planning/PROJ-142/design.md' },
      { kind: 'user', text: 'chạy lại test' },
      { kind: 'result', text: 'Đã xong' },
      { kind: 'error', text: 'Có lỗi' },
    ];
    const bubbles = view({}, chat).sel?.chat ?? [];
    expect(bubbles.map((bubble) => [bubble.hasLabel, bubble.label])).toEqual([
      [true, 'NHẬN BÀN GIAO'],
      [false, ''],
      [true, 'TOOL'],
      [false, ''],
      [true, 'KẾT QUẢ'],
      [true, 'LỖI'],
    ]);
    expect(bubbles[0]?.style).toBe(
      'background:rgba(95,212,156,0.08);border:1px solid rgba(95,212,156,0.4);border-radius:8px;padding:9px 12px;font-size:13px',
    );
    expect(bubbles[0]?.labelStyle).toBe(
      'font-size:10px;font-weight:700;letter-spacing:0.06em;margin-bottom:4px;color:#5FD49C',
    );
    expect(bubbles[3]?.style).toContain('align-self:flex-end;max-width:85%;background:#23324D');
    expect(bubbles[2]?.style).toContain('font-family:JetBrains Mono,monospace');
    expect(view({ run: 'r1', phase: 0 }, chat).sel?.chat[0]?.label).toBe('ĐẦU VÀO');
  });

  it('sends the draft to the agent of the selected phase and clears it', () => {
    const given = actions();
    view({ draft: '  chạy lại test reconnect ' }, [], given).send();
    expect(given.send).toHaveBeenCalledExactlyOnceWith('r1', 1, 'chạy lại test reconnect');
    expect(given.setState).toHaveBeenLastCalledWith({ draft: '', tab: 'chat' });

    const empty = actions();
    view({ draft: '   ' }, [], empty).send();
    expect(empty.send).not.toHaveBeenCalled();
    expect(empty.setState).not.toHaveBeenCalled();
  });

  it('opens the session of the selected phase, picks nodes and switches tabs', () => {
    const given = actions();
    const v = view({ tab: 'info' }, [], given);
    expect([v.isChat, v.isHandoff, v.isInfo]).toEqual([false, false, true]);
    v.sel?.openSession();
    expect(given.openSession).toHaveBeenCalledExactlyOnceWith('r1', 1);
    v.fl?.nodes[0]?.pick();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'r1', phase: 0, tab: 'chat', draft: '' });
    v.setTab('handoff');
    expect(given.setState).toHaveBeenLastCalledWith({ tab: 'handoff' });
    v.onDraft('xin chào');
    expect(given.setState).toHaveBeenLastCalledWith({ draft: 'xin chào' });
    v.fl?.start.pick();
    expect(given.setState).toHaveBeenLastCalledWith({ run: 'p140', phase: 0, tab: 'chat', draft: '' });
  });
});

describe('no runs at all', () => {
  it('shows the empty line and nothing about a selected run', () => {
    const v = buildAgentsView(
      { overview: overviewOf([]), chat: [], now: NOW },
      INITIAL_AGENTS_STATE,
      actions(),
    );
    expect(v).toMatchObject({
      noRuns: true,
      runRows: [],
      runCount: '0',
      run: null,
      fl: null,
      sel: null,
      events: [],
      plugin: '—',
    });
    expect(v.rpg.show).toBe(false);
    expect(() => v.send()).not.toThrow();
  });
});

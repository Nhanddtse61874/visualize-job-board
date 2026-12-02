import type { PdcaItem, PlanProposal, Task, TaskGroup, TaskPlan, TasksBoard } from '@dev-cockpit/shared';
import type { ChangeEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  EMPTY_TEXT,
  INITIAL_TASKS_UI,
  buildTasksView,
  pickSelected,
  quickRanges,
  sortTasks,
  type TasksActions,
  type TasksUi,
} from './tasks.view';

const NOW = new Date(2026, 10, 20, 10, 15);
const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString();
let n = 0;
const item = (text: string, st: PdcaItem['st'], isNew = false): PdcaItem => ({
  id: `i${++n}`,
  text,
  st,
  isNew,
});

function lobbyPlan(change: Partial<TaskPlan> = {}): TaskPlan {
  n = 0;
  return {
    template: 'problem',
    cycle: 2,
    phase: 'D',
    version: 14,
    session: 'Giảm thời gian vào lobby dưới 1 giây · Planner',
    file: 'plan_lobby-load_20261119.md',
    fields: {
      problem: 'Thời gian vào lobby trung bình 2,8s',
      causes: ['Tải toàn bộ lịch sử ván', '6 request gọi tuần tự'],
    },
    pdca: {
      P: [item('Gộp 6 request', 'done'), item('Lazy-load lịch sử ván', 'active')],
      D: [item('Viết endpoint bootstrap', 'done'), item('Thêm cache vai trò', 'todo', true)],
      C: [],
      A: [item('Chu kỳ 3: thử prefetch', 'todo')],
    },
    logs: [
      {
        id: 'l2',
        date: '2026-11-19',
        text: 'Thêm cache',
        by: 'PLANNER · BẠN ĐÃ DUYỆT',
        changes: ['+ Do: cache'],
      },
      { id: 'l1', date: '2026-11-18', text: 'Ghi chú riêng', by: null, changes: [] },
    ],
    history: [
      {
        version: 14,
        at: at(19, 21, 5),
        who: 'Planner · bạn duyệt',
        label: 'Áp dụng 3 thay đổi',
        canUndo: true,
      },
      { version: 13, at: at(19, 9, 12), who: 'Bạn', label: 'Sửa mục Act', canUndo: false },
      { version: 12, at: at(18, 22, 30), who: 'Bạn', label: 'Thêm mục Plan', canUndo: false },
      {
        version: 11,
        at: at(18, 18, 44),
        who: 'Planner · bạn duyệt',
        label: 'Áp dụng 2 thay đổi',
        canUndo: false,
      },
      { version: 10, at: at(12, 8, 0), who: 'Bạn', label: 'Xóa mục Do', canUndo: false },
    ],
    proposal: null,
    updating: false,
    ...change,
  };
}

const task = (id: string, title: string, change: Partial<Task> = {}): Task => ({
  id,
  title,
  due: null,
  st: 'todo',
  note: '',
  checks: [],
  plan: null,
  updatedAt: at(10, 9, 0),
  ...change,
});

function board(plan: TaskPlan = lobbyPlan()): TasksBoard {
  const groups: TaskGroup[] = [
    {
      id: 'g1',
      name: 'Phòng Kỹ thuật',
      kind: 'Department',
      color: '#7FB2FF',
      tasks: [
        task('t7', 'Gửi báo cáo tuần', { due: '2026-11-21', note: 'Tóm tắt tiến độ' }),
        task('t4', 'Kế hoạch release', {
          st: 'active',
          checks: [
            { id: 'k1', text: 'Chốt ngày freeze', done: true },
            { id: 'k2', text: 'Viết rollback', done: false },
          ],
        }),
        task('a', 'A'),
        task('b', 'B', { st: 'done' }),
        task('c', 'C'),
      ],
    },
    {
      id: 'g2',
      name: 'Mission v2',
      kind: 'Mission',
      color: '#B3A6FF',
      tasks: [
        task('t3', 'Giảm thời gian vào lobby dưới 1 giây', {
          due: '2026-12-15',
          st: 'active',
          plan,
          updatedAt: at(19, 21, 5),
        }),
      ],
    },
  ];
  return { rev: 1, groups };
}

function actions(): TasksActions {
  return {
    set: vi.fn(),
    createGroup: vi.fn(),
    addTask: vi.fn(),
    setStatus: vi.fn(),
    setNote: vi.fn(),
    addCheck: vi.fn(),
    setCheck: vi.fn(),
    createPlan: vi.fn(),
    importPlan: vi.fn(),
    addItem: vi.fn(),
    editItem: vi.fn(),
    cycleItem: vi.fn(),
    removeItem: vi.fn(),
    undo: vi.fn(),
    proposeCycle: vi.fn(),
    submitLog: vi.fn(),
    saveProposal: vi.fn(),
    refreshProposal: vi.fn(),
    dismissProposal: vi.fn(),
    applyProposal: vi.fn(),
    copyMarkdown: vi.fn(),
    downloadMarkdown: vi.fn(),
  };
}

function view(ui: Partial<TasksUi> = {}, data: TasksBoard = board(), act: TasksActions = actions()) {
  return buildTasksView(
    { board: data, plannerModel: 'Sonnet 5.5', now: NOW },
    { ...INITIAL_TASKS_UI, ...ui },
    act,
  );
}

const proposal = (change: Partial<PlanProposal> = {}): PlanProposal => ({
  id: 'p1',
  base: 14,
  logText: 'Xong lazy-load lịch sử ván, p50 còn 1,1s',
  rows: [
    {
      rid: 'r1',
      kind: 'done',
      phase: 'P',
      text: 'Đánh dấu xong (Plan): Lazy-load',
      include: true,
      refId: 'i2',
      value: null,
    },
    {
      rid: 'r2',
      kind: 'add',
      phase: 'C',
      text: 'Ghi nhận số liệu: 1,1s',
      include: true,
      refId: null,
      value: null,
    },
    { rid: 'r3', kind: 'add', phase: 'A', text: '  ', include: true, refId: null, value: null },
    {
      rid: 'r4',
      kind: 'frame',
      phase: 'P',
      text: 'Mục tiêu cải thiện: p50 dưới 1s',
      include: false,
      refId: 'target',
      value: 'p50 dưới 1s',
    },
  ],
  phaseTo: 'C',
  includePhase: true,
  newCycle: false,
  session: 'Planner',
  ...change,
});

describe('selection and header', () => {
  it('selects the most recently changed task until the user picks one', () => {
    expect(pickSelected(board(), null)?.task.id).toBe('t3');
    expect(pickSelected(board(), 't7')?.task.id).toBe('t7');
    expect(pickSelected(board(), 'gone')?.task.id).toBe('t3');
    expect(pickSelected({ rev: 0, groups: [] }, null)).toBeNull();
  });

  it('counts groups, plans and tasks without plan', () => {
    expect(view().stats).toEqual([
      { value: '2', label: 'group' },
      { value: '1', label: 'task có plan' },
      { value: '5', label: 'việc đơn' },
    ]);
  });

  it('describes the selected task and its plan', () => {
    const v = view();
    expect(v.sel).toMatchObject({
      some: true,
      none: false,
      title: 'Giảm thời gian vào lobby dưới 1 giây',
      groupName: 'Mission v2',
      due: '15/12',
      hasPlan: true,
      noPlan: false,
      cycle: '2',
      pct: '40%',
      version: 'v14',
    });
    expect(v.sel.groupDot).toContain('background:#B3A6FF');
    expect(v.tplChip.label).toBe('Problem-driven');
    expect(v.tplChip.style).toContain('color:#FF8F8F');
    expect(v.todayLabel).toBe('Hôm nay · 20/11/2026');
    expect(v.jumpTargets.map((target) => target.id)).toEqual([
      'groups-title',
      'plan-title',
      'sec-frame',
      'sec-pdca',
      'sec-log',
      'sec-history',
    ]);
  });

  it('shows one line of text when there is no task yet', () => {
    const v = view({}, { rev: 0, groups: [] });
    expect(v.sel).toMatchObject({ none: true, some: false, hasPlan: false, noPlan: false });
    expect(v.emptyText).toBe(EMPTY_TEXT);
    expect(v.jumpTargets).toHaveLength(2);
    expect(v.stats.map((stat) => stat.value)).toEqual(['0', '0', '0']);
  });
});

describe('groups and tasks', () => {
  it('builds the group cards with their colour, icon and four tasks per page', () => {
    const act = actions();
    const [first, second] = view({}, board(), act).groups;
    expect(first).toMatchObject({
      name: 'Phòng Kỹ thuật',
      kind: 'Department',
      count: '5 task',
      open: true,
      expanded: 'true',
      toggleLabel: 'Thu gọn Phòng Kỹ thuật',
      chevron: 'M6 15l6-6 6 6',
      notAdding: true,
    });
    expect(first?.cardStyle).toContain('border-top:3px solid #7FB2FF');
    expect(first?.avatarStyle).toContain('background:rgba(127,178,255,0.14)');
    expect(first?.tasks).toHaveLength(4);
    expect(first?.pg).toMatchObject({ show: true, info: '1–4 / 5' });
    expect(first?.pg.pages.map((page) => [page.label, page.current])).toEqual([
      ['1', 'page'],
      ['2', 'false'],
    ]);
    expect(second?.pg.show).toBe(false);

    first?.pg.next();
    expect(act.set).toHaveBeenCalledWith({ taskPages: { g1: 1 } });
    first?.pg.prev();
    expect(act.set).toHaveBeenCalledTimes(1);
    first?.toggle();
    expect(act.set).toHaveBeenLastCalledWith({ collapsed: { g1: true } });

    const collapsed = view({ collapsed: { g1: true }, taskPages: { g1: 1 } }).groups[0];
    expect(collapsed).toMatchObject({ open: false, expanded: 'false', toggleLabel: 'Mở Phòng Kỹ thuật' });
    expect(collapsed?.tasks.map((item) => item.title)).toEqual(['B']);
  });

  it('labels a task by its plan phase or by its status', () => {
    const v = view();
    const [report, release] = v.groups[0]?.tasks ?? [];
    const done = view({ taskPages: { g1: 1 } }).groups[0]?.tasks[0];
    expect(report).toMatchObject({
      due: '21/11',
      pct: '0%',
      planLabel: 'Việc đơn · Chưa làm',
      pressed: 'false',
    });
    expect(release).toMatchObject({ due: '—', pct: '50%', planLabel: 'Việc đơn · Đang làm' });
    expect(release?.dotStyle).toContain('animation:dcpulse');
    expect(done).toMatchObject({ pct: '100%', planLabel: 'Việc đơn · Xong' });
    expect(done?.barStyle).toContain('width:100%;background:#4CC38A');

    const lobby = v.groups[1]?.tasks[0];
    expect(lobby).toMatchObject({ due: '15/12', pct: '40%', planLabel: 'Problem · Do', pressed: 'true' });
    expect(lobby?.planStyle).toContain('color:#B3A6FF');
    expect(lobby?.style).toContain('border:1px solid #B3A6FF;box-shadow:0 0 0 3px rgba(179,166,255,0.2)');
  });

  it('picking a task resets what belongs to the previous one', () => {
    const act = actions();
    view({}, board(), act).groups[0]?.tasks[0]?.pick();
    expect(act.set).toHaveBeenCalledWith({
      selected: 't7',
      importNote: null,
      itemError: null,
      showMd: false,
      log: '',
      editing: null,
      adding: null,
      taskPages: { g1: 0, g2: 0 },
      histPage: 0,
      logPage: 0,
      logFrom: '',
      logTo: '',
      histFrom: '',
      histTo: '',
    });
  });

  it('sortTasks puts unfinished tasks first by due date, then finished ones', () => {
    const tasks = board().groups[0]?.tasks ?? [];
    expect(sortTasks(tasks, 'todo').map((t) => t.id)).toEqual(['t7', 't4', 'a', 'c', 'b']);
    expect(sortTasks(tasks, 'added').map((t) => t.id)).toEqual(['t7', 't4', 'a', 'b', 'c']);
  });

  it('a group opens on the page of the selected task, until the user pages it', () => {
    const v = view({ selected: 'b' });
    expect(v.groups[0]?.tasks.map((t) => t.title)).toEqual(['B']);
    expect(v.groups[0]?.pg.pages[1]?.current).toBe('page');
    expect(view({ selected: 'b', taskPages: { g1: 0 } }).groups[0]?.tasks).toHaveLength(4);
  });

  it("picking freezes every group's page; adding lets the group follow the new task", () => {
    const act = actions();
    view({ selected: 'b' }, board(), act).groups[0]?.tasks[0]?.pick();
    expect(act.set).toHaveBeenCalledWith(
      expect.objectContaining({ selected: 'b', taskPages: { g1: 1, g2: 0 } }),
    );

    const adding = actions();
    view(
      { selected: 'b', addingTo: 'g1', newTask: 'D', taskPages: { g2: 0 } },
      board(),
      adding,
    ).groups[0]?.addTask();
    expect(adding.set).toHaveBeenCalledWith({ taskPages: { g2: 0 } });
    expect(adding.addTask).toHaveBeenCalledWith('g1', 'D');
  });

  it('the task sort goes back to each group default page', () => {
    const act = actions();
    const v = view({}, board(), act);
    expect(v.tsort.value).toBe('todo');
    expect(v.tsort.options.map((o) => o.label)).toEqual(['Cần làm trước', 'Thứ tự thêm']);
    v.tsort.onChange('added');
    expect(act.set).toHaveBeenLastCalledWith({ taskSort: 'added', taskPages: {} });
  });

  it('sorts logs and versions and keeps the newest version marked', () => {
    const act = actions();
    const oldest = view({ histSort: 'asc' }, board(), act);
    expect(oldest.history.map((entry) => entry.v)).toEqual(['v10', 'v11', 'v12', 'v13']);
    expect(oldest.history.every((entry) => !entry.dotStyle.includes('box-shadow'))).toBe(true);
    const last = view({ histSort: 'asc', histPage: 1 }).history;
    expect(last.map((entry) => entry.v)).toEqual(['v14']);
    expect(last[0]?.dotStyle).toContain('border:2px solid #5B9BFF;box-shadow');
    oldest.hsort.onChange('desc');
    expect(act.set).toHaveBeenLastCalledWith({ histSort: 'desc', histPage: 0 });
    oldest.lsort.onChange('asc');
    expect(act.set).toHaveBeenLastCalledWith({ logSort: 'asc', logPage: 0 });
    const logs = view({ logSort: 'asc' }).logs.map((l) => l.date);
    expect(logs).toEqual(
      [...logs].sort((x, y) => x.slice(3).localeCompare(y.slice(3)) || x.localeCompare(y)),
    );
  });

  it('shows the page of a freshly changed version, last when the oldest comes first', () => {
    const act = actions();
    const v = view({ histSort: 'asc', editing: 'i1', editText: 'đổi' }, board(), act);
    v.saveEdit();
    expect(act.set).toHaveBeenCalledWith({ histPage: Number.MAX_SAFE_INTEGER });
  });

  it('creates groups and tasks only with a name', () => {
    const act = actions();
    view({ newGroup: '   ', newTask: ' ' }, board(), act).addGroup();
    view({ newGroup: '   ', newTask: ' ' }, board(), act).groups[0]?.addTask();
    expect(act.createGroup).not.toHaveBeenCalled();
    expect(act.addTask).not.toHaveBeenCalled();

    const v = view(
      { newGroup: ' Mission Q1 ', newGroupKind: 'Mission', newTask: ' Viết blog ', addingTo: 'g1' },
      board(),
      act,
    );
    expect(v.groups[0]).toMatchObject({ isAdding: true, notAdding: false });
    v.addGroup();
    v.groups[0]?.addTask();
    expect(act.createGroup).toHaveBeenCalledWith('Mission Q1', 'Mission');
    expect(act.addTask).toHaveBeenCalledWith('g1', 'Viết blog');
  });
});

describe('"việc đơn"', () => {
  it('shows status, note and checklist and sends changes', () => {
    const act = actions();
    const v = view({ selected: 't4', checkText: ' Liệt kê màn hình ' }, board(), act);
    expect(v.sel).toMatchObject({ hasPlan: false, noPlan: true });
    expect(v.plainTabs.map((tab) => [tab.label, tab.checked])).toEqual([
      ['Chưa làm', 'false'],
      ['Đang làm', 'true'],
      ['Xong', 'false'],
    ]);
    expect(v.plainTabs[1]?.style).toContain('background:rgba(127,178,255,0.2);color:#7FB2FF');
    expect(v.plainCheckCount).toBe('1/2');
    expect(v.plainChecks.map((check) => [check.text, check.mark, check.pressed, check.aria])).toEqual([
      ['Chốt ngày freeze', '✓', 'true', 'Bỏ đánh dấu: Chốt ngày freeze'],
      ['Viết rollback', '', 'false', 'Đánh dấu xong: Viết rollback'],
    ]);
    expect(v.plainChecks[0]?.textStyle).toContain('text-decoration:line-through');
    expect(v.jumpTargets).toHaveLength(2);

    v.plainTabs[2]?.pick();
    v.plainChecks[1]?.toggle();
    v.addCheck();
    v.onPlainNote('Ghi chú mới');
    v.createProblem();
    expect(act.setStatus).toHaveBeenCalledWith('t4', 'done');
    expect(act.setCheck).toHaveBeenCalledWith('t4', 'k2', true);
    expect(act.addCheck).toHaveBeenCalledWith('t4', 'Liệt kê màn hình');
    expect(act.set).toHaveBeenCalledWith({ checkText: '' });
    expect(act.setNote).toHaveBeenCalledWith('t4', 'Ghi chú mới');
    expect(act.createPlan).toHaveBeenCalledWith('t4', 'problem');
  });

  it('prefers the note being typed over the stored one, for that task only', () => {
    expect(view({ selected: 't7' }).plainNote).toBe('Tóm tắt tiến độ');
    expect(view({ selected: 't7', note: { taskId: 't7', text: 'Đang gõ' } }).plainNote).toBe('Đang gõ');
    expect(view({ selected: 't7', note: { taskId: 't4', text: 'Đang gõ' } }).plainNote).toBe(
      'Tóm tắt tiến độ',
    );
  });
});

describe('plan', () => {
  it('fills the frame of the template and marks missing sections', () => {
    const frame = view().frame;
    expect(frame.map((section) => [section.num, section.label, section.isText, section.isList])).toEqual([
      ['1', 'Vấn đề', true, false],
      ['2', 'Hiện trạng (số liệu)', true, false],
      ['3', 'Nguyên nhân gốc', false, true],
      ['4', 'Mục tiêu cải thiện', true, false],
    ]);
    expect(frame[0]?.text).toBe('Thời gian vào lobby trung bình 2,8s');
    expect(frame[0]?.style).toContain('border-left:3px solid #FF8F8F');
    expect(frame[1]?.text).toBe('Chưa có · nhập nhật ký để session đề xuất nội dung');
    expect(frame[1]?.textStyle).toContain('color:#6B7385;font-style:italic');
    expect(frame[2]?.list).toEqual(['Tải toàn bộ lịch sử ván', '6 request gọi tuần tự']);

    const purpose = view({}, board(lobbyPlan({ template: 'purpose', fields: {} })));
    expect(purpose.frame.map((section) => section.label)).toEqual([
      'Mục đích (Why)',
      'Ai được lợi',
      'Kết quả mong muốn',
      'Tiêu chí thành công',
    ]);
    expect(purpose.tplChip).toMatchObject({ label: 'Purpose-driven' });
    expect(purpose.tplChip.style).toContain('color:#9CC2FF');
  });

  it('shows a section with several ideas as a bullet list and cleans bullets and numbers', () => {
    const frame = view(
      {},
      board(
        lobbyPlan({
          fields: {
            problem: 'Một ý',
            current: '- p50 2,8s\n- p95 5,1s\n\n',
            causes: ['1. Tải lịch sử', '2) 6 request'],
            target: '',
          },
        }),
      ),
    ).frame;
    expect(frame[0]).toMatchObject({ isText: true, isBullets: false, text: 'Một ý' });
    expect(frame[1]).toMatchObject({ isText: false, isBullets: true, bullets: ['p50 2,8s', 'p95 5,1s'] });
    expect(frame[2]).toMatchObject({ isList: true, isBullets: false, list: ['Tải lịch sử', '6 request'] });
    expect(frame[3]).toMatchObject({
      isText: true,
      text: 'Chưa có · nhập nhật ký để session đề xuất nội dung',
    });
    expect(frame[3]?.textStyle).toContain('font-style:italic');
  });

  it('puts every PDCA item in a box of its own', () => {
    const items = view().pdca[0]?.items ?? [];
    expect(items[0]?.rowStyle).toContain('background:#161920;border:1px solid #2A2F3A');
    expect(items[0]?.rowStyle).toContain('padding:5px 6px');
    const fresh = view().pdca[1]?.items[1];
    expect(fresh?.rowStyle).toContain('background:rgba(91,155,255,0.08)');
    expect(fresh?.text).toBe('Thêm cache vai trò');
  });

  it('draws the four phases around the current one', () => {
    const v = view();
    expect(v.pdca.map((phase) => [phase.letter, phase.name, phase.vn, phase.state])).toEqual([
      ['P', 'Plan', 'Lập kế hoạch', 'Xong'],
      ['D', 'Do', 'Thực hiện', 'Đang ở đây'],
      ['C', 'Check', 'Đánh giá', 'Sắp tới'],
      ['A', 'Act', 'Cải tiến', 'Sắp tới'],
    ]);
    expect(v.pdca[1]?.cardStyle).toContain('border-left:1px solid #B3A6FF');
    expect(v.pdca[1]?.avatarStyle).toContain('animation:dcpulse');
    expect(v.pdca[0]?.chipStyle).toContain('color:#5FD49C;background:rgba(76,195,138,0.12)');
    expect(v.arrows.map((arrow) => arrow.pos)).toEqual([
      'position:absolute;top:36px;left:170px;overflow:visible',
      'position:absolute;top:36px;left:366px;overflow:visible',
      'position:absolute;top:36px;left:562px;overflow:visible',
    ]);
    expect(v.arrows[0]?.line).toContain('stroke:#B3A6FF;stroke-dasharray:4 5;animation:dcflow');
    expect(v.arrows[1]?.line).toContain('stroke:#3A404D;stroke-dasharray:3 4');

    const [done, active] = v.pdca[0]?.items ?? [];
    expect(done).toMatchObject({ mark: '✓', statusAria: 'Trạng thái: xong. Bấm để đổi', isNew: false });
    expect(active).toMatchObject({
      mark: '●',
      statusAria: 'Trạng thái: đang làm. Bấm để đổi',
      editAria: 'Sửa: Lazy-load lịch sử ván',
      removeAria: 'Xóa: Lazy-load lịch sử ván',
    });
    const fresh = v.pdca[1]?.items[1];
    expect(fresh).toMatchObject({ mark: '', isNew: true });
    expect(fresh?.markStyle).toContain('background:transparent;border:1.5px solid #4A5160');
    expect(fresh?.rowStyle).toContain('background:rgba(91,155,255,0.08)');
  });

  it('turns PDCA actions into requests', () => {
    const act = actions();
    const v = view(
      { editing: 'i2', editText: ' Lazy-load v2 ', adding: 'C', addText: ' p50: 1,1s ' },
      board(),
      act,
    );
    const active = v.pdca[0]?.items[1];
    expect(active).toMatchObject({ isEditing: true, notEditing: false });
    expect(v.pdca[2]).toMatchObject({ isAdding: true, notAdding: false });

    active?.cycle();
    active?.remove();
    v.saveEdit();
    v.saveAdd();
    v.undo();
    v.proposeCycle();
    expect(act.cycleItem).toHaveBeenCalledWith('t3', 'i2');
    expect(act.removeItem).toHaveBeenCalledWith('t3', 'i2');
    expect(act.editItem).toHaveBeenCalledWith('t3', 'i2', 'Lazy-load v2');
    expect(act.addItem).toHaveBeenCalledWith('t3', 'C', 'p50: 1,1s');
    // The editors close when the server has the item (the page does that), not before.
    expect(act.set).not.toHaveBeenCalledWith(expect.objectContaining({ editing: null, editText: '' }));
    expect(act.set).not.toHaveBeenCalledWith(expect.objectContaining({ adding: null }));
    expect(act.undo).toHaveBeenCalledWith('t3');
    expect(act.proposeCycle).toHaveBeenCalledWith('t3');

    v.pdca[3]?.startAdd();
    expect(act.set).toHaveBeenLastCalledWith({ adding: 'A', addText: '', editing: null, itemError: null });
    v.pdca[0]?.items[0]?.edit();
    expect(act.set).toHaveBeenLastCalledWith({
      editing: 'i1',
      editText: 'Gộp 6 request',
      adding: null,
      itemError: null,
    });
  });

  it('keeps the editor open and says so when an item is longer than the app holds', () => {
    const act = actions();
    const long = 'x'.repeat(3001);
    const v = view({ editing: 'i2', editText: long, adding: 'C', addText: long }, board(), act);
    v.saveEdit();
    v.saveAdd();
    expect(act.editItem).not.toHaveBeenCalled();
    expect(act.addItem).not.toHaveBeenCalled();
    expect(act.set).toHaveBeenCalledWith({ itemError: { taskId: 't3', text: 'Mục dài tối đa 3.000 ký tự' } });

    // An item of exactly 3.000 characters goes to the server.
    view({ editing: 'i2', editText: 'y'.repeat(3000) }, board(), act).saveEdit();
    expect(act.editItem).toHaveBeenCalledWith('t3', 'i2', 'y'.repeat(3000));
  });

  it('shows the reason an item was refused for the selected task only, and closes it', () => {
    const act = actions();
    const note = { taskId: 't3', text: 'Lỗi' };
    expect(view({ itemError: note }, board(), act).itemError).toMatchObject({ show: true, text: 'Lỗi' });
    expect(view({ selected: 't7', itemError: note }).itemError.show).toBe(false);
    view({ itemError: note }, board(), act).itemError.close();
    expect(act.set).toHaveBeenCalledWith({ itemError: null });
  });

  it('does not save an empty edit or an empty new item', () => {
    const act = actions();
    const v = view({ editing: 'i2', editText: '  ', adding: 'C', addText: '' }, board(), act);
    v.saveEdit();
    v.saveAdd();
    expect(act.editItem).not.toHaveBeenCalled();
    expect(act.addItem).not.toHaveBeenCalled();
    expect(act.set).toHaveBeenCalledWith({ editing: null });
    expect(act.set).toHaveBeenCalledWith({ adding: null });
  });

  it('exports the plan as markdown under the name of the task', () => {
    const act = actions();
    const v = view({ showMd: true }, board(), act);
    expect(v).toMatchObject({
      showMdPanel: true,
      mdButton: 'Ẩn bản .md',
      mdFile: 'plan-giam-thoi-gian-vao-lobby-duoi-1-giay.md',
    });
    expect(v.mdText.split('\n')[0]).toBe('# Giảm thời gian vào lobby dưới 1 giây');
    expect(v.mdText).toContain('- [ ] Lazy-load lịch sử ván _(đang làm)_');
    v.copyMd();
    v.downloadMd();
    expect(act.copyMarkdown).toHaveBeenCalledWith(v.mdText);
    expect(act.downloadMarkdown).toHaveBeenCalledWith(
      'plan-giam-thoi-gian-vao-lobby-duoi-1-giay.md',
      v.mdText,
    );
    expect(view()).toMatchObject({ showMdPanel: false, mdButton: 'Xuất .md' });
    expect(view({ selected: 't7', showMd: true }).showMdPanel).toBe(false);
  });
});

describe('daily log, history and the session', () => {
  it('computes the quick ranges from the current day', () => {
    expect(quickRanges(NOW)).toEqual([
      { label: '7 ngày', from: '2026-11-14', to: '2026-11-20' },
      { label: 'Tháng này', from: '2026-11-01', to: '2026-11-30' },
      { label: 'Kỳ này', from: '2026-10-01', to: '2027-03-31' },
      { label: 'Tất cả', from: '', to: '' },
    ]);
    expect(quickRanges(new Date(2027, 1, 3))[0]).toEqual({
      label: '7 ngày',
      from: '2027-01-28',
      to: '2027-02-03',
    });
  });

  it('lists history four per page with the newest marked and undoable', () => {
    const act = actions();
    const v = view({}, board(), act);
    expect(v.historyCount).toBe('5 phiên bản');
    expect(v.hpg).toMatchObject({ show: true, info: '1–4 / 5' });
    expect(v.history.map((entry) => [entry.v, entry.time, entry.who, entry.canUndo])).toEqual([
      ['v14', '19/11 21:05', 'Planner · bạn duyệt', true],
      ['v13', '19/11 09:12', 'Bạn', false],
      ['v12', '18/11 22:30', 'Bạn', false],
      ['v11', '18/11 18:44', 'Planner · bạn duyệt', false],
    ]);
    expect(v.history[0]?.dotStyle).toContain('border:2px solid #5B9BFF;box-shadow');
    expect(v.history[1]?.dotStyle).toContain('border:2px solid #4A5160');
    expect(v.hrc).toMatchObject({ from: '', to: '', active: false, empty: false });

    v.hpg.next();
    expect(act.set).toHaveBeenLastCalledWith({ histPage: 1 });
    v.hrc.set('2026-11-19', '');
    expect(act.set).toHaveBeenLastCalledWith({ histFrom: '2026-11-19', histTo: '', histPage: 0 });
    expect(view({ histPage: 1 }).history.map((entry) => entry.v)).toEqual(['v10']);
  });

  it('filters history and logs by date', () => {
    const v = view({ histFrom: '2026-11-19', logTo: '2026-11-18' });
    expect(v.hrc).toMatchObject({ active: true, empty: false, info: 'Tìm thấy 2/5' });
    expect(v.history.map((entry) => entry.v)).toEqual(['v14', 'v13']);
    expect(v.hpg.show).toBe(false);
    expect(v.lrc).toMatchObject({ active: true, info: 'Tìm thấy 1/2' });
    expect(v.logs.map((log) => log.date)).toEqual(['18/11']);

    const none = view({ histFrom: '2026-12-01', logFrom: '2026-12-01' });
    expect(none.hrc).toMatchObject({ empty: true, info: 'Tìm thấy 0/5' });
    expect(none.lrc.empty).toBe(true);
  });

  it('shows the Planner box only for logs something was applied from', () => {
    expect(view().logs).toEqual([
      {
        date: '19/11',
        text: 'Thêm cache',
        hasBy: true,
        by: 'PLANNER · BẠN ĐÃ DUYỆT',
        changes: ['+ Do: cache'],
      },
      { date: '18/11', text: 'Ghi chú riêng', hasBy: false, by: '', changes: [] },
    ]);
  });

  it('describes the session: ready, reading the log, waiting for approval', () => {
    const ready = view();
    expect(ready.sessionChip.label).toBe(
      'Session Giảm thời gian vào lobby dưới 1 giây · Planner (Sonnet 5.5) · sẵn sàng',
    );
    expect(ready.sessionChip.dot).toContain('background:#5FD49C');
    expect(ready.sessionChip.hint).toContain('Plan lưu tại logs/plan/plan_lobby-load_20261119.md');
    expect(ready.submitLabel).toBe('Gửi cho session');

    const reading = view({}, board(lobbyPlan({ updating: true })));
    expect(reading.sessionChip.label).toContain('· đang đọc nhật ký…');
    expect(reading.sessionChip.dot).toContain('animation:dcpulse 1.2s');
    expect(reading.submitLabel).toBe('Session đang đọc nhật ký…');
    expect(reading.submitStyle).toContain('background:#262B36;color:#9CC2FF');

    const waiting = view({}, board(lobbyPlan({ proposal: proposal() })));
    expect(waiting.sessionChip.label).toContain('· chờ bạn duyệt');
    expect(waiting.sessionChip.dot).toContain('animation:dcpulsep');
  });

  it('sends a log only when there is text and the Planner is not busy', () => {
    const act = actions();
    view({ log: '   ' }, board(), act).submitLog();
    view({ log: 'Xong' }, board(lobbyPlan({ updating: true })), act).submitLog();
    expect(act.submitLog).not.toHaveBeenCalled();
    view({ log: ' Xong lazy-load ' }, board(), act).submitLog();
    expect(act.submitLog).toHaveBeenCalledWith('t3', 'Xong lazy-load');
  });
});

describe('a new entry is shown whichever way the lists are ordered', () => {
  it.each([
    ['desc', 0],
    ['asc', Number.MAX_SAFE_INTEGER],
  ] as const)('undo and a sent log open the newest page (%s)', (order, page) => {
    const act = actions();
    const v = view({ histSort: order, logSort: order }, board(), act);
    v.undo();
    expect(act.set).toHaveBeenLastCalledWith({ histPage: page });
    expect(act.undo).toHaveBeenCalledWith('t3');
    view({ histSort: order, logSort: order, log: 'Xong' }, board(), act).submitLog();
    expect(act.set).toHaveBeenLastCalledWith({ logPage: page });
    expect(act.submitLog).toHaveBeenCalledWith('t3', 'Xong');
  });

  it('a status change frees the page of the selected group, so the group follows the task', () => {
    const act = actions();
    // Finishing a task moves it behind the others of its group; the other groups keep their page.
    const v = view({ selected: 'a', taskPages: { g1: 0, g2: 0 } }, board(), act);
    v.plainTabs[2]?.pick();
    expect(act.set).toHaveBeenCalledWith({ taskPages: { g2: 0 } });
    expect(act.setStatus).toHaveBeenCalledWith('a', 'done');
  });
});

describe('proposal', () => {
  it('shows the rows of a proposal and counts what will be applied', () => {
    const v = view({}, board(lobbyPlan({ proposal: proposal() })));
    expect(v.hasProposal).toBe(true);
    expect(v.prop).toMatchObject({
      title: 'Đề xuất từ Planner',
      sub: 'Từ nhật ký: “Xong lazy-load lịch sử ván, p50 còn 1,1s” · sửa từng dòng trước khi áp dụng',
      stale: false,
      hasPhase: true,
      phaseText: 'Do → Check',
      phasePressed: 'true',
      phaseMark: '✓',
      applyLabel: 'Áp dụng 3 thay đổi',
    });
    expect(
      v.prop.rows.map((row) => [row.kindLabel, row.isAdd, row.isDone, row.pressed, row.checkAria]),
    ).toEqual([
      ['Cập nhật', false, true, 'true', 'Bỏ chọn dòng đề xuất'],
      ['Thêm', true, false, 'true', 'Bỏ chọn dòng đề xuất'],
      ['Thêm', true, false, 'true', 'Bỏ chọn dòng đề xuất'],
      ['Cập nhật', false, true, 'false', 'Chọn dòng đề xuất'],
    ]);
    expect(v.prop.rows[0]?.rowStyle).toContain('border-left:3px solid #5FD49C');
    expect(v.prop.rows[1]?.rowStyle).toContain('border-left:3px solid #F2B33D');
    expect(v.prop.rows[3]?.rowStyle).toContain(';opacity:0.55');
    expect(view().hasProposal).toBe(false);
    expect(view().prop.rows).toEqual([]);
  });

  it('warns when the plan moved on after the proposal was made', () => {
    const v = view({}, board(lobbyPlan({ proposal: proposal({ base: 12 }) })));
    expect(v.prop).toMatchObject({ stale: true, baseV: 'v12', curV: 'v14' });
  });

  it('describes a new-cycle proposal', () => {
    const v = view(
      {},
      board(lobbyPlan({ proposal: proposal({ newCycle: true, phaseTo: 'P', logText: '' }) })),
    );
    expect(v.prop).toMatchObject({
      title: 'Đề xuất mở chu kỳ 3',
      sub: 'Các mục ở Act được chuyển thành Plan của chu kỳ mới. Sửa hoặc bỏ dòng nếu cần.',
      phaseText: 'Chu kỳ 2 → 3, bắt đầu lại từ Plan',
    });
  });

  it('saves every edit of a row as a new draft', () => {
    const act = actions();
    const v = view({}, board(lobbyPlan({ proposal: proposal() })), act);
    const save = vi.mocked(act.saveProposal);

    v.prop.rows[0]?.toggle();
    expect(save.mock.lastCall?.slice(0, 2)).toEqual(['t3', 'p1']);
    expect(save.mock.lastCall?.[2].rows[0]?.include).toBe(false);
    v.prop.rows[1]?.onText('p50: 1,1s');
    expect(save.mock.lastCall?.[2].rows[1]?.text).toBe('p50: 1,1s');
    v.prop.rows[1]?.onPhase('D');
    expect(save.mock.lastCall?.[2].rows[1]?.phase).toBe('D');
    v.prop.rows[2]?.remove();
    expect(save.mock.lastCall?.[2].rows.map((row) => row.rid)).toEqual(['r1', 'r2', 'r4']);
    v.prop.addRow();
    expect(save.mock.lastCall?.[2].rows.at(-1)).toMatchObject({
      kind: 'add',
      phase: 'A',
      text: '',
      include: true,
    });
    v.prop.togglePhase();
    expect(save.mock.lastCall?.[2].includePhase).toBe(false);
    // The proposal from the server is never changed in place.
    expect(proposal().rows[0]?.include).toBe(true);
  });

  it('shows the draft instead of the stored rows, for that proposal only', () => {
    const draft = { proposalId: 'p1', rows: [proposal().rows[1]!], includePhase: false };
    const act = actions();
    const v = view({ draft }, board(lobbyPlan({ proposal: proposal() })), act);
    expect(v.prop.rows).toHaveLength(1);
    expect(v.prop).toMatchObject({ applyLabel: 'Áp dụng 1 thay đổi', phasePressed: 'false', phaseMark: '' });
    expect(v.prop.phaseRowStyle).toContain(';opacity:0.55');

    v.prop.apply();
    expect(act.applyProposal).toHaveBeenCalledWith('t3', 'p1', { rows: draft.rows, includePhase: false });
    expect(act.set).toHaveBeenCalledWith({ histPage: 0, logPage: 0 });
    v.prop.refresh();
    v.prop.dismiss();
    expect(act.refreshProposal).toHaveBeenCalledWith('t3');
    expect(act.dismissProposal).toHaveBeenCalledWith('t3');

    const other = view(
      { draft: { ...draft, proposalId: 'old' } },
      board(lobbyPlan({ proposal: proposal() })),
    );
    expect(other.prop.rows).toHaveLength(4);
  });
});

describe('"Nhập .md"', () => {
  const chosen = (files: File[]) => {
    const input = { files, value: 'C:\\fakepath\\plan.md' };
    return { input, event: { target: input } as unknown as ChangeEvent<HTMLInputElement> };
  };

  it('sends the chosen file for the selected task and lets the same file be chosen again', () => {
    const act = actions();
    const file = new File(['# x'], 'plan.md', { type: 'text/markdown' });
    const first = chosen([file]);
    view({}, board(), act).importPlan(first.event);
    expect(act.importPlan).toHaveBeenCalledWith('t3', file);
    expect(first.input.value).toBe('');

    view({ selected: 't7' }, board(), act).importPlan(chosen([file]).event);
    expect(act.importPlan).toHaveBeenLastCalledWith('t7', file);

    const none = chosen([]);
    view({}, board(), act).importPlan(none.event);
    expect(act.importPlan).toHaveBeenCalledTimes(2);
  });

  it('shows the import message of the selected task only, and closes it', () => {
    const act = actions();
    const note = { taskId: 't3', text: 'Lỗi' };
    expect(view({ importNote: note }, board(), act).importNote).toMatchObject({ show: true, text: 'Lỗi' });
    expect(view({ selected: 't7', importNote: note }).importNote.show).toBe(false);
    view({ importNote: note }, board(), act).importNote.close();
    expect(act.set).toHaveBeenCalledWith({ importNote: null });
  });
});

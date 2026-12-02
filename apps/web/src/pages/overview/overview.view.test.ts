import { DEFAULT_SETTINGS, type Overview, type OverviewAction, type PullRequest } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildOverviewView, formatDateLine, type OverviewActions } from './overview.view';

const NOW = new Date(2026, 10, 20, 10, 15);
const at = (hour: number, minute: number): string => new Date(2026, 10, 20, hour, minute).toISOString();

const pr = (number: number, change: Partial<PullRequest>): PullRequest => ({
  number,
  title: `PR ${number}`,
  repo: 'acme/api',
  url: `https://github.com/acme/api/pull/${number}`,
  author: 'me',
  branch: '',
  ticket: null,
  ci: 'pass',
  review: 'open',
  mergedAt: null,
  meta: 'meta',
  ...change,
});

function overview(change: Partial<Overview> = {}): Overview {
  return {
    kpis: {
      jiraOpen: 7,
      jiraSubtasks: 7,
      jiraDueToday: 2,
      meetingsToday: 4,
      nextMeeting: 'Sprint Review 10:30',
      runningPhases: 3,
      waitingConfirm: 1,
      personalTasks: 7,
      groups: 3,
      nearestDue: '1 việc hạn 21/11',
      doneToday: 7,
      doneByAgent: 3,
      doneByYou: 4,
    },
    phases: [],
    timeline: [],
    jira: { columns: [], sprint: null },
    prs: [],
    attention: [],
    todos: [],
    assistant: { messages: [], chips: [] },
    unread: 4,
    ...change,
  };
}

function actions(): OverviewActions {
  return {
    setSearch: vi.fn(),
    submitSearch: vi.fn(),
    setTodoDraft: vi.fn(),
    addTodo: vi.fn(),
    setAssistantDraft: vi.fn(),
    sendToAssistant: vi.fn(),
    ask: vi.fn(),
    run: vi.fn(),
    markNotificationsRead: vi.fn(),
    focusAssistant: vi.fn(),
    confirmDispatch: vi.fn(),
    editDispatch: vi.fn(),
    assign: vi.fn(),
    dismissAttention: vi.fn(),
  };
}

const UI = { search: '', todoDraft: '', assistantDraft: '' };
const view = (data: Overview, act = actions(), now = NOW) => buildOverviewView(data, UI, now, act);

describe('switched-off modules', () => {
  it('shows every section while every module is on', () => {
    const v = view(overview());
    expect(v.show).toEqual({ agents: true, jira: true, git: true, tasks: true });
    expect(
      ['agents-strip-title', 'timeline-title', 'jira-title', 'pr-title', 'todo-title'].every(v.shows),
    ).toBe(true);
  });

  it('hides the sections of a switched-off module, and their entries in "Đi tới mục"', () => {
    const v = buildOverviewView(overview(), UI, NOW, actions(), null, {
      ...DEFAULT_SETTINGS.modules,
      agents: false,
      jira: false,
    });
    expect(v.show).toEqual({ agents: false, jira: false, git: true, tasks: true });
    expect(v.shows('agents-strip-title')).toBe(false);
    expect(v.shows('timeline-title')).toBe(false);
    expect(v.shows('jira-title')).toBe(false);
    expect(v.shows('pr-title')).toBe(true);
    expect(v.shows('attention-title')).toBe(true);
    expect(v.shows('assistant-title')).toBe(true);
  });
});

describe('Chibi theme', () => {
  it('shows a small character on each running phase, only in the Chibi theme', () => {
    const phase = (name: string, status: Overview['phases'][number]['status']) => ({
      name,
      model: 'Sonnet 5.5',
      task: 'PROJ-142',
      title: 'Refactor lobby socket handlers',
      status,
      progress: 50,
      step: 'Phase 2/3',
      handoff: status === 'waiting',
      time: '18m',
      cost: '$3.84',
      ctx: '38%',
    });
    const data = overview({
      phases: [
        phase('PROJ-142 · Develop', 'running'),
        phase('PROJ-147 · Design', 'waiting'),
        phase('PROJ-149 · QA', 'failed'),
      ],
    });
    const plain = buildOverviewView(data, UI, NOW, actions());
    expect(plain.agents.every((a) => a.look === null)).toBe(true);
    const chibi = buildOverviewView(data, UI, NOW, actions(), null, DEFAULT_SETTINGS.modules, true);
    expect(chibi.agents.map((a) => a.look)).toEqual([
      { role: 'dev', mood: 'working' },
      { role: 'design', mood: 'waiting' },
      { role: 'qa', mood: 'error' },
    ]);
  });
});

describe('header', () => {
  it('writes the date line of the design', () => {
    expect(formatDateLine(NOW)).toBe('Thứ Sáu, 20/11/2026 · Bây giờ 10:15');
    expect(formatDateLine(new Date(2026, 0, 4, 7, 5))).toBe('Chủ Nhật, 04/01/2026 · Bây giờ 07:05');
  });

  it('labels the bell with the unread count', () => {
    expect(view(overview())).toMatchObject({
      bellLabel: 'Thông báo, 4 chưa đọc',
      unread: 4,
      nowLabel: '10:15',
    });
  });
});

describe('"Đồng bộ ngay" on the Jira board', () => {
  const sync = vi.fn();
  const jira = (lastSyncAt: string | null, problem: string | null = null) =>
    buildOverviewView(overview(), UI, NOW, actions(), { lastSyncAt, problem, syncing: false, sync }).jiraSync;

  it('is left out when the page does not pass the Jira sync (demo mode)', () => {
    expect(view(overview()).jiraSync).toBeNull();
  });

  it('says when Jira last synced, and why the last read failed', () => {
    expect(jira(new Date(NOW.getTime() - 3 * 60_000).toISOString())).toMatchObject({
      synced: 'Đồng bộ 3 phút trước',
      problem: null,
    });
    expect(jira(null, 'Chưa đăng nhập Atlassian')).toMatchObject({
      synced: 'Chưa đồng bộ',
      problem: 'Chưa đăng nhập Atlassian',
    });
    jira(null)?.state.sync();
    expect(sync).toHaveBeenCalled();
  });
});

describe('KPI cards', () => {
  it('reproduces the five cards of the design', () => {
    expect(view(overview()).kpis.map((kpi) => [kpi.label, kpi.value, kpi.sub])).toEqual([
      ['Ticket Jira đang mở', '7', '+ 7 sub-task · 2 đến hạn hôm nay'],
      ['Cuộc họp hôm nay', '4', 'Tiếp theo: Sprint Review 10:30'],
      ['Phase đang chạy', '3', '1 bàn giao chờ bạn xác nhận'],
      ['Việc cá nhân', '7', '3 group · 1 việc hạn 21/11'],
      ['Hoàn thành hôm nay', '7', '3 bởi agent · 4 bởi bạn'],
    ]);
  });

  it('calms the tone when nothing is due, waiting or upcoming', () => {
    const data = overview();
    data.kpis = { ...data.kpis, jiraDueToday: 0, waitingConfirm: 0, nextMeeting: null, nearestDue: null };
    const kpis = view(data).kpis;
    expect(kpis[0]?.subStyle).toContain('#A0A8B6');
    expect(kpis[1]?.sub).toBe('Không còn cuộc họp nào hôm nay');
    expect(kpis[2]?.subStyle).toContain('#A0A8B6');
    expect(kpis[3]?.sub).toBe('3 group');
  });
});

describe('timeline', () => {
  const join: OverviewAction = { label: 'Tham gia Teams', link: 'https://teams.example/join' };
  const data = overview({
    timeline: [
      { at: at(16, 0), until: at(17, 0), title: 'Tech sync', meta: '', kind: 'meet', action: null },
      { at: at(10, 30), until: at(11, 30), title: 'Sprint Review', meta: '', kind: 'meet', action: join },
      { at: at(8, 11), until: null, title: 'Team Lead rã task', meta: '', kind: 'agent', action: null },
      { at: at(9, 0), until: at(9, 15), title: 'Daily standup', meta: '', kind: 'meet', action: null },
    ],
  });

  it('orders items by time and puts the now marker between past and upcoming', () => {
    const rows = view(data).timeline;
    expect(rows.map((row) => (row.isNow ? 'NOW' : row.title))).toEqual([
      'Team Lead rã task',
      'Daily standup',
      'NOW',
      'Sprint Review',
      'Tech sync',
    ]);
    expect(rows.map((row) => (row.isItem ? row.time : ''))).toEqual([
      '08:11',
      '09:00–09:15',
      '',
      '10:30–11:30',
      '16:00–17:00',
    ]);
  });

  it('dims the past and highlights a meeting that starts within 30 minutes', () => {
    const rows = view(data).timeline.filter((row) => row.isItem);
    expect(rows[0]?.rowStyle).toContain('opacity:0.55');
    const sprint = rows.find((row) => row.title === 'Sprint Review');
    expect(sprint?.nodeStyle).toContain('box-shadow');
    expect(sprint?.actionStyle).toContain('background:#B3A6FF');
    expect(rows.find((row) => row.title === 'Tech sync')?.nodeStyle).not.toContain('box-shadow');
  });

  it('runs the action of an item', () => {
    const act = actions();
    view(data, act)
      .timeline.filter((row) => row.isItem)
      .find((row) => row.title === 'Sprint Review')
      ?.run();
    expect(act.run).toHaveBeenCalledWith(join);
  });

  it('puts the marker last when the day is over', () => {
    const rows = view(data, actions(), new Date(2026, 10, 20, 23, 0)).timeline;
    expect(rows.at(-1)?.isNow).toBe(true);
  });
});

describe('Jira board', () => {
  const data = overview({
    jira: {
      sprint: 'Sprint 23',
      columns: [
        {
          name: 'IN PROGRESS',
          tickets: [
            {
              key: 'PROJ-140',
              title: 'Lobby realtime v2',
              type: 'Story',
              priority: 'Cao',
              status: 'waiting',
              text: 'Team Lead ✓ · 1 chờ bạn · 1 lỗi',
              subtasks: [
                { key: 'PROJ-142', title: 'Refactor', status: 'running', text: 'Develop · đang chạy' },
                { key: 'PROJ-141', title: 'Xong rồi', status: 'done', text: 'QA pass' },
              ],
            },
            {
              key: 'PROJ-150',
              title: 'Rate limit',
              type: 'Task',
              priority: 'Thấp',
              status: 'idle',
              text: 'Chưa chạy agent',
              subtasks: [],
            },
          ],
        },
      ],
    },
  });

  it('counts tickets and sub-tasks per column and progress per ticket', () => {
    const column = view(data).jiraCols[0];
    expect(column).toMatchObject({ name: 'IN PROGRESS', count: '2 · 2 sub' });
    expect(column?.cards[0]).toMatchObject({ hasSubs: true, subInfo: '1/2 xong', prio: 'Cao' });
    expect(column?.cards[1]).toMatchObject({ hasSubs: false, subInfo: '' });
    expect(view(data).sprint).toBe('Sprint 23');
  });

  it('counts a sub-task card without a parent on the board as a sub-task, not as a ticket', () => {
    const [first] = data.jira.columns;
    const orphan = {
      key: 'PROJ-8',
      title: 'Sub của việc ngoài bảng',
      type: 'Sub-task',
      priority: 'TB' as const,
      status: 'you' as const,
      text: 'Bạn làm',
      subtasks: [],
    };
    const withOrphan = overview({
      jira: { sprint: null, columns: first ? [{ ...first, tickets: [...first.tickets, orphan] }] : [] },
    });
    expect(view(withOrphan).jiraCols[0]?.count).toBe('2 · 3 sub');
  });

  it('colours a card by the state of its work', () => {
    const [waiting, idle] = view(data).jiraCols[0]?.cards ?? [];
    expect(waiting?.cardStyle).toContain('border-top:3px solid #F2B33D');
    expect(idle?.cardStyle).toContain('border-top:3px solid #6B7280');
    expect(idle?.prioStyle).toContain('#A0A8B6');
  });

  it('offers "Giao cho agent" only on tickets no agent works on, and opens the dialog for that ticket', () => {
    const act = actions();
    const [waiting, idle] = view(data, act).jiraCols[0]?.cards ?? [];
    expect(waiting?.assign).toBe('');
    expect(idle?.assign).toBe('Giao cho agent');
    idle?.openAssign();
    expect(act.assign).toHaveBeenCalledWith({ source: 'jira', ref: 'PROJ-150' });

    const review = overview({
      jira: {
        sprint: null,
        columns: [
          {
            name: 'IN REVIEW',
            tickets: [
              {
                key: 'PROJ-145',
                title: 'Review PR thông báo',
                type: 'Task',
                priority: 'Cao',
                status: 'you',
                text: 'Bạn review PR #218',
                subtasks: [],
              },
            ],
          },
        ],
      },
    });
    expect(view(review).jiraCols[0]?.cards[0]?.assign).toBe('Giao review cho agent');
  });

  it('offers "Giao lại cho agent" on a ticket whose agent stopped with an error', () => {
    const act = actions();
    const failed = overview({
      jira: {
        sprint: null,
        columns: [
          {
            name: 'TO DO',
            tickets: [
              {
                key: 'KAN-4',
                title: 'Set up for new machine',
                type: 'Task',
                priority: 'TB',
                status: 'failed',
                text: 'Claude Code · lỗi',
                subtasks: [],
              },
            ],
          },
        ],
      },
    });
    const card = view(failed, act).jiraCols[0]?.cards[0];
    expect(card?.assign).toBe('Giao lại cho agent');
    card?.openAssign();
    expect(act.assign).toHaveBeenCalledWith({ source: 'jira', ref: 'KAN-4' });
  });
});

describe('PR & CI', () => {
  it('labels CI and review state and highlights the PR waiting for the user', () => {
    const rows = view(
      overview({
        prs: [
          pr(218, { review: 'mine' }),
          pr(221, { ci: 'run', review: 'draft' }),
          pr(219, { ci: 'fail' }),
          pr(212, { review: 'merged' }),
          pr(223, { ci: 'none' }),
        ],
      }),
    ).prs;
    expect(rows.map((row) => [row.no, row.ci, row.rev])).toEqual([
      ['#218', 'CI pass', 'Chờ bạn review'],
      ['#221', 'CI đang chạy', 'Nháp'],
      ['#219', 'CI lỗi', 'Chưa review'],
      ['#212', 'CI pass', 'Đã merge'],
      ['#223', 'Chưa chạy CI', 'Chưa review'],
    ]);
    expect(rows[0]?.rowStyle).toContain('rgba(242,179,61,0.05)');
    expect(rows[1]?.ciDot).toContain('dcpulse');
  });

  it('offers a review or a CI fix by an agent on the PRs that need one', () => {
    const act = actions();
    const rows = view(
      overview({
        prs: [
          pr(218, { review: 'mine' }),
          pr(221, { ci: 'run', review: 'draft' }),
          pr(219, { ci: 'fail' }),
          pr(212, { review: 'merged' }),
        ],
      }),
      act,
    ).prs;
    expect(rows.map((row) => row.assign)).toEqual(['Review bằng agent', '', 'Sửa CI bằng agent', '']);
    rows[0]?.openAssign();
    expect(act.assign).toHaveBeenCalledWith({ source: 'pr', ref: expect.stringMatching(/#218$/) });
  });
});

describe('attention, to-dos and assistant', () => {
  it('tags each attention item by kind and runs its action', () => {
    const act = actions();
    const open: OverviewAction = { label: 'Mở session', link: '/agents' };
    const items = view(
      overview({
        attention: [
          { id: 'a', kind: 'approve', when: '3 phút trước', title: 'PROJ-147', action: open },
          { id: 'b', kind: 'error', when: '', title: '', action: open },
          { id: 'c', kind: 'meet', when: '', title: '', action: open },
          { id: 'd', kind: 'jira', when: '', title: '', action: open },
        ],
      }),
      act,
    );
    expect(items.attention.map((item) => item.tag)).toEqual([
      'Chờ bạn xác nhận',
      'Phase lỗi',
      'Họp sắp bắt đầu',
      'Jira đến hạn',
    ]);
    expect(items.attentionCount).toBe(4);
    items.attention[0]?.run();
    expect(act.run).toHaveBeenCalledWith(open);
  });

  it('removes an attention item with its X', () => {
    const act = actions();
    const open: OverviewAction = { label: 'Xem session', link: '/agents' };
    const items = view(
      overview({
        attention: [{ id: 'error:run-1:0:t', kind: 'error', when: '', title: 'KAN-4', action: open }],
      }),
      act,
    );
    items.attention[0]?.dismiss();
    expect(act.dismissAttention).toHaveBeenCalledWith('error:run-1:0:t');
  });

  it('strikes through finished to-dos and reddens the ones due soon', () => {
    const todos = view(
      overview({
        todos: [
          { text: 'Gửi báo cáo', tag: 'Hạn 21/11', done: false, hot: true },
          { text: 'Chốt ngày freeze', tag: 'đã xong', done: true, hot: false },
        ],
      }),
    ).todos;
    expect(todos[0]).toMatchObject({ mark: '' });
    expect(todos[0]?.tagStyle).toContain('#FF8F8F');
    expect(todos[1]?.mark).toBe('✓');
    expect(todos[1]?.textStyle).toContain('line-through');
  });

  it('offers the decision buttons only while a dispatch is still a proposal', () => {
    const dispatch = {
      ticket: 'PROJ-150',
      repo: 'api',
      branch: 'feature/x',
      startAt: '11:30',
      note: '',
      steps: ['a'],
    };
    const act = actions();
    const messages = view(
      overview({
        assistant: {
          chips: ['Tóm tắt buổi 1:1 lần trước'],
          messages: [
            { id: 'u', role: 'user', text: 'Giao PROJ-150', dispatch: null, pending: false },
            {
              id: 'a',
              role: 'assistant',
              text: '',
              dispatch: { ...dispatch, state: 'proposed' },
              pending: false,
            },
            {
              id: 'b',
              role: 'assistant',
              text: '',
              dispatch: { ...dispatch, state: 'confirmed' },
              pending: false,
            },
            { id: 'c', role: 'assistant', text: '', dispatch: null, pending: true },
          ],
        },
      }),
      act,
    ).messages;
    expect(messages.map((message) => [message.isUser, message.canDecide])).toEqual([
      [true, false],
      [false, true],
      [false, false],
      [false, false],
    ]);
    expect(messages[3]?.text).toBe('Đang trả lời…');
    messages[1]?.confirm();
    messages[1]?.edit();
    expect(act.confirmDispatch).toHaveBeenCalledWith('a');
    expect(act.editDispatch).toHaveBeenCalledWith('a');
  });
});

import {
  DEFAULT_SETTINGS,
  type ModuleId,
  type AssignSource,
  type AssistantMessage,
  type AttentionKind,
  type Overview,
  type OverviewAction,
  type PrCiState,
  type PrReviewState,
  type TimelineKind,
  type WorkStatus,
} from '@dev-cockpit/shared';
import { STATUS as S, dotStyle as dot, hexA, pillStyle as pill, tileStyle as avatar } from '../../lib/design';
import { ICONS as I } from '../../lib/icons';
import { chibiRoleOfName } from '../../components/chibi/agent-look';
import type { ChibiMood } from '../../components/chibi/chibi-parts';
import { formatRelative } from '../../lib/relative-time';
import type { JiraSync } from '../../lib/use-jira-sync';

/** Everything the Overview screen shows, ported from renderVals() of design/prototype/Main.dc.html. */

export interface OverviewUiState {
  search: string;
  todoDraft: string;
  assistantDraft: string;
}

export interface OverviewActions {
  setSearch(text: string): void;
  submitSearch(): void;
  setTodoDraft(text: string): void;
  addTodo(): void;
  setAssistantDraft(text: string): void;
  sendToAssistant(): void;
  ask(text: string): void;
  run(action: OverviewAction): void;
  markNotificationsRead(): void;
  focusAssistant(): void;
  confirmDispatch(messageId: string): void;
  editDispatch(messageId: string): void;
  /** Opens "Giao cho agent" for a ticket or a PR. */
  assign(target: { source: AssignSource; ref: string }): void;
  /** The X of a "Cần bạn xử lý" item. */
  dismissAttention(id: string): void;
}

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const two = (value: number): string => String(value).padStart(2, '0');
const clock = (date: Date): string => `${two(date.getHours())}:${two(date.getMinutes())}`;

/** "Thứ Sáu, 20/11/2026 · Bây giờ 10:15" */
export function formatDateLine(now: Date): string {
  const date = `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()}`;
  return `${WEEKDAYS[now.getDay()]}, ${date} · Bây giờ ${clock(now)}`;
}

const HOT_WINDOW_MS = 30 * 60_000;
const MUTED = '#A0A8B6';
const WARN = '#F2B33D';

function buildKpis(data: Overview) {
  const k = data.kpis;
  const cards = [
    {
      label: 'Ticket Jira đang mở',
      value: String(k.jiraOpen),
      sub: `+ ${k.jiraSubtasks} sub-task · ${k.jiraDueToday} đến hạn hôm nay`,
      tone: k.jiraDueToday > 0 ? WARN : MUTED,
      color: '#7FB2FF',
      icon: I.jira,
    },
    {
      label: 'Cuộc họp hôm nay',
      value: String(k.meetingsToday),
      sub: k.nextMeeting ? `Tiếp theo: ${k.nextMeeting}` : 'Không còn cuộc họp nào hôm nay',
      tone: k.nextMeeting ? '#B3A6FF' : MUTED,
      color: '#B3A6FF',
      icon: I.cal,
    },
    {
      label: 'Phase đang chạy',
      value: String(k.runningPhases),
      sub: `${k.waitingConfirm} bàn giao chờ bạn xác nhận`,
      tone: k.waitingConfirm > 0 ? WARN : MUTED,
      color: '#7FB2FF',
      icon: I.cpu,
    },
    {
      label: 'Việc cá nhân',
      value: String(k.personalTasks),
      sub: k.nearestDue ? `${k.groups} group · ${k.nearestDue}` : `${k.groups} group`,
      tone: MUTED,
      color: '#C9CED8',
      icon: I.list,
    },
    {
      label: 'Hoàn thành hôm nay',
      value: String(k.doneToday),
      sub: `${k.doneByAgent} bởi agent · ${k.doneByYou} bởi bạn`,
      tone: '#5FD49C',
      color: '#5FD49C',
      icon: I.check,
    },
  ];
  return cards.map((card) => ({
    ...card,
    avatarStyle: avatar(card.color, 40, '12px'),
    subStyle: `font-size:12px;font-weight:500;margin-top:4px;color:${card.tone}`,
  }));
}

/** Mood of a character for the status of a running phase card. */
const PHASE_MOOD: Record<WorkStatus, ChibiMood> = {
  running: 'working',
  waiting: 'waiting',
  failed: 'error',
  done: 'done',
  idle: 'idle',
  you: 'idle',
};

function buildPhases(data: Overview, chibi: boolean) {
  return data.phases.map((phase) => ({
    ...phase,
    /** Chibi theme: a small character instead of the icon. */
    look: chibi ? { role: chibiRoleOfName(phase.name), mood: PHASE_MOOD[phase.status] } : null,
    icon: I.layers,
    statusLabel: S[phase.status].label,
    pillStyle: pill(phase.status),
    dotStyle: dot(phase.status, 6),
    avatarStyle: avatar(S[phase.status].c, 34, '10px'),
    barStyle: `display:block;height:100%;border-radius:999px;width:${phase.progress}%;background:${S[phase.status].bar}`,
    cardStyle: `display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;text-decoration:none;color:#E7E9EE;background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid #2A2F3A;border-top:3px solid ${S[phase.status].bar};box-shadow:0 12px 30px -18px ${hexA(S[phase.status].bar, 0.45)}`,
  }));
}

const KIND_COLORS: Record<TimelineKind, string> = {
  meet: '#B3A6FF',
  focus: '#7FB2FF',
  agent: '#5FD49C',
  deadline: '#F2B33D',
};
const KIND_ICONS: Record<TimelineKind, string> = {
  meet: I.video,
  focus: I.focus,
  agent: I.check,
  deadline: I.flag,
};

const NOW_ROW = { isNow: true as const, isItem: false as const };

function buildTimeline(data: Overview, now: Date, actions: OverviewActions) {
  const nowMs = now.getTime();
  const items = [...data.timeline]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((item) => {
      const start = new Date(item.at);
      const end = item.until ? new Date(item.until) : null;
      const past = (end ?? start).getTime() < nowMs;
      const startsIn = start.getTime() - nowMs;
      const hot = item.kind === 'meet' && !past && startsIn >= 0 && startsIn <= HOT_WINDOW_MS;
      const color = KIND_COLORS[item.kind];
      const action = item.action;
      return {
        isNow: false as const,
        isItem: true as const,
        past,
        time: end ? `${clock(start)}–${clock(end)}` : clock(start),
        title: item.title,
        meta: item.meta,
        hasAction: action !== null,
        action: action?.label ?? '',
        run: () => {
          if (action) actions.run(action);
        },
        icon: KIND_ICONS[item.kind],
        avatarStyle: avatar(color, 30, '9px'),
        rowStyle: `position:relative;display:flex;align-items:center${past ? ';opacity:0.55' : ''}`,
        nodeStyle: `width:12px;height:12px;border-radius:50%;box-sizing:border-box;background:#14161D;border:2px solid ${color}${hot ? `;box-shadow:0 0 0 4px ${hexA(color, 0.2)}` : ''}`,
        cardStyle: `flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:12px;background:${hot ? `linear-gradient(180deg,${hexA(color, 0.12)} 0%,${hexA(color, 0.05)} 100%)` : '#1B1F28'};border:1px solid ${hot ? hexA(color, 0.45) : '#2A2F3A'}`,
        actionStyle: hot
          ? `height:36px;padding:0 12px;border-radius:8px;background:${color};border:0;color:#0B0D11;font:inherit;font-size:13px;font-weight:600;cursor:pointer;flex-shrink:0`
          : 'height:36px;padding:0 12px;border-radius:8px;background:#262B36;border:1px solid #343A47;color:#E7E9EE;font:inherit;font-size:13px;font-weight:500;cursor:pointer;flex-shrink:0',
      };
    });

  // The "BÂY GIỜ" marker sits between what is over and what is still to come.
  const firstUpcoming = items.findIndex((item) => !item.past);
  const at = firstUpcoming < 0 ? items.length : firstUpcoming;
  return [...items.slice(0, at), NOW_ROW, ...items.slice(at)];
}

const PRIORITY_COLORS = { Cao: '#FF8F8F', TB: '#F2B33D', Thấp: '#A0A8B6' } as const;
const STATUS_ICONS: Record<WorkStatus, string> = {
  idle: I.dash,
  you: I.user,
  done: I.check,
  running: I.layers,
  waiting: I.layers,
  failed: I.layers,
};

/** The label of "Giao cho agent" on a Jira card; empty when an agent already works on the ticket. */
export function assignLabelOf(status: WorkStatus, title: string): string {
  if (status === 'idle') return 'Giao cho agent';
  if (status === 'failed') return 'Giao lại cho agent';
  if (status === 'you' && /^Review PR/i.test(title)) return 'Giao review cho agent';
  return '';
}

function buildJira(data: Overview, actions: OverviewActions) {
  return data.jira.columns.map((column) => {
    // A sub-task whose parent is not on the board is a card of its own, but still counts as a sub-task.
    const orphans = column.tickets.filter((ticket) => ticket.type === 'Sub-task').length;
    const subCount = orphans + column.tickets.reduce((sum, ticket) => sum + ticket.subtasks.length, 0);
    const ticketCount = column.tickets.length - orphans;
    return {
      name: column.name,
      count: subCount ? `${ticketCount} · ${subCount} sub` : String(ticketCount),
      cards: column.tickets.map((ticket) => {
        const s = ticket.status;
        const done = ticket.subtasks.filter((sub) => sub.status === 'done').length;
        return {
          key: ticket.key,
          title: ticket.title,
          prio: ticket.priority,
          agent: ticket.text,
          icon: STATUS_ICONS[s],
          type: ticket.type,
          assign: assignLabelOf(s, ticket.title),
          openAssign: () => actions.assign({ source: 'jira', ref: ticket.key }),
          hasSubs: ticket.subtasks.length > 0,
          subInfo: ticket.subtasks.length ? `${done}/${ticket.subtasks.length} xong` : '',
          subs: ticket.subtasks.map((sub) => ({
            key: sub.key,
            title: sub.title,
            agent: sub.text,
            dotStyle: dot(sub.status, 6),
            agentStyle: `font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${S[sub.status].c}`,
          })),
          typeStyle:
            'font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;color:#9CC2FF;background:rgba(127,178,255,0.12)',
          prioStyle: `font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;color:${PRIORITY_COLORS[ticket.priority]};background:${hexA(PRIORITY_COLORS[ticket.priority], 0.14)}`,
          avatarStyle: `width:20px;height:20px;border-radius:50%;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${S[s].c};background:${hexA(S[s].bar, 0.14)};border:1.5px solid ${hexA(S[s].bar, 0.5)}`,
          agentTextStyle: `flex:1;min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${S[s].c}`,
          dotStyle: dot(s, 6),
          cardStyle: `background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid #2A2F3A;border-top:3px solid ${S[s].bar};border-radius:12px;padding:11px 12px;display:flex;flex-direction:column;gap:9px;box-shadow:0 10px 24px -18px rgba(0,0,0,0.95)`,
        };
      }),
    };
  });
}

const CI: Record<PrCiState, [string, string]> = {
  pass: ['CI pass', '#5FD49C'],
  run: ['CI đang chạy', '#7FB2FF'],
  fail: ['CI lỗi', '#FF8F8F'],
  none: ['Chưa chạy CI', '#6B7385'],
};
const REVIEW: Record<PrReviewState, [string, string]> = {
  mine: ['Chờ bạn review', '#F2B33D'],
  draft: ['Nháp', '#A0A8B6'],
  open: ['Chưa review', '#C9CED8'],
  merged: ['Đã merge', '#5FD49C'],
};

function buildPrs(data: Overview, actions: OverviewActions) {
  return data.prs.map((pr) => {
    const [ciLabel, ciColor] = CI[pr.ci];
    const [reviewLabel, reviewColor] = REVIEW[pr.review];
    const assign =
      pr.ci === 'fail'
        ? 'Sửa CI bằng agent'
        : pr.review === 'mine' || pr.review === 'open'
          ? 'Review bằng agent'
          : '';
    return {
      assign,
      openAssign: () => actions.assign({ source: 'pr', ref: `${pr.repo}#${pr.number}` }),
      no: `#${pr.number}`,
      title: pr.title,
      meta: pr.meta,
      ci: ciLabel,
      rev: reviewLabel,
      ciDot: `display:inline-block;width:7px;height:7px;border-radius:50%;background:${ciColor}${pr.ci === 'run' ? ';animation:dcpulse 1.6s ease-out infinite' : ''}`,
      ciStyle: `display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:600;white-space:nowrap;color:${ciColor}`,
      revStyle: `font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap;text-align:center;color:${reviewColor};background:${hexA(reviewColor, 0.14)}`,
      rowStyle: `display:grid;grid-template-columns:52px minmax(0,1fr) 110px 120px 150px;gap:12px;align-items:center;padding:11px 18px;border-bottom:1px solid #1E222B${pr.review === 'mine' ? ';background:rgba(242,179,61,0.05)' : ''}`,
    };
  });
}

const ATTENTION: Record<AttentionKind, { tag: string; color: string }> = {
  approve: { tag: 'Chờ bạn xác nhận', color: '#F2B33D' },
  error: { tag: 'Phase lỗi', color: '#FF8F8F' },
  meet: { tag: 'Họp sắp bắt đầu', color: '#B3A6FF' },
  jira: { tag: 'Jira đến hạn', color: '#7FB2FF' },
};

function buildAttention(data: Overview, actions: OverviewActions) {
  return data.attention.map((item) => {
    const { tag, color } = ATTENTION[item.kind];
    return {
      tag,
      when: item.when,
      title: item.title,
      action: item.action.label,
      run: () => actions.run(item.action),
      // The X at the start of the item is the button that removes it.
      dismiss: () => actions.dismissAttention(item.id),
      icon: I.xcircle,
      avatarStyle: `${avatar(color, 32, '10px')};padding:0;font:inherit;cursor:pointer`,
      tagStyle: `font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:${color}`,
      cardStyle: `display:flex;gap:12px;align-items:flex-start;padding:12px;border-radius:12px;background:linear-gradient(180deg,${hexA(color, 0.07)} 0%,rgba(0,0,0,0) 100%),#1B1F28;border:1px solid #2A2F3A;border-left:3px solid ${color}`,
    };
  });
}

function buildTodos(data: Overview) {
  return data.todos.map((todo) => ({
    text: todo.text,
    tag: todo.tag,
    mark: todo.done ? '✓' : '',
    boxStyle:
      'width:18px;height:18px;margin-top:1px;border-radius:6px;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;' +
      (todo.done
        ? 'background:#4CC38A;color:#0B0D11;border:1px solid #4CC38A;box-shadow:0 0 0 3px rgba(76,195,138,0.18)'
        : 'border:1.5px solid #5A6170;color:transparent'),
    textStyle: `font-size:14px;line-height:1.4;${todo.done ? 'color:#8A93A2;text-decoration:line-through' : 'color:#E7E9EE'}`,
    tagStyle: `font-size:12px;margin-top:3px;color:${todo.hot ? '#FF8F8F' : '#8A93A2'}`,
  }));
}

function buildMessages(messages: AssistantMessage[], actions: OverviewActions) {
  return messages.map((message) => ({
    id: message.id,
    isUser: message.role === 'user',
    text: message.pending ? 'Đang trả lời…' : message.text,
    dispatch: message.dispatch,
    canDecide: message.dispatch?.state === 'proposed',
    confirm: () => actions.confirmDispatch(message.id),
    edit: () => actions.editDispatch(message.id),
  }));
}

/** "Đồng bộ ngay" next to the Jira board: last sync and the reason of a failed read. */
function buildJiraSync(jira: JiraSync | null, now: Date) {
  if (!jira) return null;
  return {
    state: jira,
    synced: jira.lastSyncAt ? `Đồng bộ ${formatRelative(jira.lastSyncAt, now)}` : 'Chưa đồng bộ',
    problem: jira.problem,
  };
}

/** The module behind each section of Overview that disappears with it (spec/SPEC-modules.md). */
export const OVERVIEW_SECTION_MODULE: Record<string, ModuleId> = {
  'agents-strip-title': 'agents',
  'timeline-title': 'agents',
  'jira-title': 'jira',
  'pr-title': 'git',
  'todo-title': 'tasks',
};

export function buildOverviewView(
  data: Overview,
  ui: OverviewUiState,
  now: Date,
  actions: OverviewActions,
  jiraSync: JiraSync | null = null,
  modules: Record<ModuleId, boolean> = DEFAULT_SETTINGS.modules,
  /** True in the Chibi theme. */
  chibi = false,
) {
  return {
    /** Which sections show: those of switched-off modules are hidden. */
    show: { agents: modules.agents, jira: modules.jira, git: modules.git, tasks: modules.tasks },
    /** Whether a section, by the id of its title, is shown. */
    shows: (sectionId: string): boolean => {
      const module = OVERVIEW_SECTION_MODULE[sectionId];
      return module === undefined || modules[module];
    },
    jiraSync: buildJiraSync(jiraSync, now),
    dateLine: formatDateLine(now),
    nowLabel: clock(now),
    unread: data.unread,
    bellLabel: `Thông báo, ${data.unread} chưa đọc`,
    markRead: actions.markNotificationsRead,
    focusAssistant: actions.focusAssistant,
    search: ui.search,
    setSearch: actions.setSearch,
    submitSearch: actions.submitSearch,
    kpis: buildKpis(data),
    agents: buildPhases(data, chibi),
    timeline: buildTimeline(data, now, actions),
    jiraCols: buildJira(data, actions),
    sprint: data.jira.sprint,
    prs: buildPrs(data, actions),
    attention: buildAttention(data, actions),
    attentionCount: data.attention.length,
    todos: buildTodos(data),
    todoDraft: ui.todoDraft,
    setTodoDraft: actions.setTodoDraft,
    addTodo: actions.addTodo,
    messages: buildMessages(data.assistant.messages, actions),
    chips: data.assistant.chips,
    ask: actions.ask,
    assistantDraft: ui.assistantDraft,
    setAssistantDraft: actions.setAssistantDraft,
    sendToAssistant: actions.sendToAssistant,
  };
}

export type OverviewView = ReturnType<typeof buildOverviewView>;

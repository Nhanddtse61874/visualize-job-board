import {
  formatPhaseDuration,
  formatTokenCount,
  formatUsd,
  toIsoDate,
  type BoardPhase,
  type BoardPhaseState,
  type BoardScope,
  type BoardTicket,
  type JiraBoard,
  type JiraPriority,
  type JiraStatusCategory,
  type WorkStatus,
} from '@dev-cockpit/shared';
import type { ChangeEvent } from 'react';
import { TIRED_AFTER_MS, chibiRoleOfName } from '../../components/chibi/agent-look';
import type { ChibiMood } from '../../components/chibi/chibi-parts';
import { STATUS, hexA, tileStyle as avatar } from '../../lib/design';
import { ICONS as I } from '../../lib/icons';
import { formatRelative } from '../../lib/relative-time';
import { assignLabelOf } from '../overview/overview.view';

/** "Danh sách" (parent → sub-task with agent pipelines) or "Bảng" (one column per Jira status). */
export type JiraViewMode = 'list' | 'board';

/** Filters of the Jira screen; they live in the URL. Empty means "Tất cả". */
export interface JiraFilters {
  who: string;
  type: string;
  prio: string;
  agent: string;
  due: string;
  q: string;
}

export interface JiraUiState extends JiraFilters {
  /** Key of the ticket in the detail panel; empty when it is closed. */
  sel: string;
  /** Parent tickets whose sub-tasks are folded away in the list. */
  collapsed: Record<string, boolean>;
  /** In the URL as `view=board`; the list when absent. Not a filter: "Xóa lọc" keeps it. */
  view: JiraViewMode;
}

/** The description of the ticket in the panel, read when the panel opens. */
export interface DescriptionState {
  key: string;
  loading: boolean;
  text: string | null;
  error: string | null;
}

export interface JiraActions {
  setScope(scope: BoardScope): void;
  setFilter(name: keyof JiraFilters, value: string): void;
  clearFilters(): void;
  select(key: string | null): void;
  toggle(key: string): void;
  /** Opens "Giao cho agent" for a ticket. */
  assign(key: string): void;
  openSession(sessionId: string): void;
  setView(view: JiraViewMode): void;
  /** Folds exactly these parents; an empty list unfolds every parent. */
  setFolded(keys: string[]): void;
}

const LIST_HINT = 'Ticket cha → sub-task · bên phải là pipeline agent của lần chạy gần nhất';
const BOARD_HINT =
  'Cột theo trạng thái Jira · mỗi ticket và sub-task nằm ở cột của chính nó · cột Done giữ 14 ngày';

export const EMPTY_FILTERS: JiraFilters = { who: '', type: '', prio: '', agent: '', due: '', q: '' };

type PhaseState = BoardPhaseState;
const PHASE: Record<PhaseState, { label: string; c: string; bar: string }> = {
  done: STATUS.done,
  running: STATUS.running,
  waiting: STATUS.waiting,
  failed: STATUS.failed,
  pending: { label: 'Chưa tới', c: '#8A93A2', bar: '#4A5160' },
};
const PRIORITY: Record<JiraPriority, string> = { Cao: '#FF8F8F', TB: '#F2B33D', Thấp: '#A0A8B6' };
const CATEGORY: Record<JiraStatusCategory, string> = { todo: '#6B7280', doing: '#5B9BFF', done: '#4CC38A' };
const CATEGORY_ORDER: Record<JiraStatusCategory, number> = { todo: 0, doing: 1, done: 2 };
const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const CHEVRON_DOWN = 'M6 9l6 6 6-6';
const CHEVRON_RIGHT = 'M9 6l6 6-6 6';
const TYPE_STYLE =
  'font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;color:#9CC2FF;background:rgba(127,178,255,0.12);flex-shrink:0';

function dot(state: WorkStatus | PhaseState, size = 7): string {
  const palette = state in PHASE ? PHASE[state as PhaseState] : STATUS[state as WorkStatus];
  const animation = state === 'running' ? ';animation:dcpulse 1.6s ease-out infinite' : '';
  const fill =
    state === 'pending'
      ? 'background:transparent;box-sizing:border-box;border:1.5px dashed #6B7280'
      : `background:${palette.c}`;
  return `display:inline-block;width:${size}px;height:${size}px;border-radius:50%;flex-shrink:0;${fill}${animation}`;
}
const prioStyle = (priority: JiraPriority): string =>
  `font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;flex-shrink:0;color:${PRIORITY[priority]};background:${hexA(PRIORITY[priority], 0.14)}`;

/** `yyyy-mm-dd` plus `days` calendar days. */
function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  return toIsoDate(new Date(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + days));
}
const dm = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const localDate = (timestamp: string): string => toIsoDate(new Date(timestamp));

type DueBucket = 'overdue' | 'today' | 'week' | 'later' | 'none';

const FILTER_OPTIONS = {
  type: [
    ['', 'Tất cả'],
    ['Story', 'Story'],
    ['Task', 'Task'],
    ['Bug', 'Bug'],
    ['Sub-task', 'Sub-task'],
  ],
  prio: [
    ['', 'Tất cả'],
    ['Cao', 'Cao'],
    ['TB', 'TB'],
    ['Thấp', 'Thấp'],
  ],
  agent: [
    ['', 'Tất cả'],
    ['idle', 'Chưa chạy'],
    ['running', 'Đang chạy'],
    ['waiting', 'Chờ bạn'],
    ['failed', 'Lỗi'],
    ['done', 'Xong'],
    ['you', 'Bạn làm'],
  ],
  due: [
    ['', 'Tất cả'],
    ['overdue', 'Quá hạn'],
    ['today', 'Hôm nay'],
    ['week', '7 ngày tới'],
    ['none', 'Chưa có hạn'],
  ],
} as const;
const options = (list: readonly (readonly [string, string])[]) =>
  list.map(([value, label]) => ({ value, label }));

/** Everything the Jira screen shows, ported from renderVals() of design/prototype/Jira.dc.html. */
/** Mood of a character for the state of a phase on the board. */
const BOARD_MOOD: Record<BoardPhaseState, ChibiMood> = {
  done: 'done',
  running: 'working',
  waiting: 'waiting',
  failed: 'error',
  pending: 'idle',
};

export function buildJiraView(
  data: JiraBoard,
  ui: JiraUiState,
  now: Date,
  actions: JiraActions,
  description: DescriptionState | null,
  /** True in the Chibi theme: each phase shows its character. */
  chibi = false,
) {
  const today = data.today;
  const lookOf = (phase: BoardPhase) =>
    chibi
      ? {
          role: chibiRoleOfName(phase.name),
          mood: BOARD_MOOD[phase.state],
          tired: phase.state === 'running' && (phase.durationMs ?? 0) > TIRED_AFTER_MS,
        }
      : null;
  const scopeProject = data.scope === 'project';
  const whoOf = (ticket: BoardTicket): string => (ticket.mine ? 'Bạn' : (ticket.assignee ?? 'Chưa giao'));
  // Done tickets older than the 14 days the screen covers (today-13 … today, as the chart) are neither shown nor counted;
  // they only count in the progress of their parent. The server reads every sub-task of my tickets, whatever its age.
  const oldestDone = addDays(today, -13);
  const tooOld = (ticket: BoardTicket): boolean =>
    ticket.statusCategory === 'done' &&
    ticket.resolvedAt !== null &&
    localDate(ticket.resolvedAt) < oldestDone;
  const recent = data.tickets.filter((ticket) => !tooOld(ticket));
  const inScope = recent.filter((ticket) => !scopeProject || !ui.who || whoOf(ticket) === ui.who);

  function dueBucket(ticket: BoardTicket): DueBucket {
    if (!ticket.due) return 'none';
    if (ticket.statusCategory !== 'done' && ticket.due < today) return 'overdue';
    if (ticket.due === today) return 'today';
    if (ticket.due > today && ticket.due <= addDays(today, 7)) return 'week';
    return 'later';
  }
  const query = ui.q.trim().toLowerCase();
  const visible = inScope.filter(
    (ticket) =>
      (!ui.type || ticket.type === ui.type) &&
      (!ui.prio || ticket.priority === ui.prio) &&
      (!ui.agent || ticket.work.status === ui.agent) &&
      (!ui.due || dueBucket(ticket) === ui.due) &&
      (!query || `${ticket.key} ${ticket.title}`.toLowerCase().includes(query)),
  );
  const visibleKeys = new Set(visible.map((ticket) => ticket.key));
  const open = visible.filter((ticket) => ticket.statusCategory !== 'done');
  const pick = (key: string) => () => actions.select(key);

  function dueText(ticket: BoardTicket): string {
    const bucket = dueBucket(ticket);
    if (bucket === 'none')
      return ticket.resolvedAt ? `Xong ${dm(localDate(ticket.resolvedAt))}` : 'Chưa có hạn';
    if (bucket === 'overdue') {
      const days = Math.round(
        (new Date(today).getTime() - new Date(ticket.due ?? today).getTime()) / 86_400_000,
      );
      return `Quá hạn ${days} ngày`;
    }
    if (bucket === 'today') return 'Hạn hôm nay';
    return `Hạn ${dm(ticket.due ?? today)}`;
  }
  const dueStyle = (ticket: BoardTicket): string => {
    const bucket = dueBucket(ticket);
    return `font-weight:500;color:${bucket === 'overdue' ? '#FF8F8F' : bucket === 'today' ? '#F2B33D' : '#A0A8B6'}`;
  };

  // ---- Header and filters ---------------------------------------------------------------------
  const segment = (on: boolean, disabled = false): string =>
    `height:32px;padding:0 14px;border-radius:8px;border:0;font:inherit;font-size:13px;font-weight:${on ? '600' : '500'};cursor:${disabled ? 'not-allowed' : 'pointer'};background:${on ? '#2A3142' : 'transparent'};color:${on ? '#E7E9EE' : disabled ? '#5A6170' : '#A0A8B6'}`;
  const projectsConfigured = data.projects.length > 0;
  const setter = (name: keyof JiraFilters) => (event: ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
    actions.setFilter(name, event.target.value);
  const whoLabels = [...new Set(data.tickets.map(whoOf))].sort((a, b) =>
    a === 'Bạn' ? -1 : b === 'Bạn' ? 1 : a.localeCompare(b, 'vi'),
  );

  // ---- KPIs -----------------------------------------------------------------------------------
  const openParents = open.filter((ticket) => ticket.type !== 'Sub-task');
  const overdue = open.filter((ticket) => dueBucket(ticket) === 'overdue');
  const dueToday = open.filter((ticket) => dueBucket(ticket) === 'today');
  let runningPhases = 0;
  let waiting = 0;
  let failed = 0;
  for (const ticket of open) {
    for (const phase of ticket.runs[0]?.phases ?? []) {
      if (phase.state === 'running') runningPhases++;
      if (phase.state === 'waiting') waiting++;
      if (phase.state === 'failed') failed++;
    }
  }
  const doneCount = visible.filter((ticket) => ticket.statusCategory === 'done').length;
  const keys = (list: BoardTicket[]): string => list.map((ticket) => ticket.key).join(', ') || 'Không có';
  const kpis = [
    {
      label: 'Ticket đang mở',
      value: String(openParents.length),
      sub: `+ ${open.length - openParents.length} sub-task`,
      tone: '#A0A8B6',
      color: '#7FB2FF',
      icon: I.jira,
    },
    {
      label: 'Quá hạn',
      value: String(overdue.length),
      sub: keys(overdue),
      tone: overdue.length ? '#FF8F8F' : '#A0A8B6',
      color: '#FF8F8F',
      icon: I.alert,
    },
    {
      label: 'Đến hạn hôm nay',
      value: String(dueToday.length),
      sub: keys(dueToday),
      tone: dueToday.length ? '#F2B33D' : '#A0A8B6',
      color: '#F2B33D',
      icon: I.flag,
    },
    {
      label: 'Phase agent đang chạy',
      value: String(runningPhases),
      sub: `${waiting} chờ bạn · ${failed} lỗi`,
      tone: waiting || failed ? '#F2B33D' : '#A0A8B6',
      color: '#7FB2FF',
      icon: I.cpu,
    },
    {
      label: 'Xong · 14 ngày',
      value: String(doneCount),
      sub: 'theo ngày resolved',
      tone: '#5FD49C',
      color: '#5FD49C',
      icon: I.check,
    },
  ].map((kpi) => ({
    ...kpi,
    avatarStyle: avatar(kpi.color, 40, '12px'),
    subStyle: `font-size:12px;font-weight:500;margin-top:4px;color:${kpi.tone}`,
  }));

  // ---- Charts: every row carries its label and count; colour only repeats it ------------------
  function rowsOf(groups: { label: string; n: number; color: string }[]) {
    const max = Math.max(1, ...groups.map((group) => group.n));
    return groups.map((group) => {
      const width = group.n ? Math.max(4, Math.round((group.n / max) * 100)) : 0;
      return {
        label: group.label,
        n: String(group.n),
        tip: `${group.label}: ${group.n} ticket`,
        barStyle: `display:block;height:100%;border-radius:999px;width:${width}%;background:${group.color}`,
      };
    });
  }
  const statuses = [
    ...new Map(recent.map((ticket) => [ticket.status, ticket.statusCategory])).entries(),
  ].sort((a, b) => CATEGORY_ORDER[a[1]] - CATEGORY_ORDER[b[1]]);
  const agentGroups: [string, WorkStatus][] = [
    ['Chưa chạy', 'idle'],
    ['Đang chạy', 'running'],
    ['Chờ bạn', 'waiting'],
    ['Lỗi', 'failed'],
    ['Xong', 'done'],
    ['Bạn làm', 'you'],
  ];
  const bars = [
    {
      title: 'Theo trạng thái Jira',
      rows: rowsOf(
        statuses.map(([status, category]) => ({
          label: status,
          n: visible.filter((ticket) => ticket.status === status).length,
          color: CATEGORY[category],
        })),
      ),
    },
    {
      title: 'Theo ưu tiên (đang mở)',
      rows: rowsOf(
        (['Cao', 'TB', 'Thấp'] as const).map((priority) => ({
          label: priority,
          n: open.filter((ticket) => ticket.priority === priority).length,
          color: PRIORITY[priority],
        })),
      ),
    },
    {
      title: 'Agent trên ticket đang mở',
      rows: rowsOf(
        agentGroups.map(([label, status]) => ({
          label,
          n: open.filter((ticket) => ticket.work.status === status).length,
          color: STATUS[status].bar,
        })),
      ),
    },
  ];
  const finished = Array.from({ length: 14 }, (_, index) => {
    const day = addDays(today, index - 13);
    return {
      day,
      n: visible.filter((ticket) => ticket.resolvedAt && localDate(ticket.resolvedAt) === day).length,
    };
  });
  const maxFinished = Math.max(1, ...finished.map((entry) => entry.n));
  const doneDays = finished.map((entry) => {
    const height = entry.n ? Math.max(6, Math.round((entry.n / maxFinished) * 78)) : 2;
    return {
      label: entry.n ? String(entry.n) : '',
      tip: `${dm(entry.day)}: ${entry.n} ticket xong`,
      barStyle: `display:block;width:100%;max-width:22px;height:${height}px;border-radius:4px 4px 0 0;background:${entry.n ? '#4CC38A' : '#2A2F3A'}`,
    };
  });

  // ---- Agent pipelines --------------------------------------------------------------
  const phasesOf = (ticket: BoardTicket) =>
    (ticket.runs[0]?.phases ?? []).map((phase, index) => {
      const palette = PHASE[phase.state];
      const time = phase.durationMs === null ? '' : formatPhaseDuration(phase.durationMs);
      return {
        notFirst: index > 0,
        look: lookOf(phase),
        name: phase.name,
        meta: time ? ` ${time}` : '',
        open: pick(ticket.key),
        tip: [
          phase.name,
          phase.model,
          palette.label,
          time,
          phase.costUsd === null ? '' : formatUsd(phase.costUsd),
          phase.error ?? '',
        ]
          .filter(Boolean)
          .join(' · '),
        dotStyle: dot(phase.state, 7),
        style: `display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;font-weight:500;cursor:pointer;color:#E7E9EE;background:${phase.state === 'pending' ? 'transparent' : hexA(palette.bar, 0.12)};border:1px ${phase.state === 'pending' ? 'dashed #3A404D' : `solid ${hexA(palette.bar, 0.4)}`}`,
      };
    });
  // ---- Parent → sub-task ------------------------------------------------------------------------
  const byKey = new Map(data.tickets.map((ticket) => [ticket.key, ticket]));
  const shownKeys = new Set(recent.map((ticket) => ticket.key));
  const kidsOf = (key: string, list: BoardTicket[]): BoardTicket[] =>
    list.filter((entry) => entry.parentKey === key);
  const parentTitleOf = (ticket: BoardTicket): string | null =>
    ticket.parentKey ? (byKey.get(ticket.parentKey)?.title ?? ticket.parentTitle ?? null) : null;
  /** Every sub-task of the scope counts, whatever the filters: the progress of a parent never hides work. */
  function progressOf(key: string) {
    const kids = kidsOf(key, data.tickets);
    return {
      hasKids: kids.length > 0,
      done: kids.filter((kid) => kid.work.status === 'done').length,
      n: kids.length,
      kidSegs: kids.map((kid) => ({
        key: kid.key,
        tip: `${kid.key} · ${kid.work.text}`,
        style: `flex:1;min-width:2px;height:100%;border-radius:999px;background:${STATUS[kid.work.status].bar}`,
      })),
    };
  }
  const foldOf = (key: string, foldable: boolean) => {
    const expanded = foldable && !ui.collapsed[key];
    return {
      canToggle: foldable,
      expanded,
      toggleLabel: `${expanded ? 'Gập' : 'Mở'} sub-task của ${key}`,
      chevron: expanded ? CHEVRON_DOWN : CHEVRON_RIGHT,
      toggle: () => actions.toggle(key),
    };
  };

  type Entry =
    { ticket: BoardTicket; depth: number; foldable: boolean } | { ghostKey: string; sample: BoardTicket };
  /**
   * The tickets in reading order: roots in Jira's order, each followed by its sub-tasks. A matching
   * ticket whose parent is not shown comes under a context row of that parent. Every matching ticket
   * appears once; `honourFolds` leaves out the sub-tasks of folded parents (the list, not the board).
   */
  function walk(honourFolds: boolean): Entry[] {
    const out: Entry[] = [];
    const seen = new Set<string>();
    const ghosts = new Set<string>();
    const unfolded = (key: string): boolean => !honourFolds || !ui.collapsed[key];
    const visit = (ticket: BoardTicket, depth: number): void => {
      if (seen.has(ticket.key)) return;
      seen.add(ticket.key);
      const kids = kidsOf(ticket.key, visible);
      out.push({ ticket, depth, foldable: kids.length > 0 });
      if (unfolded(ticket.key)) for (const kid of kids) visit(kid, depth + 1);
    };
    for (const ticket of visible) {
      const parent = ticket.parentKey;
      if (parent && visibleKeys.has(parent)) continue; // drawn under its parent
      if (!parent) {
        visit(ticket, 0);
        continue;
      }
      if (ghosts.has(parent)) continue;
      ghosts.add(parent);
      out.push({ ghostKey: parent, sample: ticket });
      if (unfolded(parent)) for (const kid of kidsOf(parent, visible)) visit(kid, 1);
    }
    return out;
  }

  const rowOf = (ticket: BoardTicket, depth: number, foldable: boolean) => {
    const selected = ui.sel === ticket.key;
    const progress = progressOf(ticket.key);
    return {
      ghost: false as const,
      isChild: depth > 0,
      ...foldOf(ticket.key, foldable),
      key: ticket.key,
      title: ticket.title,
      type: ticket.type,
      prio: ticket.priority,
      status: ticket.status,
      who: whoOf(ticket),
      dueText: dueText(ticket),
      dueStyle: dueStyle(ticket),
      agent: ticket.work.text,
      noRun: ticket.runs.length === 0,
      phases: phasesOf(ticket),
      hasKids: progress.hasKids,
      kidsInfo: `${progress.done}/${progress.n} sub-task xong`,
      kidSegs: progress.kidSegs,
      open: pick(ticket.key),
      typeStyle: TYPE_STYLE,
      prioStyle: prioStyle(ticket.priority),
      rowStyle: `display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:10px 18px 10px ${18 + 28 * depth}px;border-bottom:1px solid #1E222B;${selected ? 'background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF' : depth > 0 ? 'background:#101217' : ''}`,
      mainStyle:
        'flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:left;padding:4px 6px;margin:-4px -6px;border-radius:8px;background:transparent;border:0;font:inherit;color:#E7E9EE;cursor:pointer',
    };
  };
  const ghostOf = (key: string, sample: BoardTicket) => ({
    ghost: true as const,
    isChild: false,
    ...foldOf(key, true),
    key,
    title: parentTitleOf(sample) ?? '',
    ghostNote: shownKeys.has(key) ? 'Ticket cha · không khớp bộ lọc' : 'Ticket cha · ngoài phạm vi đang xem',
    url: sample.url.replace(/[^/]+$/, key),
    linkLabel: `Mở ${key} trong Jira`,
    rowStyle:
      'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:8px 18px;border-bottom:1px solid #1E222B;background:#0D0F13',
  });
  const tree = walk(true).map((entry) =>
    'ghostKey' in entry
      ? ghostOf(entry.ghostKey, entry.sample)
      : rowOf(entry.ticket, entry.depth, entry.foldable),
  );
  const foldKeys = [...new Set(visible.flatMap((ticket) => (ticket.parentKey ? [ticket.parentKey] : [])))];
  const allFolded = foldKeys.length > 0 && foldKeys.every((key) => ui.collapsed[key]);

  // ---- Due timeline: 7 days back, 14 days ahead -----------------------------------------------
  const chip = (ticket: BoardTicket, fill: boolean) => {
    const late = dueBucket(ticket) === 'overdue';
    const palette = STATUS[ticket.work.status];
    return {
      key: ticket.key,
      open: pick(ticket.key),
      tip: `${ticket.key} · ${ticket.title} · ${dueText(ticket)} · ${ticket.work.text}`,
      style: `width:${fill ? '100%' : 'auto'};height:26px;padding:0 6px;border-radius:7px;font:inherit;font-size:11px;font-family:JetBrains Mono,monospace;font-weight:500;cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#E7E9EE;background:${hexA(palette.bar, 0.16)};border:1px solid ${late ? '#FF7F7F' : hexA(palette.bar, 0.45)}${late ? ';box-shadow:0 0 0 1px #FF7F7F' : ''}`,
    };
  };
  const days = Array.from({ length: 22 }, (_, index) => {
    const day = addDays(today, index - 7);
    const date = new Date(`${day}T00:00:00`);
    const isToday = day === today;
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    return {
      wd: isToday ? 'Hôm nay' : (WEEKDAYS[date.getDay()] ?? ''),
      dm: dm(day),
      items: open.filter((ticket) => ticket.due === day).map((ticket) => chip(ticket, true)),
      colStyle: `border-right:1px solid #1A1D24;${isToday ? 'background:rgba(255,143,143,0.06);box-shadow:inset 2px 0 0 #FF8F8F' : weekend ? 'background:rgba(255,255,255,0.015)' : ''}`,
      headStyle: `display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 2px;border-bottom:1px solid #1E222B;font-size:11px;${isToday ? 'color:#FF8F8F;font-weight:700' : 'color:#8A93A2'}`,
    };
  });
  const noDue = open.filter((ticket) => !ticket.due);

  // ---- Board: every matching ticket in the column of its own status, in the order of the list ----
  const boardOrder = walk(false).flatMap((entry) => ('ticket' in entry ? [entry.ticket] : []));
  const cardOf = (ticket: BoardTicket) => {
    const state = ticket.work.status;
    const assign = assignLabelOf(state, ticket.title);
    const progress = progressOf(ticket.key);
    const parentTitle = parentTitleOf(ticket);
    return {
      key: ticket.key,
      title: ticket.title,
      prio: ticket.priority,
      type: ticket.type,
      agent: ticket.work.text,
      open: pick(ticket.key),
      icon: state === 'idle' ? I.dash : state === 'you' ? I.user : state === 'done' ? I.check : I.layers,
      assign,
      hasAssign: assign !== '',
      openAssign: () => actions.assign(ticket.key),
      isChild: ticket.parentKey !== null,
      parentLine: ticket.parentKey
        ? `Thuộc ${ticket.parentKey}${parentTitle ? ` · ${parentTitle}` : ''}`
        : '',
      hasKids: progress.hasKids,
      kidsInfo: `${progress.done}/${progress.n} xong`,
      kidSegs: progress.kidSegs,
      typeStyle: TYPE_STYLE,
      prioStyle: prioStyle(ticket.priority),
      avatarStyle: `width:20px;height:20px;border-radius:50%;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${STATUS[state].c};background:${hexA(STATUS[state].bar, 0.14)};border:1.5px solid ${hexA(STATUS[state].bar, 0.5)}`,
      agentTextStyle: `flex:1;min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${STATUS[state].c}`,
      dotStyle: dot(state, 6),
      cardStyle: `background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid #2A2F3A;border-top:3px solid ${STATUS[state].bar};border-radius:12px;padding:11px 12px;display:flex;flex-direction:column;gap:9px;box-shadow:0 10px 24px -18px rgba(0,0,0,0.95)${ui.sel === ticket.key ? ';outline:2px solid #5B9BFF;outline-offset:2px' : ''}`,
    };
  };
  const cols = statuses.map(([status]) => {
    const cards = boardOrder.filter((ticket) => ticket.status === status).map(cardOf);
    const subs = cards.filter((card) => card.isChild).length;
    return {
      name: status.toUpperCase(),
      count: subs ? `${cards.length - subs} · ${subs} sub` : String(cards.length),
      cards,
    };
  });

  // ---- Detail panel ---------------------------------------------------------------------------
  const chosen = data.tickets.find((ticket) => ticket.key === ui.sel) ?? null;
  const sel = chosen ? panelOf(chosen) : null;
  function panelOf(ticket: BoardTicket) {
    const kids = data.tickets.filter((entry) => entry.parentKey === ticket.key);
    const assign = assignLabelOf(ticket.work.status, ticket.title);
    const bucket = dueBucket(ticket);
    const facts: [string, string, string][] = [
      ['Trạng thái', ticket.status, '#E7E9EE'],
      ['Người được giao', whoOf(ticket), '#E7E9EE'],
      [
        'Hạn',
        ticket.due
          ? `${dm(ticket.due)}${bucket === 'overdue' ? ' · quá hạn' : bucket === 'today' ? ' · hôm nay' : ''}`
          : 'Chưa có hạn',
        bucket === 'overdue' ? '#FF8F8F' : '#E7E9EE',
      ],
      ['Sprint', ticket.sprint ?? '—', '#E7E9EE'],
      [
        'Ticket cha',
        ticket.parentKey ? [ticket.parentKey, parentTitleOf(ticket)].filter(Boolean).join(' · ') : '—',
        '#E7E9EE',
      ],
      ['Agent', ticket.work.text, STATUS[ticket.work.status].c],
    ];
    const own = description && description.key === ticket.key ? description : null;
    return {
      key: ticket.key,
      title: ticket.title,
      type: ticket.type,
      prio: ticket.priority,
      url: ticket.url,
      typeStyle: TYPE_STYLE,
      prioStyle: prioStyle(ticket.priority),
      assign,
      hasAssign: assign !== '',
      openAssign: () => actions.assign(ticket.key),
      facts: facts.map(([k, v, color]) => ({ k, v, style: `margin:0;color:${color}` })),
      desc:
        !own || own.loading ? 'Đang đọc mô tả từ Jira…' : (own.error ?? own.text ?? 'Ticket không có mô tả.'),
      hasSubs: kids.length > 0,
      subInfo: `${kids.filter((kid) => kid.work.status === 'done').length}/${kids.length} xong`,
      subs: kids.map((kid) => ({
        key: kid.key,
        title: kid.title,
        agent: kid.work.text,
        open: pick(kid.key),
        dotStyle: dot(kid.work.status, 7),
        agentStyle: `font-size:11px;white-space:nowrap;color:${STATUS[kid.work.status].c}`,
      })),
      noRun: ticket.runs.length === 0,
      runs: ticket.runs.map((run) => {
        const total = run.phases.reduce((sum, phase) => sum + (phase.costUsd ?? 0), 0);
        return {
          head: `Lần chạy ${dm(run.date)} · ${run.phases.length} phase`,
          total: formatUsd(total),
          phases: run.phases.map((phase) => {
            const palette = PHASE[phase.state];
            const sessionId = phase.sessionId;
            return {
              look: lookOf(phase),
              name: phase.name,
              model: phase.model,
              label: palette.label,
              dotStyle: dot(phase.state, 8),
              pillStyle: `margin-left:auto;font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;color:${palette.c};background:${hexA(palette.bar, 0.15)}`,
              time:
                phase.durationMs === null
                  ? 'Chưa chạy'
                  : `Thời lượng ${formatPhaseDuration(phase.durationMs)}`,
              tokens: phase.tokens === null ? '' : `${formatTokenCount(phase.tokens)} token`,
              cost: phase.costUsd === null ? '' : formatUsd(phase.costUsd),
              hasError: phase.error !== null,
              error: phase.error ?? '',
              canOpen: sessionId !== null,
              openSession: () => {
                if (sessionId) actions.openSession(sessionId);
              },
            };
          }),
        };
      }),
    };
  }

  const hasFilter = Boolean(ui.who || ui.type || ui.prio || ui.agent || ui.due || ui.q);
  return {
    siteLine: data.site
      ? `${data.site} · ${data.syncedAt ? `đồng bộ ${formatRelative(data.syncedAt, now)}` : 'chưa đồng bộ'}`
      : 'Chưa đọc được ticket nào từ Jira',
    jql: data.jql || '—',
    searchUrl: data.searchUrl,
    isProject: scopeProject,
    mineOn: !scopeProject,
    projectOn: scopeProject,
    mineStyle: segment(!scopeProject),
    projectStyle: segment(scopeProject, !projectsConfigured),
    projectsConfigured,
    pickMine: () => actions.setScope('mine'),
    pickProject: () => actions.setScope('project'),
    whoOptions: [{ value: '', label: 'Tất cả' }, ...whoLabels.map((label) => ({ value: label, label }))],
    typeOptions: options(FILTER_OPTIONS.type),
    prioOptions: options(FILTER_OPTIONS.prio),
    agentOptions: options(FILTER_OPTIONS.agent),
    dueOptions: options(FILTER_OPTIONS.due),
    vWho: ui.who,
    vType: ui.type,
    vPrio: ui.prio,
    vAgent: ui.agent,
    vDue: ui.due,
    setWho: setter('who'),
    setType: setter('type'),
    setPrio: setter('prio'),
    setAgent: setter('agent'),
    setDue: setter('due'),
    setQ: setter('q'),
    q: ui.q,
    shown: String(visible.length),
    total: String(inScope.length),
    hasFilter,
    clearFilter: () => actions.clearFilters(),
    kpis,
    bars,
    doneDays,
    doneFrom: dm(addDays(today, -13)),
    doneTo: `Hôm nay ${dm(today)}`,
    tree,
    treeEmpty: tree.length === 0,
    isList: ui.view !== 'board',
    isBoard: ui.view === 'board',
    listOn: ui.view !== 'board',
    boardOn: ui.view === 'board',
    listStyle: segment(ui.view !== 'board'),
    boardStyle: segment(ui.view === 'board'),
    pickList: () => actions.setView('list'),
    pickBoard: () => actions.setView('board'),
    viewHint: ui.view === 'board' ? BOARD_HINT : LIST_HINT,
    canFoldAll: foldKeys.length > 0,
    foldAllLabel: allFolded ? 'Mở tất cả' : 'Gập tất cả',
    foldAll: () => actions.setFolded(allFolded ? [] : foldKeys),
    boardEmpty: boardOrder.length === 0,
    emptyLine:
      scopeProject && !projectsConfigured
        ? 'Thêm JIRA_PROJECT_URLS vào .env để xem cả project.'
        : 'Không có ticket nào khớp bộ lọc.',
    days,
    noDue: noDue.map((ticket) => chip(ticket, false)),
    noDueCount: String(noDue.length),
    cols,
    hasSel: sel !== null,
    sel,
    closeSel: () => actions.select(null),
  };
}

export type JiraView = ReturnType<typeof buildJiraView>;

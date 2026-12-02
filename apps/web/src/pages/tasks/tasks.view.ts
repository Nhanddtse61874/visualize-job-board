import type { ChangeEvent } from 'react';
import {
  FRAME_EMPTY_TEXT,
  FRAME_SECTIONS,
  PDCA_PHASES,
  PHASE_NAMES,
  TEMPLATE_NAMES,
  formatDayMonth,
  formatDayMonthTime,
  formatDue,
  frameLines,
  periodOf,
  planExportName,
  planMarkdown,
  planProgress,
  PLAN_ITEM_MAX_CHARS,
  shortText,
  toIsoDate,
  type GroupKind,
  type ModelName,
  type PdcaPhase,
  type PlanTemplate,
  type ProposalDraft,
  type ProposalRow,
  type Task,
  type TaskGroup,
  type TaskStatus,
  type TasksBoard,
} from '@dev-cockpit/shared';
import type { QuickRange } from '../../components/DateRangeFilter';
import type { JumpTarget } from '../../components/JumpNav';
import { hexA } from '../../lib/design';
import {
  DATE_ORDER_OPTIONS,
  inDateOrder,
  pageShowingNewest,
  type DateOrder,
  type SortOption,
} from '../../lib/sort';

/** Everything the "Việc cá nhân & Plan" screen shows, ported from renderVals() of design/prototype/Tasks.dc.html. */

export interface TasksData {
  board: TasksBoard;
  /** Model chosen for the Planner agent on the Settings screen. */
  plannerModel: ModelName;
  now: Date;
}

/** What the screen remembers between renders: the prototype's `state` minus the data that now lives on the server. */
export type TaskOrder = 'todo' | 'added';
export const TASK_ORDER_OPTIONS: readonly SortOption<TaskOrder>[] = [
  { value: 'todo', label: 'Cần làm trước' },
  { value: 'added', label: 'Thứ tự thêm' },
];

/** "Cần làm trước": unfinished tasks by due date (no date last), then finished ones; ties keep the order they were added in. */
export function sortTasks(tasks: readonly Task[], order: TaskOrder): Task[] {
  if (order === 'added') return [...tasks];
  const done = (task: Task): number => (task.st === 'done' ? 1 : 0);
  const due = (task: Task): string => task.due ?? '9999-12-31';
  return tasks
    .map((task, index) => ({ task, index }))
    .sort(
      (a, b) =>
        done(a.task) - done(b.task) ||
        (done(a.task) ? 0 : due(a.task).localeCompare(due(b.task))) ||
        a.index - b.index,
    )
    .map(({ task }) => task);
}

export interface TasksUi {
  /** null selects the most recently changed task. */
  selected: string | null;
  collapsed: Record<string, boolean>;
  showNewGroup: boolean;
  newGroup: string;
  newGroupKind: GroupKind;
  addingTo: string | null;
  newTask: string;
  log: string;
  showMd: boolean;
  editing: string | null;
  editText: string;
  adding: PdcaPhase | null;
  addText: string;
  histPage: number;
  logPage: number;
  taskPages: Record<string, number>;
  taskSort: TaskOrder;
  logSort: DateOrder;
  histSort: DateOrder;
  logFrom: string;
  logTo: string;
  histFrom: string;
  histTo: string;
  checkText: string;
  /** The note being typed, ahead of what the server has stored. */
  note: { taskId: string; text: string } | null;
  /** Why "Nhập .md" refused a file, for the task it was chosen for. */
  importNote: { taskId: string; text: string } | null;
  /** Why a PDCA item could not be saved; the editor stays open. */
  itemError: { taskId: string; text: string } | null;
  /** The user's edits to a proposal, ahead of what the server has stored. */
  draft: ({ proposalId: string } & ProposalDraft) | null;
}

export const INITIAL_TASKS_UI: TasksUi = {
  selected: null,
  collapsed: {},
  showNewGroup: false,
  newGroup: '',
  newGroupKind: 'Department',
  addingTo: null,
  newTask: '',
  log: '',
  showMd: false,
  editing: null,
  editText: '',
  adding: null,
  addText: '',
  histPage: 0,
  logPage: 0,
  taskPages: {},
  taskSort: 'todo',
  logSort: 'desc',
  histSort: 'desc',
  logFrom: '',
  logTo: '',
  histFrom: '',
  histTo: '',
  checkText: '',
  note: null,
  importNote: null,
  itemError: null,
  draft: null,
};

export interface TasksActions {
  /** Changes what the screen remembers. */
  set(change: Partial<TasksUi>): void;
  createGroup(name: string, kind: GroupKind): void;
  addTask(groupId: string, title: string): void;
  setStatus(taskId: string, status: TaskStatus): void;
  setNote(taskId: string, text: string): void;
  addCheck(taskId: string, text: string): void;
  setCheck(taskId: string, checkId: string, done: boolean): void;
  createPlan(taskId: string, template: PlanTemplate): void;
  /** "Nhập .md": sends the chosen file for the plan of a task. */
  importPlan(taskId: string, file: File): void;
  addItem(taskId: string, phase: PdcaPhase, text: string): void;
  editItem(taskId: string, itemId: string, text: string): void;
  cycleItem(taskId: string, itemId: string): void;
  removeItem(taskId: string, itemId: string): void;
  undo(taskId: string): void;
  proposeCycle(taskId: string): void;
  submitLog(taskId: string, text: string): void;
  saveProposal(taskId: string, proposalId: string, draft: ProposalDraft): void;
  refreshProposal(taskId: string): void;
  dismissProposal(taskId: string): void;
  applyProposal(taskId: string, proposalId: string, draft: ProposalDraft): void;
  copyMarkdown(text: string): void;
  downloadMarkdown(name: string, text: string): void;
}

type Flag = 'true' | 'false';
const flag = (value: boolean): Flag => (value ? 'true' : 'false');
const noop = (): void => undefined;

const ICON: Record<GroupKind, string> = {
  Department: 'M3 21h18 M5 21V7l8-4v18 M19 21V11l-6-4 M9 9h.01 M9 13h.01 M9 17h.01',
  Mission:
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  'Cá nhân': 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  Khác: 'M3 7h18 M3 12h18 M3 17h18',
};
const PHASE_COLOR: Record<PdcaPhase, string> = { P: '#7FB2FF', D: '#B3A6FF', C: '#F2B33D', A: '#5FD49C' };
const TYPE: Record<PlanTemplate, string> = { purpose: 'Purpose', problem: 'Problem' };
const STLABEL: Record<TaskStatus, string> = { todo: 'chưa làm', active: 'đang làm', done: 'xong' };
/** A "việc đơn" by status: progress, colour, label. */
const SP: Record<TaskStatus, [number, string, string]> = {
  todo: [0, '#8A93A2', 'Chưa làm'],
  active: [50, '#7FB2FF', 'Đang làm'],
  done: [100, '#4CC38A', 'Xong'],
};
const FRAME_COLORS: Record<PlanTemplate, readonly string[]> = {
  problem: ['#FF8F8F', '#F2B33D', '#B3A6FF', '#5FD49C'],
  purpose: ['#7FB2FF', '#B3A6FF', '#5FD49C', '#F2B33D'],
};
const ITEM_TOO_LONG = 'Mục dài tối đa 3.000 ký tự';
const TASKS_PER_PAGE = 4;
const VERSIONS_PER_PAGE = 4;
const LOGS_PER_PAGE = 3;
export const EMPTY_TEXT = 'Chưa có task nào · tạo group rồi thêm task để bắt đầu.';

function pager(total: number, page: number, size: number, go: (page: number) => void) {
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(page || 0, pages - 1);
  const start = p * size;
  const end = Math.min(total, start + size);
  const B =
    'min-width:30px;height:30px;padding:0 8px;border-radius:8px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';
  const en = 'background:#161920;color:#C9CED8;border:1px solid #2A2F3A';
  const dis = 'background:transparent;color:#4A5160;border:1px solid #232731;cursor:default';
  return {
    show: total > size,
    start,
    end,
    info: `${total ? start + 1 : 0}–${end} / ${total}`,
    pages: Array.from({ length: pages }, (_, i) => ({
      label: String(i + 1),
      current: (i === p ? 'page' : 'false') as 'page' | 'false',
      pick: () => go(i),
      style: B + (i === p ? 'background:#5B9BFF;color:#0B0D11;border:0' : en),
    })),
    prev: () => {
      if (p > 0) go(p - 1);
    },
    next: () => {
      if (p < pages - 1) go(p + 1);
    },
    prevStyle: B + (p > 0 ? en : dis),
    nextStyle: B + (p < pages - 1 ? en : dis),
  };
}

/** "7 ngày", "Tháng này", "Kỳ này", "Tất cả", counted from the current day. */
export function quickRanges(now: Date): QuickRange[] {
  const today = toIsoDate(now);
  const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const period = periodOf(now);
  return [
    { label: '7 ngày', from: toIsoDate(weekAgo), to: today },
    { label: 'Tháng này', from: toIsoDate(monthStart), to: toIsoDate(monthEnd) },
    { label: 'Kỳ này', from: period.from, to: period.to },
    { label: 'Tất cả', from: '', to: '' },
  ];
}

function rangeCtl<T>(
  list: readonly T[],
  dateOf: (item: T) => string,
  from: string,
  to: string,
  quick: QuickRange[],
  set: (from: string, to: string) => void,
) {
  const items = list.filter((item) => {
    const date = dateOf(item);
    return (!from || date >= from) && (!to || date <= to);
  });
  const active = !!(from || to);
  return {
    items,
    ctl: {
      from,
      to,
      active,
      empty: active && items.length === 0,
      info: `Tìm thấy ${items.length}/${list.length}`,
      quick,
      set,
    },
  };
}

/** The task with the given id, or the most recently changed one when there is none. */
export function pickSelected(
  board: TasksBoard,
  selected: string | null,
): { group: TaskGroup; task: Task } | null {
  let newest: { group: TaskGroup; task: Task } | null = null;
  for (const group of board.groups) {
    for (const task of group.tasks) {
      if (task.id === selected) return { group, task };
      if (!newest || task.updatedAt > newest.task.updatedAt) newest = { group, task };
    }
  }
  return newest;
}

const EMPTY_PROPOSAL = {
  title: '',
  sub: '',
  stale: false,
  baseV: '',
  curV: '',
  hasPhase: false,
  phaseText: '',
  phasePressed: 'false' as Flag,
  phaseMark: '',
  phaseCheckStyle: '',
  phaseRowStyle: '',
  togglePhase: noop,
  applyLabel: '',
  addRow: noop,
  dismiss: noop,
  refresh: noop,
  apply: noop,
  rows: [] as ProposalRowView[],
};

interface ProposalRowView {
  text: string;
  phase: PdcaPhase;
  isAdd: boolean;
  isDone: boolean;
  kindLabel: string;
  pressed: Flag;
  checkMark: string;
  checkAria: string;
  kindStyle: string;
  checkStyle: string;
  rowStyle: string;
  toggle: () => void;
  onPhase: (value: string) => void;
  onText: (value: string) => void;
  remove: () => void;
}

export function buildTasksView(data: TasksData, ui: TasksUi, actions: TasksActions) {
  const { board, now } = data;
  const found = pickSelected(board, ui.selected);
  const g0 = found?.group ?? null;
  const t0 = found?.task ?? null;
  const plan = t0?.plan ?? null;
  const selectedId = t0?.id ?? null;
  const quick = quickRanges(now);

  // ---- Groups and tasks ----------------------------------------------------------------------------

  const sortedTasks = new Map(board.groups.map((g) => [g.id, sortTasks(g.tasks, ui.taskSort)]));
  // A group opens on the page of the selected task, unless the user paged it.
  const shownPages: Record<string, number> = {};
  for (const g of board.groups) {
    const at = (sortedTasks.get(g.id) ?? []).findIndex((t) => t.id === selectedId);
    shownPages[g.id] = ui.taskPages[g.id] ?? (at < 0 ? 0 : Math.floor(at / TASKS_PER_PAGE));
  }
  const pagesExcept = (groupId: string): Record<string, number> =>
    Object.fromEntries(Object.entries(shownPages).filter(([id]) => id !== groupId));

  const groups = board.groups.map((g) => {
    const open = !ui.collapsed[g.id];
    const groupTasks = sortedTasks.get(g.id) ?? [];
    const tpg = pager(groupTasks.length, shownPages[g.id] ?? 0, TASKS_PER_PAGE, (i) =>
      actions.set({ taskPages: { ...ui.taskPages, [g.id]: i } }),
    );
    return {
      name: g.name,
      kind: g.kind,
      count: `${g.tasks.length} task`,
      open,
      expanded: flag(open),
      toggleLabel: (open ? 'Thu gọn ' : 'Mở ') + g.name,
      chevron: open ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6',
      icon: ICON[g.kind] ?? ICON['Khác'],
      isAdding: ui.addingTo === g.id,
      notAdding: ui.addingTo !== g.id,
      avatarStyle: `width:38px;height:38px;border-radius:11px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${g.color};background:${hexA(g.color, 0.14)};border:1px solid ${hexA(g.color, 0.38)}`,
      kindStyle: `font-size:10px;font-weight:700;letter-spacing:0.04em;padding:1px 7px;border-radius:999px;color:${g.color};background:${hexA(g.color, 0.14)}`,
      cardStyle: `background:linear-gradient(180deg,#171A22 0%,#14161D 100%);border:1px solid #262A33;border-top:3px solid ${g.color};border-radius:14px;box-shadow:0 16px 40px -30px rgba(0,0,0,0.9)`,
      toggle: () => actions.set({ collapsed: { ...ui.collapsed, [g.id]: !ui.collapsed[g.id] } }),
      startAdd: () => actions.set({ addingTo: g.id, newTask: '' }),
      addTask: () => {
        const name = ui.newTask.trim();
        if (name) {
          // The new task becomes the selected one: its group follows it, the others stay where they are.
          actions.set({ taskPages: pagesExcept(g.id) });
          actions.addTask(g.id, name);
        }
      },
      pg: tpg,
      tasks: groupTasks.slice(tpg.start, tpg.end).map((t) => {
        const on = selectedId === t.id;
        const pct = t.plan ? planProgress(t.plan.pdca) : SP[t.st][0];
        const pc = t.plan ? PHASE_COLOR[t.plan.phase] : SP[t.st][1];
        return {
          title: t.title,
          due: formatDue(t.due),
          pct: `${pct}%`,
          pressed: flag(on),
          planLabel: t.plan
            ? `${TYPE[t.plan.template]} · ${PHASE_NAMES[t.plan.phase].name}`
            : `Việc đơn · ${SP[t.st][2]}`,
          planStyle: `font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;white-space:nowrap;color:${pc};background:${hexA(pc, 0.15)}`,
          barStyle: `display:block;height:100%;border-radius:999px;width:${pct}%;background:${pc}`,
          dotStyle: `display:inline-block;width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${
            t.st === 'active' ? '#7FB2FF;animation:dcpulse 1.6s ease-out infinite' : '#6B7385'
          }`,
          style:
            'display:block;width:100%;text-align:left;padding:10px 12px;border-radius:11px;font:inherit;color:#E7E9EE;cursor:pointer;box-sizing:border-box;' +
            (on
              ? `background:#1E2633;border:1px solid ${g.color};box-shadow:0 0 0 3px ${hexA(g.color, 0.2)}`
              : 'background:#1B1F28;border:1px solid #2A2F3A'),
          pick: () =>
            actions.set({
              selected: t.id,
              importNote: null,
              itemError: null,
              showMd: false,
              log: '',
              editing: null,
              adding: null,
              taskPages: { ...shownPages },
              histPage: 0,
              logPage: 0,
              logFrom: '',
              logTo: '',
              histFrom: '',
              histTo: '',
            }),
        };
      }),
    };
  });

  const sel = {
    none: !t0,
    some: !!t0,
    title: t0?.title ?? '',
    groupName: g0?.name ?? '',
    due: formatDue(t0?.due ?? null),
    hasPlan: !!plan,
    noPlan: !!t0 && !plan,
    groupDot: `display:inline-block;width:8px;height:8px;border-radius:50%;background:${g0?.color ?? '#6B7385'}`,
    cycle: plan ? String(plan.cycle) : '',
    pct: `${plan ? planProgress(plan.pdca) : 0}%`,
    version: plan ? `v${plan.version}` : '',
  };

  // ---- Frame of the template -------------------------------------------------------------------------

  const frame = plan
    ? FRAME_SECTIONS[plan.template].map((section, i) => {
        const ideas = frameLines(plan.fields[section.key]);
        const color = FRAME_COLORS[plan.template][i] ?? '#7FB2FF';
        const has = ideas.length > 0;
        const isList = section.list && has;
        const isBullets = !section.list && ideas.length > 1;
        return {
          num: String(i + 1),
          label: section.label,
          isList,
          isBullets,
          isText: !isList && !isBullets,
          list: isList ? ideas : [],
          bullets: isBullets ? ideas : [],
          text: ideas[0] ?? FRAME_EMPTY_TEXT,
          textStyle:
            'font-size:13px;line-height:1.55;' + (has ? 'color:#E7E9EE' : 'color:#6B7385;font-style:italic'),
          numStyle: `width:20px;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;font-family:JetBrains Mono,monospace;color:${color};background:${hexA(color, 0.15)}`,
          style: `background:linear-gradient(180deg,#1A1E27 0%,#15181F 100%);border:1px solid #262A33;border-left:3px solid ${color};border-radius:12px;padding:12px 14px`,
        };
      })
    : [];

  // ---- PDCA ------------------------------------------------------------------------------------------

  const cur = plan ? PDCA_PHASES.indexOf(plan.phase) : -1;
  const pdca =
    plan && t0
      ? PDCA_PHASES.map((k, i) => {
          const name = PHASE_NAMES[k];
          const c = PHASE_COLOR[k];
          const isCur = i === cur;
          const isAdd = ui.adding === k;
          return {
            letter: k,
            name: name.name,
            vn: name.vn,
            state: i < cur ? 'Xong' : isCur ? 'Đang ở đây' : 'Sắp tới',
            isAdding: isAdd,
            notAdding: !isAdd,
            startAdd: () => actions.set({ adding: k, addText: '', editing: null, itemError: null }),
            avatarStyle:
              `width:28px;height:28px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;font-family:JetBrains Mono,monospace;color:${c};background:${hexA(c, 0.15)};border:1.5px solid ${hexA(c, 0.6)}` +
              (isCur ? ';animation:dcpulse 1.6s ease-out infinite' : ''),
            chipStyle: `align-self:flex-start;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;color:${
              isCur ? c : i < cur ? '#5FD49C' : '#8A93A2'
            };background:${isCur ? hexA(c, 0.15) : i < cur ? 'rgba(76,195,138,0.12)' : 'rgba(138,147,162,0.12)'}`,
            cardStyle:
              `display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:14px;box-sizing:border-box;min-height:200px;background:linear-gradient(180deg,${
                isCur ? '#232A38' : '#1E222C'
              } 0%,#181B23 100%);border-top:3px solid ${c};` +
              (isCur
                ? `border-left:1px solid ${c};border-right:1px solid ${c};border-bottom:1px solid ${c};box-shadow:0 0 0 3px ${hexA(c, 0.18)},0 14px 32px -12px ${hexA(c, 0.5)}`
                : 'border-left:1px solid #2A2F3A;border-right:1px solid #2A2F3A;border-bottom:1px solid #2A2F3A;box-shadow:0 10px 24px -16px rgba(0,0,0,0.95)'),
            items: plan.pdca[k].map((x) => {
              const m =
                x.st === 'done'
                  ? ['✓', '#0B0D11', '#4CC38A', '']
                  : x.st === 'active'
                    ? ['●', c, hexA(c, 0.18), '']
                    : ['', '#8A93A2', 'transparent', ';border:1.5px solid #4A5160'];
              const editing = ui.editing === x.id;
              return {
                text: x.text,
                isNew: x.isNew,
                mark: m[0],
                isEditing: editing,
                notEditing: !editing,
                statusAria: `Trạng thái: ${STLABEL[x.st]}. Bấm để đổi`,
                editAria: `Sửa: ${x.text}`,
                removeAria: `Xóa: ${x.text}`,
                markStyle: `width:18px;height:18px;margin-top:1px;padding:0;border-radius:50%;flex-shrink:0;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:10px;font-weight:700;cursor:pointer;border:0;color:${m[1]};background:${m[2]}${m[3]}`,
                textStyle: `flex:1;min-width:0;padding:0;background:transparent;border:0;text-align:left;font:inherit;font-size:12px;line-height:1.45;cursor:text;color:${
                  x.st === 'done' ? '#C9CED8' : '#E7E9EE'
                }`,
                rowStyle:
                  'display:flex;align-items:flex-start;gap:7px;border-radius:7px;padding:5px 6px;margin:0 -6px;' +
                  (x.isNew
                    ? 'background:rgba(91,155,255,0.08);border:1px solid rgba(91,155,255,0.35)'
                    : 'background:#161920;border:1px solid #2A2F3A'),
                cycle: () => {
                  actions.set({ histPage: pageShowingNewest(ui.histSort) });
                  actions.cycleItem(t0.id, x.id);
                },
                edit: () => actions.set({ editing: x.id, editText: x.text, adding: null, itemError: null }),
                remove: () => {
                  actions.set({ histPage: pageShowingNewest(ui.histSort) });
                  actions.removeItem(t0.id, x.id);
                },
              };
            }),
          };
        })
      : [];

  const arrows = plan
    ? [0, 1, 2].map((i) => {
        const into = i + 1 === cur;
        const next = PDCA_PHASES[i + 1] ?? 'A';
        const col = into ? PHASE_COLOR[next] : i + 1 < cur ? '#4CC38A' : '#3A404D';
        return {
          pos: `position:absolute;top:36px;left:${6 + 164 * (i + 1) + 32 * i}px;overflow:visible`,
          line:
            `fill:none;stroke-width:2;stroke-linecap:round;stroke:${col}` +
            (into
              ? ';stroke-dasharray:4 5;animation:dcflow 0.9s linear infinite'
              : i + 1 > cur
                ? ';stroke-dasharray:3 4'
                : ''),
          head: `fill:${col}`,
        };
      })
    : [];

  // ---- Proposal ----------------------------------------------------------------------------------------

  const P0 = plan?.proposal ?? null;
  let prop: typeof EMPTY_PROPOSAL | null = null;
  if (plan && t0 && P0) {
    const draft = ui.draft?.proposalId === P0.id ? ui.draft : null;
    const rows = draft?.rows ?? P0.rows;
    const includePhase = draft?.includePhase ?? P0.includePhase;
    const taskId = t0.id;
    const setProp = (change: (next: ProposalDraft) => void): void => {
      const next: ProposalDraft = { rows: rows.map((row) => ({ ...row })), includePhase };
      change(next);
      actions.saveProposal(taskId, P0.id, next);
    };
    const onRow = (rid: string, change: (row: ProposalRow) => void): void =>
      setProp((next) => next.rows.forEach((row) => row.rid === rid && change(row)));
    const included =
      rows.filter((r) => r.include && r.text.trim()).length + (P0.phaseTo && includePhase ? 1 : 0);
    prop = {
      title: P0.newCycle ? `Đề xuất mở chu kỳ ${plan.cycle + 1}` : `Đề xuất từ ${P0.session}`,
      sub: P0.newCycle
        ? 'Các mục ở Act được chuyển thành Plan của chu kỳ mới. Sửa hoặc bỏ dòng nếu cần.'
        : `Từ nhật ký: “${shortText(P0.logText, 90)}” · sửa từng dòng trước khi áp dụng`,
      stale: P0.base !== plan.version,
      baseV: `v${P0.base}`,
      curV: `v${plan.version}`,
      hasPhase: !!P0.phaseTo,
      phaseText: P0.phaseTo
        ? P0.newCycle
          ? `Chu kỳ ${plan.cycle} → ${plan.cycle + 1}, bắt đầu lại từ Plan`
          : `${PHASE_NAMES[plan.phase].name} → ${PHASE_NAMES[P0.phaseTo].name}`
        : '',
      phasePressed: flag(includePhase),
      phaseMark: includePhase ? '✓' : '',
      phaseCheckStyle:
        'width:22px;height:22px;flex-shrink:0;border-radius:6px;padding:0;display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:12px;font-weight:700;cursor:pointer;' +
        (includePhase
          ? 'background:#B3A6FF;color:#0B0D11;border:0'
          : 'background:transparent;color:transparent;border:1.5px solid #5A6170'),
      phaseRowStyle:
        'display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:#12141A;border:1px solid #2A2F3A' +
        (includePhase ? '' : ';opacity:0.55'),
      togglePhase: () =>
        setProp((next) => {
          next.includePhase = !next.includePhase;
        }),
      applyLabel: `Áp dụng ${included} thay đổi`,
      addRow: () =>
        setProp((next) => {
          next.rows.push({
            rid: `r${Date.now()}x${next.rows.length}`,
            kind: 'add',
            phase: 'A',
            text: '',
            include: true,
            refId: null,
            value: null,
          });
        }),
      dismiss: () => actions.dismissProposal(taskId),
      refresh: () => actions.refreshProposal(taskId),
      apply: () => {
        actions.set({ histPage: pageShowingNewest(ui.histSort), logPage: pageShowingNewest(ui.logSort) });
        actions.applyProposal(taskId, P0.id, { rows, includePhase });
      },
      rows: rows.map((r): ProposalRowView => {
        const c = r.kind === 'add' ? PHASE_COLOR[r.phase] : '#5FD49C';
        return {
          text: r.text,
          phase: r.phase,
          isAdd: r.kind === 'add',
          isDone: r.kind !== 'add',
          kindLabel: r.kind === 'add' ? 'Thêm' : 'Cập nhật',
          pressed: flag(r.include),
          checkMark: r.include ? '✓' : '',
          checkAria: `${r.include ? 'Bỏ chọn' : 'Chọn'} dòng đề xuất`,
          kindStyle: `font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;flex-shrink:0;color:${c};background:${hexA(c, 0.15)}`,
          checkStyle:
            'width:22px;height:22px;flex-shrink:0;border-radius:6px;padding:0;display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:12px;font-weight:700;cursor:pointer;' +
            (r.include
              ? 'background:#B3A6FF;color:#0B0D11;border:0'
              : 'background:transparent;color:transparent;border:1.5px solid #5A6170'),
          rowStyle:
            `display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;border-radius:10px;background:#12141A;border:1px solid #2A2F3A;border-left:3px solid ${c}` +
            (r.include ? '' : ';opacity:0.55'),
          toggle: () =>
            onRow(r.rid, (row) => {
              row.include = !row.include;
            }),
          onPhase: (value) =>
            onRow(r.rid, (row) => {
              row.phase = value as PdcaPhase;
            }),
          onText: (value) =>
            onRow(r.rid, (row) => {
              row.text = value;
            }),
          remove: () =>
            setProp((next) => {
              next.rows = next.rows.filter((row) => row.rid !== r.rid);
            }),
        };
      }),
    };
  }

  // ---- Daily logs and version history ---------------------------------------------------------------------

  const hr = rangeCtl(
    plan ? plan.history : [],
    (h) => toIsoDate(new Date(h.at)),
    ui.histFrom,
    ui.histTo,
    quick,
    (from, to) => actions.set({ histFrom: from, histTo: to, histPage: 0 }),
  );
  const lr = rangeCtl(
    plan ? plan.logs : [],
    (l) => l.date,
    ui.logFrom,
    ui.logTo,
    quick,
    (from, to) => actions.set({ logFrom: from, logTo: to, logPage: 0 }),
  );
  // Both lists arrive newest first; the marker stays on the newest version whichever way they are ordered.
  const hNewest = hr.items[0];
  const hItems = inDateOrder(hr.items, ui.histSort);
  const lItems = inDateOrder(lr.items, ui.logSort);
  const hpg = pager(hItems.length, ui.histPage, VERSIONS_PER_PAGE, (i) => actions.set({ histPage: i }));
  const lpg = pager(lItems.length, ui.logPage, LOGS_PER_PAGE, (i) => actions.set({ logPage: i }));
  const history = hItems.slice(hpg.start, hpg.end).map((h) => {
    const top = h === hNewest;
    const isSession = h.who.indexOf('Session') === 0;
    return {
      v: `v${h.version}`,
      time: formatDayMonthTime(h.at),
      who: h.who,
      label: h.label,
      canUndo: h.canUndo,
      whoStyle:
        'font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;' +
        (isSession
          ? 'color:#C9B8FF;background:rgba(155,140,255,0.15)'
          : 'color:#9CC2FF;background:rgba(91,155,255,0.15)'),
      dotStyle:
        `position:relative;z-index:1;width:12px;height:12px;margin-top:2px;border-radius:50%;flex-shrink:0;box-sizing:border-box;background:#12141A;border:2px solid ${
          top ? '#5B9BFF' : '#4A5160'
        }` + (top ? ';box-shadow:0 0 0 3px rgba(91,155,255,0.2)' : ''),
    };
  });
  const logs = lItems.slice(lpg.start, lpg.end).map((l) => ({
    date: formatDayMonth(l.date),
    text: l.text,
    // A log nothing was applied from (Planner off, failed, or the proposal was dropped) has no Planner box.
    hasBy: l.by !== null,
    by: l.by ?? '',
    changes: l.changes,
  }));

  const updating = !!plan?.updating;
  const sessionChip = {
    label: plan
      ? `Session ${plan.session} (${data.plannerModel})` +
        (updating ? ' · đang đọc nhật ký…' : prop ? ' · chờ bạn duyệt' : ' · sẵn sàng')
      : '',
    dot: `display:inline-block;width:7px;height:7px;border-radius:50%;background:${
      updating
        ? '#7FB2FF;animation:dcpulse 1.2s ease-out infinite'
        : prop
          ? '#B3A6FF;animation:dcpulsep 1.6s ease-out infinite'
          : '#5FD49C'
    }`,
    style:
      'display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 12px;border-radius:999px;font-size:12px;font-weight:500;' +
      (updating
        ? 'color:#9CC2FF;background:rgba(91,155,255,0.12);border:1px solid rgba(91,155,255,0.4)'
        : prop
          ? 'color:#C9B8FF;background:rgba(155,140,255,0.12);border:1px solid rgba(179,166,255,0.45)'
          : 'color:#C9CED8;background:#1B1F28;border:1px solid #2A2F3A'),
    hint: plan
      ? `Planner đọc nhật ký cùng plan mới nhất rồi đề xuất thay đổi. Bạn sửa hoặc bỏ từng dòng trước khi áp dụng. Plan lưu tại logs/plan/${plan.file} · mỗi lần chạy hiện ở trang Agent & phase.`
      : '',
  };

  const mdText = plan && t0 && g0 ? planMarkdown(g0.name, t0) : '';
  const mdFile = plan && t0 ? planExportName(t0.title) : '';

  let totalTasks = 0;
  let plans = 0;
  for (const g of board.groups) {
    totalTasks += g.tasks.length;
    plans += g.tasks.filter((t) => t.plan).length;
  }
  const stats = [
    { value: String(board.groups.length), label: 'group' },
    { value: String(plans), label: 'task có plan' },
    { value: String(totalTasks - plans), label: 'việc đơn' },
  ];

  // ---- "Việc đơn" ---------------------------------------------------------------------------------------

  const SPT: Record<TaskStatus, [string, string]> = {
    todo: ['Chưa làm', '#8A93A2'],
    active: ['Đang làm', '#7FB2FF'],
    done: ['Xong', '#4CC38A'],
  };
  const plainTabs =
    t0 && !plan
      ? (['todo', 'active', 'done'] as const).map((k) => {
          const on = t0.st === k;
          return {
            label: SPT[k][0],
            checked: flag(on),
            pick: () => {
              // The status may move the task to another page of its group: the group follows it again.
              if (g0) actions.set({ taskPages: pagesExcept(g0.id) });
              actions.setStatus(t0.id, k);
            },
            style:
              'height:32px;padding:0 12px;border-radius:7px;border:0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
              (on
                ? `background:${hexA(SPT[k][1], 0.2)};color:${SPT[k][1]}`
                : 'background:transparent;color:#A0A8B6'),
          };
        })
      : [];
  const checks = t0?.checks ?? [];
  const plainChecks = checks.map((c) => ({
    text: c.text,
    mark: c.done ? '✓' : '',
    pressed: flag(c.done),
    aria: (c.done ? 'Bỏ đánh dấu: ' : 'Đánh dấu xong: ') + c.text,
    boxStyle:
      'width:20px;height:20px;flex-shrink:0;border-radius:6px;padding:0;display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:11px;font-weight:700;cursor:pointer;' +
      (c.done
        ? 'background:#4CC38A;color:#0B0D11;border:0'
        : 'background:transparent;color:transparent;border:1.5px solid #5A6170'),
    textStyle:
      'flex:1;min-width:0;font-size:13px;' +
      (c.done ? 'color:#8A93A2;text-decoration:line-through' : 'color:#E7E9EE'),
    toggle: () => {
      if (t0) actions.setCheck(t0.id, c.id, !c.done);
    },
  }));
  const plainDone = checks.filter((c) => c.done).length;

  const jumpTargets: JumpTarget[] = [
    { id: 'groups-title', label: 'Group & task', color: '#7FB2FF' },
    { id: 'plan-title', label: 'Plan · tổng quan', color: '#C9CED8' },
    ...(plan
      ? [
          { id: 'sec-frame', label: 'Nội dung template', color: '#FF8F8F' },
          { id: 'sec-pdca', label: 'Vòng PDCA', color: '#B3A6FF' },
          { id: 'sec-log', label: 'Nhật ký hằng ngày', color: '#5FD49C' },
          { id: 'sec-history', label: 'Lịch sử phiên bản', color: '#F2B33D' },
        ]
      : []),
  ];

  const createPlan = (template: PlanTemplate) => () => {
    if (t0) actions.createPlan(t0.id, template);
  };

  return {
    stats,
    groups,
    sel,
    emptyText: EMPTY_TEXT,
    jumpTargets,
    tplChip: {
      label: plan ? TEMPLATE_NAMES[plan.template] : '',
      style:
        'display:inline-flex;align-items:center;height:32px;padding:0 12px;border-radius:9px;font-size:12px;font-weight:700;' +
        (plan && plan.template === 'problem'
          ? 'color:#FF8F8F;background:rgba(255,143,143,0.10);border:1px solid rgba(255,143,143,0.4)'
          : 'color:#9CC2FF;background:rgba(91,155,255,0.10);border:1px solid rgba(91,155,255,0.4)'),
    },
    frame,
    pdca,
    arrows,
    logs,
    history,
    hpg,
    lpg,
    lrc: lr.ctl,
    hrc: hr.ctl,
    tsort: {
      value: ui.taskSort,
      options: TASK_ORDER_OPTIONS,
      onChange: (taskSort: TaskOrder) => actions.set({ taskSort, taskPages: {} }),
    },
    lsort: {
      value: ui.logSort,
      options: DATE_ORDER_OPTIONS,
      onChange: (logSort: DateOrder) => actions.set({ logSort, logPage: 0 }),
    },
    hsort: {
      value: ui.histSort,
      options: DATE_ORDER_OPTIONS,
      onChange: (histSort: DateOrder) => actions.set({ histSort, histPage: 0 }),
    },
    historyCount: plan ? `${plan.history.length} phiên bản` : '',
    todayLabel: `Hôm nay · ${formatDayMonth(toIsoDate(now))}/${now.getFullYear()}`,
    sessionChip,
    hasProposal: !!prop,
    prop: prop ?? EMPTY_PROPOSAL,
    showNewGroup: ui.showNewGroup,
    newGroup: ui.newGroup,
    newGroupKind: ui.newGroupKind,
    newTask: ui.newTask,
    log: ui.log,
    editText: ui.editText,
    addText: ui.addText,
    plainTabs,
    plainChecks,
    plainCheckCount: `${plainDone}/${checks.length}`,
    plainNote: t0 ? (ui.note?.taskId === t0.id ? ui.note.text : t0.note) : '',
    checkText: ui.checkText,
    onPlainNote: (value: string) => {
      if (t0) actions.setNote(t0.id, value);
    },
    onCheckText: (value: string) => actions.set({ checkText: value }),
    addCheck: () => {
      const text = ui.checkText.trim();
      if (!text || !t0) return;
      actions.set({ checkText: '' });
      actions.addCheck(t0.id, text);
    },
    onEditText: (value: string) => actions.set({ editText: value }),
    onAddText: (value: string) => actions.set({ addText: value }),
    saveEdit: () => {
      const id = ui.editing;
      const text = ui.editText.trim();
      if (!id || !text || !t0) {
        actions.set({ editing: null });
        return;
      }
      if (text.length > PLAN_ITEM_MAX_CHARS) {
        actions.set({ itemError: { taskId: t0.id, text: ITEM_TOO_LONG } });
        return;
      }
      // The editor closes when the server has the new text; a refusal leaves it open with the reason.
      actions.set({ histPage: pageShowingNewest(ui.histSort) });
      actions.editItem(t0.id, id, text);
    },
    cancelEdit: () => actions.set({ editing: null, editText: '', itemError: null }),
    saveAdd: () => {
      const phase = ui.adding;
      const text = ui.addText.trim();
      if (!phase || !text || !t0) {
        actions.set({ adding: null });
        return;
      }
      if (text.length > PLAN_ITEM_MAX_CHARS) {
        actions.set({ itemError: { taskId: t0.id, text: ITEM_TOO_LONG } });
        return;
      }
      actions.set({ histPage: pageShowingNewest(ui.histSort) });
      actions.addItem(t0.id, phase, text);
    },
    cancelAdd: () => actions.set({ adding: null, addText: '', itemError: null }),
    undo: () => {
      if (!t0) return;
      actions.set({ histPage: pageShowingNewest(ui.histSort) });
      actions.undo(t0.id);
    },
    proposeCycle: () => {
      if (t0) actions.proposeCycle(t0.id);
    },
    toggleNewGroup: () => actions.set({ showNewGroup: !ui.showNewGroup }),
    onNewGroup: (value: string) => actions.set({ newGroup: value }),
    onKind: (value: string) => actions.set({ newGroupKind: value as GroupKind }),
    onNewTask: (value: string) => actions.set({ newTask: value }),
    onLog: (value: string) => actions.set({ log: value }),
    addGroup: () => {
      const name = ui.newGroup.trim();
      if (name) actions.createGroup(name, ui.newGroupKind);
    },
    createPurpose: createPlan('purpose'),
    createProblem: createPlan('problem'),
    showMdPanel: !!plan && ui.showMd,
    mdText,
    mdFile,
    mdButton: ui.showMd ? 'Ẩn bản .md' : 'Xuất .md',
    toggleMd: () => actions.set({ showMd: !ui.showMd }),
    importNote: {
      show: !!t0 && ui.importNote?.taskId === t0.id,
      text: t0 && ui.importNote?.taskId === t0.id ? ui.importNote.text : '',
      close: () => actions.set({ importNote: null }),
    },
    itemError: {
      show: !!t0 && ui.itemError?.taskId === t0.id,
      text: t0 && ui.itemError?.taskId === t0.id ? ui.itemError.text : '',
      close: () => actions.set({ itemError: null }),
    },
    importPlan: (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.target;
      const file = input.files?.[0];
      // Lets the same file be chosen again, e.g. after fixing it.
      input.value = '';
      if (file && t0) actions.importPlan(t0.id, file);
    },
    copyMd: () => actions.copyMarkdown(mdText),
    downloadMd: () => actions.downloadMarkdown(mdFile, mdText),
    submitLog: () => {
      const text = ui.log.trim();
      if (!text || updating || !t0) return;
      actions.set({ logPage: pageShowingNewest(ui.logSort) });
      actions.submitLog(t0.id, text);
    },
    submitLabel: updating ? 'Session đang đọc nhật ký…' : 'Gửi cho session',
    submitStyle:
      'height:44px;padding:0 18px;border-radius:10px;border:0;font:inherit;font-size:14px;font-weight:600;cursor:pointer;' +
      (updating
        ? 'background:#262B36;color:#9CC2FF'
        : 'background:#5B9BFF;color:#0B0D11;box-shadow:0 10px 24px -12px rgba(91,155,255,0.8)'),
  };
}

export type TasksView = ReturnType<typeof buildTasksView>;

import { slugify } from './logs.js';

/** Kinds of group offered by "Tạo group" on design/prototype/Tasks.dc.html. */
export const GROUP_KINDS = ['Department', 'Mission', 'Cá nhân', 'Khác'] as const;
export type GroupKind = (typeof GROUP_KINDS)[number];

/** State of a task, a PDCA item or a "việc đơn": not started, in progress, finished. */
export const TASK_STATUSES = ['todo', 'active', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PLAN_TEMPLATES = ['purpose', 'problem'] as const;
export type PlanTemplate = (typeof PLAN_TEMPLATES)[number];

export const PDCA_PHASES = ['P', 'D', 'C', 'A'] as const;
export type PdcaPhase = (typeof PDCA_PHASES)[number];

export const PHASE_NAMES: Record<PdcaPhase, { name: string; vn: string }> = {
  P: { name: 'Plan', vn: 'Lập kế hoạch' },
  D: { name: 'Do', vn: 'Thực hiện' },
  C: { name: 'Check', vn: 'Đánh giá' },
  A: { name: 'Act', vn: 'Cải tiến' },
};

export const TEMPLATE_NAMES: Record<PlanTemplate, string> = {
  purpose: 'Purpose-driven',
  problem: 'Problem-driven',
};

/** One section of a plan's frame; `list` sections hold several lines. */
export interface FrameSection {
  key: string;
  label: string;
  list: boolean;
}

/** The four frame sections of each template, in display order. */
export const FRAME_SECTIONS: Record<PlanTemplate, readonly FrameSection[]> = {
  problem: [
    { key: 'problem', label: 'Vấn đề', list: false },
    { key: 'current', label: 'Hiện trạng (số liệu)', list: false },
    { key: 'causes', label: 'Nguyên nhân gốc', list: true },
    { key: 'target', label: 'Mục tiêu cải thiện', list: false },
  ],
  purpose: [
    { key: 'purpose', label: 'Mục đích (Why)', list: false },
    { key: 'beneficiary', label: 'Ai được lợi', list: false },
    { key: 'outcome', label: 'Kết quả mong muốn', list: false },
    { key: 'criteria', label: 'Tiêu chí thành công', list: false },
  ],
};

/** Shown in a frame section that has no content yet. */
export const FRAME_EMPTY_TEXT = 'Chưa có · nhập nhật ký để session đề xuất nội dung';

/** A bullet or a number at the start of a line: "- ", "* ", "• ", "+ ", "1. ", "1) ". */
const LINE_MARKER = /^(?:[-*•+]|\d{1,3}[.)])\s+/;

/** The ideas of a text, one per non-empty line, without a leading bullet or number. */
export function planLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim().replace(LINE_MARKER, '').trim())
    .filter(Boolean);
}

/** The ideas of a frame section, whether it is stored as a text or as a list. */
export function frameLines(value: string | string[] | undefined): string[] {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  return parts.flatMap(planLines);
}

/**
 * Whether a lone idea can be written as a plain line of the .md file: one that would read as a heading,
 * a quotation, a code fence, a list item or the "empty" text is written as a list item instead.
 */
function isPlainIdea(idea: string): boolean {
  return !/^(?:#|>|`{3}|~{3})/.test(idea) && !LINE_MARKER.test(idea) && idea !== FRAME_EMPTY_TEXT;
}

/**
 * Largest plan file "Nhập .md" takes, in characters (the browser checks bytes, which are never fewer). It
 * only guards the request: what the importer reads has its own limits, and the "Nhật ký" and "Lịch sử
 * phiên bản" of an export, which it ignores, can be long.
 */
export const PLAN_IMPORT_MAX_CHARS = 5_000_000;

/** Said when a file is over that size (the browser checks before sending, the server again). */
export const PLAN_IMPORT_TOO_LARGE =
  'File lớn hơn 5 MB nên không nhập được. Bản Xuất .md của một plan thường nhỏ hơn nhiều: kiểm tra lại đây có đúng file plan không.';

/** Longest PDCA item: what a proposal row can bring in, so it is also what "Nhập .md" reads and can be edited. */
export const PLAN_ITEM_MAX_CHARS = 3000;

/** Content of the frame sections by section key; a `list` section holds an array. */
export type PlanFields = Record<string, string | string[]>;

export interface PdcaItem {
  id: string;
  text: string;
  st: TaskStatus;
  /** Highlighted "MỚI": added or changed by the last approved proposal. */
  isNew: boolean;
}

export type Pdca = Record<PdcaPhase, PdcaItem[]>;

/** One entry of "Nhật ký hằng ngày". */
export interface PlanLogEntry {
  id: string;
  /** Local date the log was written, ISO `yyyy-mm-dd`. */
  date: string;
  text: string;
  /** Who turned the log into plan changes, e.g. "PLANNER · BẠN ĐÃ DUYỆT"; null while nothing was applied. */
  by: string | null;
  /** Plan changes applied from this log. */
  changes: string[];
}

/** One entry of "Lịch sử phiên bản". */
export interface PlanVersion {
  version: number;
  /** ISO timestamp. */
  at: string;
  who: string;
  label: string;
  /** Only the newest version can be undone, and only when it changed the plan's content. */
  canUndo: boolean;
}

/**
 * One line of a proposal. `add` puts a new item into a phase, `done` marks the item `refId` finished,
 * `frame` fills the frame section `refId` with `value`.
 */
export interface ProposalRow {
  rid: string;
  kind: 'add' | 'done' | 'frame';
  phase: PdcaPhase;
  text: string;
  include: boolean;
  refId: string | null;
  value: string | null;
}

/** A plan update waiting for the user's approval. */
export interface PlanProposal {
  id: string;
  /** Plan version the proposal was made from; the proposal is stale once the plan has moved on. */
  base: number;
  /** The daily log the proposal comes from; empty for a new-cycle proposal. */
  logText: string;
  rows: ProposalRow[];
  phaseTo: PdcaPhase | null;
  includePhase: boolean;
  /** "Mở chu kỳ mới": the rows become the Plan items of the next cycle. */
  newCycle: boolean;
  /** Name of the agent that made the proposal. */
  session: string;
}

/** What the user can change on a proposal before applying it. */
export interface ProposalDraft {
  rows: ProposalRow[];
  includePhase: boolean;
}

export interface TaskPlan {
  /** Chosen when the plan is created; never changes afterwards. */
  template: PlanTemplate;
  cycle: number;
  phase: PdcaPhase;
  version: number;
  /** Name of the Planner session of the task. */
  session: string;
  /** File of the plan in the `plan` logs folder. */
  file: string;
  fields: PlanFields;
  pdca: Pdca;
  /** Newest first. */
  logs: PlanLogEntry[];
  /** Newest first. */
  history: PlanVersion[];
  proposal: PlanProposal | null;
  /** True while the Planner agent is reading a daily log. */
  updating: boolean;
}

export interface TaskCheck {
  id: string;
  text: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  /** ISO `yyyy-mm-dd`; null when the task has no due date. */
  due: string | null;
  st: TaskStatus;
  note: string;
  checks: TaskCheck[];
  /** null for a "việc đơn". */
  plan: TaskPlan | null;
  /** ISO timestamp of the last change to the task or its plan. */
  updatedAt: string;
}

export interface TaskGroup {
  id: string;
  name: string;
  kind: GroupKind;
  color: string;
  tasks: Task[];
}

/** Everything the "Việc cá nhân & Plan" screen shows. */
export interface TasksBoard {
  /** Grows with every change; a client keeps the board with the highest value it has seen. */
  rev: number;
  groups: TaskGroup[];
}

/** Answer of a request that creates a group or a task. */
export interface TasksCreated {
  id: string;
  board: TasksBoard;
}

const two = (value: number): string => String(value).padStart(2, '0');

/** `2026-11-19` → `19/11` */
export function formatDayMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  return `${day}/${month}`;
}

/** ISO timestamp → local `19/11 21:05` */
export function formatDayMonthTime(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Due date as shown on the screen: `15/12`, or `—` when there is none. */
export function formatDue(due: string | null): string {
  return due ? formatDayMonth(due) : '—';
}

/** Cuts a text to `max` characters, ending with `…` when something was cut. */
export function shortText(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Share of finished PDCA items, 0–100. */
export function planProgress(pdca: Pdca): number {
  const all = PDCA_PHASES.flatMap((phase) => pdca[phase]);
  const done = all.filter((item) => item.st === 'done').length;
  return all.length ? Math.round((done * 100) / all.length) : 0;
}

/** Name of the file "Tải về máy (.md)" saves: `plan-<slug of the title>.md`. */
export function planExportName(title: string): string {
  return `plan-${slugify(title)}.md`;
}

/** The plan as markdown: what "Xuất .md" shows and what is written into the `plan` logs folder. */
export function planMarkdown(groupName: string, task: Task): string {
  const plan = task.plan;
  if (!plan) return '';
  const lines: string[] = [];
  lines.push(`# ${task.title}`);
  lines.push('');
  lines.push(
    `> Group: ${groupName} · Template: ${TEMPLATE_NAMES[plan.template]} + PDCA · Chu kỳ ${plan.cycle} · Pha: ${PHASE_NAMES[plan.phase].name} · Hạn: ${formatDue(task.due)} · Phiên bản v${plan.version}`,
  );
  lines.push('');
  for (const section of FRAME_SECTIONS[plan.template]) {
    const ideas = frameLines(plan.fields[section.key]);
    lines.push(`## ${section.label}`);
    if (!ideas.length) lines.push(FRAME_EMPTY_TEXT);
    else if (section.list) ideas.forEach((idea, index) => lines.push(`${index + 1}. ${idea}`));
    else if (ideas.length === 1 && isPlainIdea(ideas[0] ?? '')) lines.push(ideas[0] ?? '');
    else for (const idea of ideas) lines.push(`- ${idea}`);
    lines.push('');
  }
  lines.push(`## PDCA · Chu kỳ ${plan.cycle}`);
  for (const phase of PDCA_PHASES) {
    lines.push('');
    lines.push(`### ${PHASE_NAMES[phase].name} (${PHASE_NAMES[phase].vn})`);
    if (!plan.pdca[phase].length) lines.push('_Chưa có mục nào_');
    for (const item of plan.pdca[phase]) {
      lines.push(
        `- [${item.st === 'done' ? 'x' : ' '}] ${item.text}${item.st === 'active' ? ' _(đang làm)_' : ''}`,
      );
    }
  }
  lines.push('');
  lines.push('## Nhật ký');
  if (!plan.logs.length) lines.push('_Chưa có nhật ký_');
  for (const log of plan.logs) {
    const [first = '', ...rest] = log.text.split(/\r?\n/);
    lines.push(`- **${formatDayMonth(log.date)}** · ${first.trim()}`);
    // Further lines stay inside the list item, so they never read as a heading when the file is imported.
    for (const line of rest) if (line.trim()) lines.push(`  ${line.trim()}`);
    for (const change of log.changes) lines.push(`  - ${change}`);
  }
  lines.push('');
  lines.push('## Lịch sử phiên bản');
  for (const entry of plan.history) {
    lines.push(`- v${entry.version} · ${formatDayMonthTime(entry.at)} · ${entry.who} · ${entry.label}`);
  }
  return lines.join('\n');
}

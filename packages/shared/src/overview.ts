import type { JiraPriority } from './jira.js';
import type { PullRequest } from './prs.js';

/** State of a piece of work as the Overview colours it. */
export type WorkStatus = 'running' | 'waiting' | 'done' | 'failed' | 'idle' | 'you';

/** One card of "Phase đang chạy". */
export interface OverviewPhase {
  /** e.g. `PROJ-142 · Develop` */
  name: string;
  /** e.g. `Sonnet 5.5 · sub-task của PROJ-140` */
  model: string;
  task: string;
  title: string;
  status: WorkStatus;
  /** 0–100 */
  progress: number;
  step: string;
  /** The card waits for the user's confirmation of an AIDD handoff (not for the review of a result). */
  handoff: boolean;
  time: string;
  cost: string;
  ctx: string;
}

export type TimelineKind = 'meet' | 'focus' | 'agent' | 'deadline';

export interface OverviewTimelineItem {
  /** ISO timestamp the item starts at; decides order and whether it is in the past. */
  at: string;
  /** ISO timestamp the item ends at; null for a moment in time. */
  until: string | null;
  title: string;
  meta: string;
  kind: TimelineKind;
  action: OverviewAction | null;
}

/** A button on the Overview: opens a link, asks the assistant something, or shows prepared notes. */
export interface OverviewAction {
  label: string;
  /** App path (`/agents`) or external URL. */
  link?: string;
  /** Text sent to the assistant instead of following a link. */
  ask?: string;
  /** Prepared text shown as an assistant message, without asking Claude. */
  show?: string;
}

/** What is known about the work on a ticket, from the agent runs. */
export interface TicketWork {
  status: WorkStatus;
  /** e.g. `Team Lead ✓ · 1 chờ bạn · 1 lỗi`, `Develop · đang chạy` */
  text: string;
}

export interface OverviewSubtask {
  key: string;
  title: string;
  status: WorkStatus;
  text: string;
}

export interface OverviewTicket {
  key: string;
  title: string;
  type: string;
  priority: JiraPriority;
  status: WorkStatus;
  text: string;
  subtasks: OverviewSubtask[];
}

export interface OverviewJiraColumn {
  /** Jira status name in capitals, e.g. `IN PROGRESS`. */
  name: string;
  tickets: OverviewTicket[];
}

export type AttentionKind = 'approve' | 'error' | 'meet' | 'jira';

export interface OverviewAttention {
  /**
   * Names the occurrence, not just its subject (e.g. `error:<run>:<phase>:<end>`, `jira:PROJ-1:<date>`),
   * so an item the user closed comes back only when the same thing happens again.
   */
  id: string;
  kind: AttentionKind;
  /** e.g. `3 phút trước`, `sau 15 phút`, `hôm nay` */
  when: string;
  title: string;
  action: OverviewAction;
}

export interface OverviewTodo {
  text: string;
  tag: string;
  done: boolean;
  /** Shown in red: due soon. */
  hot: boolean;
}

/** A session the assistant proposes to start for a ticket. */
export interface AgentDispatch {
  ticket: string;
  repo: string;
  branch: string;
  /** `HH:mm`, or null to start right away. */
  startAt: string | null;
  /** Why that time, e.g. `sau Sprint Review`. */
  note: string;
  steps: string[];
  /** proposed → confirmed (waiting for its start time) → started; or cancelled. */
  state: 'proposed' | 'confirmed' | 'started' | 'cancelled';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  dispatch: AgentDispatch | null;
  /** True while the assistant is still working on its answer. */
  pending: boolean;
}

export interface OverviewKpis {
  jiraOpen: number;
  jiraSubtasks: number;
  jiraDueToday: number;
  meetingsToday: number;
  /** e.g. `Sprint Review 10:30` */
  nextMeeting: string | null;
  runningPhases: number;
  waitingConfirm: number;
  personalTasks: number;
  groups: number;
  /** e.g. `1 việc hạn 21/11` */
  nearestDue: string | null;
  doneToday: number;
  doneByAgent: number;
  doneByYou: number;
}

export interface Overview {
  kpis: OverviewKpis;
  phases: OverviewPhase[];
  timeline: OverviewTimelineItem[];
  jira: { columns: OverviewJiraColumn[]; sprint: string | null };
  prs: PullRequest[];
  attention: OverviewAttention[];
  todos: OverviewTodo[];
  assistant: { messages: AssistantMessage[]; chips: string[] };
  unread: number;
}

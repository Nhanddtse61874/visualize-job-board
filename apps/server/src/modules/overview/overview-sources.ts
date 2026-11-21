import type {
  OverviewAction,
  OverviewAttention,
  OverviewPhase,
  OverviewTimelineItem,
  OverviewTodo,
  TicketWork,
} from '@dev-cockpit/shared';

export interface OverviewMeeting {
  id: string;
  title: string;
  /** ISO timestamps. */
  start: string;
  end: string;
  people: number;
  joinUrl: string | null;
  /** Replaces the "N người" part of the timeline line, e.g. a note about prepared material. */
  note?: string;
  /** A button on the timeline item, other than joining the meeting. */
  action?: OverviewAction;
}

export interface OverviewTaskCounts {
  /** Personal tasks that are not finished. */
  open: number;
  groups: number;
  /** e.g. `1 việc hạn 21/11`; null when nothing is due. */
  nearestDue: string | null;
  doneToday: number;
}

/**
 * What the Overview needs from the modules that own the data. Each module adapts its service to
 * the part it provides; parts nobody provides yet are simply empty.
 */
export interface OverviewSources {
  /** "Phase đang chạy" cards (agent-runs). */
  phases(): OverviewPhase[];
  /** What agents are doing on each ticket, by ticket key (agent-runs). */
  ticketWork(): Map<string, TicketWork>;
  /** Today's agent events for the timeline (agent-runs). */
  agentTimeline(): OverviewTimelineItem[];
  /** Phases waiting for the user or failed (agent-runs). */
  agentAttention(): OverviewAttention[];
  /** Pieces of work agents finished today (agent-runs). */
  doneByAgentToday(): number;
  /** Today's meetings (meetings). */
  meetingsToday(): OverviewMeeting[];
  /** The personal to-do list (tasks-plan). */
  todos(): OverviewTodo[];
  taskCounts(): OverviewTaskCounts;
  /** Replaces the deadlines derived from Jira due dates; only the sample data of demo mode uses it. */
  deadlines?: () => OverviewTimelineItem[];
  /** Adds a plain task; null when the tasks module is not available. */
  addTask: ((text: string) => void) | null;
}

export const EMPTY_SOURCES: OverviewSources = {
  phases: () => [],
  ticketWork: () => new Map(),
  agentTimeline: () => [],
  agentAttention: () => [],
  doneByAgentToday: () => 0,
  meetingsToday: () => [],
  todos: () => [],
  taskCounts: () => ({ open: 0, groups: 0, nearestDue: null, doneToday: 0 }),
  addTask: null,
};

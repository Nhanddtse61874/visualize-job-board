/** Data of the screen "Agent & phase" (design/prototype/Agents.dc.html) and of its later consumers. */

/** Plugin name of the dashboard's own agents (Supervisor, Scribe, Planner, Assistant). */
export const OWN_PLUGIN = 'dev-cockpit';

/**
 * `waiting`: the agent stopped and its result waits for the user: their review on the dashboard (last
 * phase, a single-session run, a proposal of the Planner or Supervisor), or AIDD's confirmation in the
 * session (`handoffs[i].st === 'waiting'`).
 */
export type PhaseState = 'done' | 'waiting' | 'running' | 'failed' | 'pending' | 'skipped';
export type HandoffState = 'done' | 'waiting' | 'pending' | 'skip';
/** State of a whole run, worst first: waiting for the user, failed, running, not started, done. */
export type RunState = 'waiting' | 'failed' | 'running' | 'pending' | 'done';

/** An agent as the screen draws it. */
export interface AgentRole {
  /** `lead`, `design`, `dev`, `qa`, `supervisor`, `scribe`, `planner`, `assistant`, or a slug of the agent name. */
  id: string;
  name: string;
  model: string;
  /** `#RRGGBB` */
  color: string;
  /** SVG path of the icon. */
  icon: string;
  /** What the agent does, phrased to follow "để …". */
  task: string;
}

/** One phase of a run: one agent working in one Claude Code session. */
export interface AgentPhase {
  role: AgentRole;
  st: PhaseState;
  /** ISO timestamp; null before the phase starts. */
  startedAt: string | null;
  durationMs: number | null;
  tokens: number | null;
  /** Estimate. */
  costUsd: number | null;
  /** 0–100; null or 0 when unknown. */
  contextPercent: number | null;
  /** How many times the phase ran; re-runs reuse the same session. */
  rounds: number;
  /** What the phase hands over: file names, pull requests. */
  out: string[];
  /** Why the phase failed, when the session says so. */
  error: string | null;
  /** Claude Code session of the phase; null when there is none to open. */
  sessionId: string | null;
  /**
   * ISO timestamp at which the phase became settled: when it stopped, or later when the user approved its
   * result or closed the session. Null when unknown (the dashboard's own runs, demo data).
   */
  settledAt: string | null;
}

/** Handoff between phase `i` and phase `i + 1` of a run. */
export interface AgentHandoff {
  st: HandoffState;
  /** ISO timestamp of the handoff. */
  at: string | null;
  files: string[];
}

/** A later phase sent the work back to an earlier one. Indexes point into `phases`. */
export interface AgentLoop {
  from: number;
  to: number;
  /** ISO timestamp. */
  at: string | null;
  note: string;
}

export interface AgentRun {
  id: string;
  /** Team Lead run on a ticket that was split into sub-tasks. */
  lead: boolean;
  /** Sub-tasks of a lead run that the user does by hand. */
  manual: number;
  team: string;
  plugin: string;
  /** Key of the parent ticket for a sub-task run. */
  parent: string | null;
  /** Ticket key, or `GRADE` / `LOG` / `PLAN` / `ASSIST` for the dashboard's own agents. */
  key: string;
  /** The piece of work the session is named after when it is not the key. */
  job: string | null;
  title: string;
  /** Story, Sub-task, Bug, Task, Grade, Log, Plan, Assist. */
  type: string;
  /** Local date of the run, ISO `yyyy-mm-dd`. */
  date: string;
  /** Text of the END node, e.g. `PR #221 · CI đang chạy`. */
  end: string;
  /** ISO timestamp at which a lead run finished. */
  doneAt: string | null;
  loops: AgentLoop[];
  phases: AgentPhase[];
  /** `phases.length - 1` entries; empty for single-phase runs. */
  handoffs: AgentHandoff[];
}

export interface AgentRunsSummary {
  /** Runs that are running, waiting for the user or failed. */
  openRuns: number;
  /** The number next to "Agent & phase" in the navigation. */
  runningPhases: number;
  /** Phases whose result waits for the user. */
  waitingPhases: number;
  failedPhases: number;
}

/** A phase that is running, waiting for the user or failed: one card of "Phase đang chạy" on Overview. */
export interface ActivePhase {
  runId: string;
  /** Session name, e.g. `PROJ-142 · Develop`. */
  session: string;
  key: string;
  title: string;
  parent: string | null;
  agent: string;
  model: string;
  status: 'running' | 'waiting' | 'failed';
  /** 0-based position of the phase in its run, and the number of phases. */
  phaseIndex: number;
  phaseCount: number;
  /** Agent that receives the handoff when AIDD waits for the user's confirmation; null when the user's review is awaited. */
  next: string | null;
  error: string | null;
  durationMs: number | null;
  costUsd: number | null;
  contextPercent: number | null;
  sessionId: string | null;
}

/** What the agents are doing on one ticket, for the Jira board of Overview. */
export interface TicketAgentStatus {
  key: string;
  parent: string | null;
  status: RunState;
  /** e.g. `Develop · đang chạy`, `Chờ xác nhận bàn giao → Develop`, `Hoàn tất`, `Chưa bắt đầu`. */
  label: string;
  /** Text of the END node of the run. */
  end: string;
  /** For a ticket with sub-task runs: how many of them are in each state. */
  subtasks: Record<RunState, number> | null;
}

export interface AgentRunsOverview {
  /** In display order. */
  runs: AgentRun[];
  /** Every agent the dashboard knows: the teams' plugin agents, then its own four. */
  roster: AgentRole[];
  today: { tokens: number; costUsd: number };
  summary: AgentRunsSummary;
  active: ActivePhase[];
  tickets: TicketAgentStatus[];
}

/** Something the notification rules react to. */
export interface PhaseNotice {
  /**
   * `done`: a phase finished and needs nothing from the user · `review`: a phase finished and its result waits for
   * the user's review · `waiting`: AIDD waits for the user's confirmation · `failed`: a phase failed.
   */
  kind: 'done' | 'review' | 'waiting' | 'failed';
  runId: string;
  key: string;
  title: string;
  agent: string;
  /** Session name, e.g. `PROJ-147 · Design`. */
  session: string;
  /** Handoff files of the phase. */
  files: string[];
  /** Agent of the next phase, when there is one. */
  next: string | null;
  error: string | null;
}

export const PHASE_STATE_LABELS: Record<PhaseState, string> = {
  done: 'Hoàn tất',
  running: 'Đang chạy',
  waiting: 'Chờ bạn',
  failed: 'Lỗi',
  pending: 'Chưa tới',
  skipped: 'Bỏ qua',
};

/** Label of a run none of whose phases has started. */
export const NOT_STARTED_LABEL = 'Chưa bắt đầu';

export function runStateOf(run: Pick<AgentRun, 'phases' | 'handoffs'>): RunState {
  if (
    run.handoffs.some((handoff) => handoff.st === 'waiting') ||
    run.phases.some((phase) => phase.st === 'waiting')
  )
    return 'waiting';
  if (run.phases.some((phase) => phase.st === 'failed')) return 'failed';
  if (run.phases.some((phase) => phase.st === 'running')) return 'running';
  if (run.phases.every((phase) => phase.st === 'done' || phase.st === 'skipped')) return 'done';
  return 'pending';
}

/** The status column of the run list: where the run stands right now. */
export function currentPhaseLabel(run: Pick<AgentRun, 'phases' | 'handoffs'>): string {
  const state = runStateOf(run);
  if (state === 'done') return 'Hoàn tất';
  if (state === 'waiting') {
    const index = run.handoffs.findIndex((handoff) => handoff.st === 'waiting');
    if (index >= 0) return `Chờ xác nhận bàn giao → ${run.phases[index + 1]?.role.name ?? 'END'}`;
    const waiting = run.phases.find((candidate) => candidate.st === 'waiting');
    return `${waiting?.role.name ?? 'Agent'} xong · chờ bạn duyệt`;
  }
  const phase = run.phases.find((candidate) => candidate.st === 'running' || candidate.st === 'failed');
  if (phase) return `${phase.role.name} · ${PHASE_STATE_LABELS[phase.st].toLowerCase()}`;
  // Nothing is running, but a phase finished and the next one has not started: say where the run stopped.
  const finished = run.phases.filter((candidate) => candidate.st === 'done').at(-1);
  return finished ? `${finished.role.name} · ${PHASE_STATE_LABELS.done.toLowerCase()}` : NOT_STARTED_LABEL;
}

export function summarizeRuns(runs: readonly AgentRun[]): AgentRunsSummary {
  const summary: AgentRunsSummary = { openRuns: 0, runningPhases: 0, waitingPhases: 0, failedPhases: 0 };
  for (const run of runs) {
    const state = runStateOf(run);
    if (state === 'running' || state === 'waiting' || state === 'failed') summary.openRuns++;
    for (const phase of run.phases) {
      if (phase.st === 'running') summary.runningPhases++;
      if (phase.st === 'waiting') summary.waitingPhases++;
      if (phase.st === 'failed') summary.failedPhases++;
    }
  }
  return summary;
}

/** Name of the session of a phase: `<công việc> · <agent>`. */
export function sessionNameOf(run: Pick<AgentRun, 'job' | 'key'>, role: Pick<AgentRole, 'name'>): string {
  return `${run.job || run.key} · ${role.name}`;
}

const MINUTE_MS = 60_000;

/** "18m", "1h05m"; a started phase never shows less than "1m". */
export function formatPhaseDuration(durationMs: number | null): string {
  if (durationMs === null) return '—';
  const minutes = Math.max(1, Math.round(durationMs / MINUTE_MS));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}m`;
}

/** "412k", "2.41M". */
export function formatTokenCount(tokens: number | null): string {
  if (tokens === null) return '—';
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}k`;
  return String(tokens);
}

/** "$3.84" */
export function formatUsd(costUsd: number | null): string {
  return costUsd === null ? '—' : `$${costUsd.toFixed(2)}`;
}

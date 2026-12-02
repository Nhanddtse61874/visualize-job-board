import {
  toIsoDate,
  type AgentRun,
  type BoardPhase,
  type BoardRun,
  type BoardScope,
  type BoardTicket,
  type JiraBoard,
  type JiraIssue,
  type TicketWork,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import { OWN_TYPES } from '../agent-runs/agent-runs-adapters.js';

/** What the Jira screen is built from. The real one joins `jira` and `agent-runs`; demo mode serves the design. */
export interface JiraBoardSources {
  /** The user's tickets and their sub-tasks, including the ones finished in the last 14 days. */
  mine(): JiraIssue[];
  /** Every ticket of the configured projects; null when none is configured. */
  project(): Promise<JiraIssue[] | null>;
  projects(): string[];
  /** Agent state per ticket key, as on the Overview board. */
  work(): Map<string, TicketWork>;
  /** Agent runs per ticket key, newest first (`boardRunsByTicket`). */
  runs(): Map<string, BoardRun[]>;
  /** ISO timestamp of the last Jira read. */
  syncedAt(): string | null;
}

const RECENT = '(statusCategory != Done OR resolved >= -14d)';
const MINE_JQL = `assignee = currentUser() AND ${RECENT}`;

/** A ticket nobody has given to an agent yet: the wording of the Overview board. */
function defaultWork(issue: JiraIssue): TicketWork {
  if (issue.statusCategory === 'done') return { status: 'done', text: 'Xong' };
  if (issue.type === 'Sub-task')
    return issue.mine ? { status: 'you', text: 'Bạn làm' } : { status: 'idle', text: 'Chưa chạy' };
  return { status: 'idle', text: 'Chưa chạy agent' };
}

function boardPhase(run: AgentRun, index: number): BoardPhase {
  const phase = run.phases[index];
  // A phase waiting for the user (to review its result, or for AIDD's confirmation to hand over) is "Chờ bạn".
  const waiting = phase?.st === 'waiting' || (phase?.st === 'done' && run.handoffs[index]?.st === 'waiting');
  const state = waiting ? 'waiting' : phase?.st === 'skipped' || !phase ? 'pending' : phase.st;
  return {
    name: phase?.role.name ?? '',
    model: phase?.role.model ?? '',
    state,
    durationMs: phase?.durationMs ?? null,
    tokens: phase?.tokens ?? null,
    costUsd: phase?.costUsd ?? null,
    error: phase?.error ?? null,
    sessionId: phase?.sessionId ?? null,
  };
}

/** Agent runs on tickets, by ticket key, newest first. The dashboard's own agents are left out. */
export function boardRunsByTicket(runs: AgentRun[]): Map<string, BoardRun[]> {
  const startOf = (run: AgentRun): string => run.phases.find((phase) => phase.startedAt)?.startedAt ?? '';
  const sorted = runs
    .filter((run) => !OWN_TYPES.has(run.type))
    .sort((a, b) => b.date.localeCompare(a.date) || startOf(b).localeCompare(startOf(a)));
  const byKey = new Map<string, BoardRun[]>();
  for (const run of sorted) {
    const entry: BoardRun = {
      id: run.id,
      date: run.date,
      phases: run.phases.map((_, index) => boardPhase(run, index)),
    };
    byKey.set(run.key, [...(byKey.get(run.key) ?? []), entry]);
  }
  return byKey;
}

/** The Jira screen: tickets of the chosen scope with their agent state and runs. Filters run in the browser. */
export class JiraBoardService {
  constructor(
    private readonly sources: JiraBoardSources,
    private readonly clock: Clock,
  ) {}

  async get(scope: BoardScope): Promise<JiraBoard> {
    const projects = this.sources.projects();
    const mine = this.sources.mine();
    let issues = mine;
    let jql = MINE_JQL;
    if (scope === 'project') {
      jql = projects.length ? `project in (${projects.join(', ')}) AND ${RECENT}` : '';
      const mineKeys = new Set(mine.filter((issue) => issue.mine).map((issue) => issue.key));
      const ownVersion = new Map(mine.map((issue) => [issue.key, issue]));
      issues = ((await this.sources.project()) ?? []).map((issue) => ({
        ...issue,
        assignee: issue.assignee ?? ownVersion.get(issue.key)?.assignee ?? null,
        mine: issue.mine || mineKeys.has(issue.key),
      }));
    }

    const work = this.sources.work();
    const runs = this.sources.runs();
    const first = issues[0]?.url ?? mine[0]?.url;
    const origin = first ? new URL(first).origin : null;
    return {
      scope,
      projects,
      site: origin ? new URL(origin).host : '',
      jql,
      searchUrl: origin && jql ? `${origin}/issues/?jql=${encodeURIComponent(jql)}` : null,
      today: toIsoDate(this.clock.now()),
      syncedAt: this.sources.syncedAt(),
      tickets: issues.map((issue): BoardTicket => ({
        ...issue,
        assignee: issue.assignee ?? null,
        work: work.get(issue.key) ?? defaultWork(issue),
        runs: runs.get(issue.key) ?? [],
      })),
    };
  }
}

/** Data of the Jira screen (design/prototype/Jira.dc.html). */
import type { JiraIssue } from './jira.js';
import type { TicketWork } from './overview.js';

/** "Của tôi": the user's tickets and their sub-tasks · "Cả project": every ticket of the configured projects. */
export type BoardScope = 'mine' | 'project';

/** A phase as the pipeline draws it; `waiting` is a finished phase whose handoff waits for the user. */
export type BoardPhaseState = 'done' | 'running' | 'waiting' | 'failed' | 'pending';

export interface BoardPhase {
  /** Agent name, e.g. `Design`, `Claude Code`. */
  name: string;
  model: string;
  state: BoardPhaseState;
  durationMs: number | null;
  tokens: number | null;
  /** Estimate. */
  costUsd: number | null;
  error: string | null;
  /** Claude Code session to open; null when there is none. */
  sessionId: string | null;
}

/** One agent run on a ticket. */
export interface BoardRun {
  id: string;
  /** Local date of the run, ISO `yyyy-mm-dd`. */
  date: string;
  phases: BoardPhase[];
}

export interface BoardTicket extends JiraIssue {
  assignee: string | null;
  /** Agent state of the ticket, as on the Overview board. */
  work: TicketWork;
  /** Newest first. */
  runs: BoardRun[];
}

export interface JiraBoard {
  scope: BoardScope;
  /** Project keys of "Cả project"; empty when `JIRA_PROJECT_URLS` is not set. */
  projects: string[];
  /** e.g. `acme.atlassian.net`; empty before the first read. */
  site: string;
  /** The search the list comes from, shown in the header. */
  jql: string;
  /** Opens that search in Jira; null before the first read. */
  searchUrl: string | null;
  /** Local date of the server, ISO `yyyy-mm-dd` (fixed in demo mode). */
  today: string;
  /** ISO timestamp of the last Jira read. */
  syncedAt: string | null;
  tickets: BoardTicket[];
}

export interface JiraDescription {
  key: string;
  description: string | null;
}

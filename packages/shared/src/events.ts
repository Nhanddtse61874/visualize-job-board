import type { AgentRunsOverview, PhaseNotice } from './agent-runs.js';
import type { GradeState } from './grade.js';
import type { IntegrationStatus } from './integrations.js';
import type { JiraIssue } from './jira.js';
import type { LogsOverview } from './logs.js';
import type { PullRequest } from './prs.js';
import type { NotificationsState } from './notifications.js';
import type { Meeting, MeetingsOverview } from './meetings.js';
import type { OwnRun } from './runs.js';
import type { SessionInfo } from './sessions.js';
import type { Settings } from './settings.js';
import type { StorageInfo } from './storage.js';
import type { TasksBoard } from './tasks.js';
import type { Team } from './teams.js';

/** Payload of every realtime event, keyed by event type. Modules extend this map. */
export interface ServerEventPayloads {
  'settings.changed': Settings;
  'sync.changed': SyncStatus[];
  'storage.changed': StorageInfo;
  'teams.changed': Team[];
  'integrations.changed': IntegrationStatus[];
  'logs.changed': LogsOverview;
  'own-runs.changed': OwnRun[];
  'prs.changed': PullRequest[];
  'jira.changed': JiraIssue[];
  'notifications.changed': NotificationsState;
  /** Something the Overview shows changed; the screen reloads its data. */
  'overview.changed': { at: string };
  'tasks.changed': TasksBoard;
  'sessions.changed': SessionInfo[];
  'agent-runs.changed': AgentRunsOverview;
  'agent-runs.notice': PhaseNotice;
  'meetings.changed': MeetingsOverview;
  /** A meeting starts within the next 10 minutes. Sent once per meeting. */
  'meetings.starting': Meeting;
  /** A meeting is over (or its automatic fetch failed) and its transcript must be uploaded by hand. */
  'meetings.transcript-needed': Meeting;
  'grade.changed': GradeState;
}

export type ServerEventType = keyof ServerEventPayloads;

export type ServerEvent = {
  [T in ServerEventType]: { type: T; payload: ServerEventPayloads[T]; at: string };
}[ServerEventType];

/** Last synchronisation of one data source, shown at the bottom of the navigation on Overview. */
export interface SyncStatus {
  id: string;
  label: string;
  /** ISO timestamp of the last successful sync; null when it has never synced. */
  lastSyncAt: string | null;
  /** Realtime sources (e.g. Claude hooks) show "realtime" instead of a relative time. */
  realtime: boolean;
}

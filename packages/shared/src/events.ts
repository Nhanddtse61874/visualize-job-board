import type { Settings } from './settings.js';

/** Payload of every realtime event, keyed by event type. Modules extend this map. */
export interface ServerEventPayloads {
  'settings.changed': Settings;
  'sync.changed': SyncStatus[];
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

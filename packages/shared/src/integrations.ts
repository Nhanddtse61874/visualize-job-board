import type { ToggleId } from './settings.js';

/**
 * Connection state of a data source.
 * - `ok`: working.
 * - `unconfigured`: switched on but missing configuration or a sign-in.
 * - `error`: configured but the last attempt failed.
 */
export type IntegrationState = 'ok' | 'unconfigured' | 'error';

export interface IntegrationStatus {
  id: ToggleId;
  state: IntegrationState;
  /** Short reason shown next to the source when it is not `ok`. */
  detail?: string;
}

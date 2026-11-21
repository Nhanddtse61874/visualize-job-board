import type { SyncStatus } from '@dev-cockpit/shared';
import type { EventBus } from './event-bus.js';

/** Order of the sources in the footer of the design: Jira, Teams, Claude hooks. Others follow. */
const DISPLAY_ORDER = ['jira', 'cal', 'hooks'];
const rank = (id: string): number => {
  const index = DISPLAY_ORDER.indexOf(id);
  return index < 0 ? DISPLAY_ORDER.length : index;
};

/** Shared ledger where each data source reports its last synchronisation. */
export class SyncStatusRegistry {
  private readonly sources = new Map<string, SyncStatus>();

  constructor(private readonly bus: EventBus) {}

  /** Declares a source. Calling it again keeps the last sync time. */
  register(id: string, label: string, options: { realtime?: boolean } = {}): void {
    const existing = this.sources.get(id);
    this.sources.set(id, {
      id,
      label,
      lastSyncAt: existing?.lastSyncAt ?? null,
      realtime: options.realtime ?? false,
    });
  }

  /** Records a successful sync of a registered source. */
  report(id: string, at: Date = new Date()): void {
    const source = this.sources.get(id);
    if (!source) throw new Error(`Unknown sync source: ${id}`);
    this.sources.set(id, { ...source, lastSyncAt: at.toISOString() });
    this.bus.publish('sync.changed', this.list());
  }

  unregister(id: string): void {
    if (this.sources.delete(id)) this.bus.publish('sync.changed', this.list());
  }

  list(): SyncStatus[] {
    return [...this.sources.values()].sort((a, b) => rank(a.id) - rank(b.id));
  }
}

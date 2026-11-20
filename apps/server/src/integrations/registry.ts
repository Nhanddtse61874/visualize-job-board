import type { IntegrationStatus, ToggleId } from '@dev-cockpit/shared';
import type { EventBus } from '../realtime/event-bus.js';

/** Where each data source reports whether it is connected. Sources that never report are not listed. */
export class IntegrationRegistry {
  private readonly statuses = new Map<ToggleId, IntegrationStatus>();

  constructor(private readonly bus: EventBus) {}

  report(status: IntegrationStatus): void {
    const previous = this.statuses.get(status.id);
    if (previous && previous.state === status.state && previous.detail === status.detail) return;
    this.statuses.set(status.id, status);
    this.bus.publish('integrations.changed', this.list());
  }

  list(): IntegrationStatus[] {
    return [...this.statuses.values()];
  }
}

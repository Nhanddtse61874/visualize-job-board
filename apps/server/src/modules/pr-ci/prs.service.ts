import type { PullRequest } from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { KvRepo } from '../../db/kv.repo.js';
import type { IntegrationRegistry } from '../../integrations/registry.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SettingsService } from '../settings/settings.service.js';
import { PrSourceError, type PrSource } from './pr-source.js';

const KV_KEY = 'prs';

/** Pull requests and their CI state. The list is cached so the screen has data between polls and after a restart. */
export class PrsService {
  constructor(
    private readonly source: PrSource | null,
    private readonly kv: KvRepo,
    private readonly bus: EventBus,
    private readonly settings: SettingsService,
    private readonly integrations: IntegrationRegistry,
    private readonly clock: Clock,
  ) {}

  list(): PullRequest[] {
    return (this.kv.read(KV_KEY) as PullRequest[] | undefined) ?? [];
  }

  /** Replaces the cached list; used for the sample data of demo mode. */
  replace(prs: PullRequest[]): void {
    this.kv.write(KV_KEY, prs);
    this.bus.publish('prs.changed', prs);
  }

  /** Reads the pull requests again from the source. Does nothing while "PR & CI" is switched off. */
  async refresh(): Promise<PullRequest[]> {
    if (!this.source || !this.settings.getAll().on.git) return this.list();
    try {
      const prs = await this.source.list(this.clock.now());
      this.integrations.report({ id: 'git', state: 'ok' });
      this.replace(prs);
      return prs;
    } catch (error) {
      const known = error instanceof PrSourceError;
      this.integrations.report({
        id: 'git',
        state: known ? error.state : 'error',
        detail: known ? error.message : 'Không đọc được PR từ GitHub',
      });
      return this.list();
    }
  }
}

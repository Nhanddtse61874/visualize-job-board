import type { JiraIssue } from '@dev-cockpit/shared';
import type { KvRepo } from '../../db/kv.repo.js';
import type { IntegrationRegistry } from '../../integrations/registry.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SyncStatusRegistry } from '../../realtime/sync-status.js';
import type { SettingsService } from '../settings/settings.service.js';
import { JiraSourceError, type JiraSource } from './jira-source.js';

const KV_ISSUES = 'jira';
const KV_PROMPTED = 'jira.sign-in-offered';
const SYNC_ID = 'jira';

/** The user's Jira tickets. The list is cached so the screen has data between polls and after a restart. */
export class JiraService {
  constructor(
    private readonly source: JiraSource | null,
    private readonly kv: KvRepo,
    private readonly bus: EventBus,
    private readonly settings: SettingsService,
    private readonly integrations: IntegrationRegistry,
    private readonly sync: SyncStatusRegistry,
  ) {
    this.sync.register(SYNC_ID, 'Jira');
  }

  list(): JiraIssue[] {
    return (this.kv.read(KV_ISSUES) as JiraIssue[] | undefined) ?? [];
  }

  /** Replaces the cached list; used for the sample data of demo mode. */
  replace(issues: JiraIssue[], syncedAt: Date): void {
    this.kv.write(KV_ISSUES, issues);
    this.sync.report(SYNC_ID, syncedAt);
    this.bus.publish('jira.changed', issues);
  }

  /**
   * Reads the tickets again. Does nothing while Jira is switched off.
   * `interactive` lets the source open the browser when the user has to sign in.
   */
  async refresh(options: { interactive?: boolean } = {}): Promise<JiraIssue[]> {
    // A click on "Đồng bộ ngay" while a poll is running waits for that poll instead of starting another.
    this.inflight ??= this.read(options.interactive ?? false).finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private inflight: Promise<JiraIssue[]> | null = null;

  private async read(interactive: boolean): Promise<JiraIssue[]> {
    if (!this.source || !this.settings.getAll().on.jira) return this.list();
    try {
      const issues = await this.source.listMyIssues({ interactive });
      this.integrations.report({ id: 'jira', state: 'ok' });
      this.replace(issues, new Date());
      return issues;
    } catch (error) {
      const known = error instanceof JiraSourceError;
      this.integrations.report({
        id: 'jira',
        state: known ? error.state : 'error',
        detail: known ? error.message : 'Không đọc được ticket từ Jira',
      });
      return this.list();
    }
  }

  /**
   * The first refresh after installation may open the sign-in page on its own; later ones only
   * when the user switches Jira on. Returns whether this call is that first time.
   */
  takeFirstSignInOffer(): boolean {
    if (this.kv.read(KV_PROMPTED)) return false;
    this.kv.write(KV_PROMPTED, true);
    return true;
  }
}

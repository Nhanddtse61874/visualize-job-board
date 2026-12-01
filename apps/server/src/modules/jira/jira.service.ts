import { toIsoDate, type JiraIssue } from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { KvRepo } from '../../db/kv.repo.js';
import type { IntegrationRegistry } from '../../integrations/registry.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SyncStatusRegistry } from '../../realtime/sync-status.js';
import type { SettingsService } from '../settings/settings.service.js';
import { ISSUE_KEY, JiraSourceError, type JiraSource } from './jira-source.js';

const PROJECT_TTL_MS = 2 * 60_000;
const DESCRIPTION_TTL_MS = 10 * 60_000;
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
    private readonly clock: Clock,
    private readonly projectKeys: string[] = [],
  ) {
    this.sync.register(SYNC_ID, 'Jira');
  }

  /**
   * The user's open tickets, the ones finished today, and their sub-tasks: what the Overview,
   * notifications and agents work from. Tickets finished earlier are left out.
   */
  list(): JiraIssue[] {
    const all = this.listRecent();
    const today = toIsoDate(this.clock.now());
    const finishedBefore = (issue: JiraIssue): boolean =>
      issue.statusCategory === 'done' &&
      issue.resolvedAt !== null &&
      toIsoDate(new Date(issue.resolvedAt)) < today;
    const keys = new Set(all.map((issue) => issue.key));
    const isChild = (issue: JiraIssue): boolean => issue.parentKey !== null && keys.has(issue.parentKey);
    const kept = new Set(
      all.filter((issue) => !isChild(issue) && !finishedBefore(issue)).map((issue) => issue.key),
    );
    return all.filter((issue) =>
      isChild(issue)
        ? kept.has(issue.parentKey ?? '') || (issue.mine && !finishedBefore(issue))
        : !finishedBefore(issue),
    );
  }

  /** Everything read, including tickets finished in the last 14 days: the Jira screen. */
  listRecent(): JiraIssue[] {
    return (this.kv.read(KV_ISSUES) as JiraIssue[] | undefined) ?? [];
  }

  /** Project keys of "Cả project"; empty when `JIRA_PROJECT_URLS` is not set. */
  get projects(): string[] {
    return this.projectKeys;
  }

  /**
   * Every open or recently finished ticket of the configured projects, read on demand and kept for
   * two minutes. Null when no project is configured; the last list when Jira cannot be read.
   */
  async projectIssues(): Promise<JiraIssue[] | null> {
    if (this.projectKeys.length === 0) return null;
    const { source } = this;
    const now = this.clock.now().getTime();
    if (this.projectCache && now - this.projectCache.at < PROJECT_TTL_MS) return this.projectCache.issues;
    if (!source?.listProjectIssues || !this.settings.getAll().on.jira) return this.projectCache?.issues ?? [];
    // Reads that arrive while one is running (several tabs, polling, aborted and repeated requests) share it.
    const scope = this.projectKeys.join(',');
    const running = this.projectReads.get(scope);
    if (running) return running;
    const read = (async (): Promise<JiraIssue[]> => {
      try {
        const issues = await source.listProjectIssues?.(this.projectKeys, { interactive: false });
        this.projectCache = { at: now, issues: issues ?? [] };
        return issues ?? [];
      } catch {
        return this.projectCache?.issues ?? [];
      }
    })().finally(() => this.projectReads.delete(scope));
    this.projectReads.set(scope, read);
    return read;
  }

  /** The description of a ticket as plain text, kept for ten minutes. */
  async description(key: string): Promise<string | null> {
    if (!ISSUE_KEY.test(key)) throw Object.assign(new Error('Mã ticket không hợp lệ'), { statusCode: 400 });
    const now = this.clock.now().getTime();
    const cached = this.descriptions.get(key);
    if (cached && now - cached.at < DESCRIPTION_TTL_MS) return cached.text;
    const { source } = this;
    if (!source?.getIssueDescription || !this.settings.getAll().on.jira) return null;
    // Reads of the same ticket that arrive while one is running share it.
    const running = this.descriptionReads.get(key);
    if (running) return running;
    const read = (async (): Promise<string | null> => {
      try {
        const text = await source.getIssueDescription?.(key, { interactive: false });
        this.descriptions.set(key, { at: now, text: text ?? null });
        return text ?? null;
      } catch (error) {
        const known = error instanceof JiraSourceError;
        throw Object.assign(new Error(known ? error.message : 'Không đọc được mô tả từ Jira'), {
          statusCode: 502,
        });
      }
    })().finally(() => this.descriptionReads.delete(key));
    this.descriptionReads.set(key, read);
    return read;
  }

  /** Demo mode: the descriptions of the design, kept for good. */
  seedDescriptions(entries: Record<string, string>): void {
    for (const [key, text] of Object.entries(entries)) {
      this.descriptions.set(key, { at: Number.POSITIVE_INFINITY, text });
    }
  }

  private projectCache: { at: number; issues: JiraIssue[] } | null = null;
  private readonly descriptions = new Map<string, { at: number; text: string | null }>();
  private readonly projectReads = new Map<string, Promise<JiraIssue[]>>();
  private readonly descriptionReads = new Map<string, Promise<string | null>>();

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
      this.replace(issues, this.clock.now());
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

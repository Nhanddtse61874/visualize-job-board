import path from 'node:path';
import {
  LOG_CATEGORY_IDS,
  LOG_FOLDER_NAMES,
  periodOf,
  previousPeriod,
  slugify,
  toIsoDate,
  type LogCategoryId,
  type LogFile,
  type LogKeep,
  type LogSearchHit,
  type LogsOverview,
  type Settings,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { LogStore } from './log-store.js';

/** Folder key of the inbox in a LogStore; category folders use their LogCategoryId. */
export const INBOX = 'inbox';

const SUMMARY_SUFFIX = '_summary';
const DATE_IN_NAME = /_(\d{4})(\d{2})(\d{2})(?:_summary)?\.[^.]+$/;
const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.vtt', '.csv', '.json']);

export class LogError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404,
  ) {
    super(message);
  }
}

/** Rejects anything that is not a plain file name, so a name can never leave its folder. */
function assertFileName(name: string): void {
  if (!name || name !== path.basename(name) || name.includes('\\') || name === '.' || name === '..') {
    throw new LogError('Tên file không hợp lệ', 400);
  }
}

function dateOf(name: string): string | null {
  const match = name.match(DATE_IN_NAME);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function isSummary(name: string): boolean {
  return path.basename(name, path.extname(name)).endsWith(SUMMARY_SUFFIX);
}

const compact = (isoDate: string): string => isoDate.replaceAll('-', '');
const fold = (text: string): string => slugify(text).replaceAll('-', ' ');

export interface WriteLogInput {
  category: LogCategoryId;
  /**
   * The part of the file name between the category prefix and the date, already in its final form,
   * e.g. `sprint-review`, `PROJ-142-refactor-lobby`, `eval_FY2026_2nd_toi`.
   */
  stem: string;
  /** Local date of the log (ISO `yyyy-mm-dd`). */
  date: string;
  content: string;
  /** Content of the `_summary` companion, when the category keeps one. */
  summary?: string;
}

/**
 * The logs folder: one folder per category, an inbox for unclassified files, a naming rule
 * (`<category>_<description>_yyyymmdd.md`), search, and retention.
 */
export class LogsService {
  private demoBase: LogsOverview | null = null;
  private demoTarget: LogsOverview | null = null;

  constructor(
    private readonly store: LogStore,
    private readonly bus: EventBus,
    private readonly clock: Clock,
  ) {}

  /** Demo mode: the overview shows these counts of the design, whatever sample files the store holds. */
  useDemoBase(target: LogsOverview): void {
    this.demoTarget = target;
    this.rebaseDemo();
  }

  /**
   * Called by a demo seed after it wrote sample files: they are part of the counts the design
   * shows, not on top of them. Files written later (by the user) do add to the counts.
   */
  rebaseDemo(): void {
    const target = this.demoTarget;
    if (!target) return;
    const inInbox = new Set(this.store.list(INBOX));
    this.demoBase = {
      inbox: target.inbox.filter((name) => !inInbox.has(name)),
      folders: Object.fromEntries(
        LOG_CATEGORY_IDS.map((id) => [
          id,
          Math.max(0, target.folders[id] - this.store.list(id).filter((name) => !isSummary(name)).length),
        ]),
      ) as Record<LogCategoryId, number>,
    };
  }

  overview(): LogsOverview {
    const folders = Object.fromEntries(
      LOG_CATEGORY_IDS.map((id) => [
        id,
        (this.demoBase?.folders[id] ?? 0) + this.store.list(id).filter((name) => !isSummary(name)).length,
      ]),
    ) as Record<LogCategoryId, number>;
    return { inbox: [...(this.demoBase?.inbox ?? []), ...this.store.list(INBOX)], folders };
  }

  /** Logs of a category, newest first; `from`/`to` are inclusive ISO dates. */
  list(category: LogCategoryId, range: { from?: string; to?: string } = {}): LogFile[] {
    return this.store
      .list(category)
      .map((name): LogFile => ({ category, name, date: dateOf(name), summary: isSummary(name) }))
      .filter((file) => {
        if (!range.from && !range.to) return true;
        if (!file.date) return false;
        return (!range.from || file.date >= range.from) && (!range.to || file.date <= range.to);
      })
      .sort(
        (a, b) =>
          (b.date ?? '').localeCompare(a.date ?? '') ||
          Number(a.summary) - Number(b.summary) ||
          (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
      );
  }

  read(category: LogCategoryId, name: string): string {
    assertFileName(name);
    if (!this.store.exists(category, name)) throw new LogError('Không tìm thấy file log', 404);
    return this.store.read(category, name).toString('utf8');
  }

  /** `<category>_<stem>_<yyyymmdd>.md` */
  fileName(category: LogCategoryId, stem: string, date: string, summary = false): string {
    const name = `${LOG_FOLDER_NAMES[category]}_${stem}_${compact(date)}${summary ? SUMMARY_SUFFIX : ''}.md`;
    assertFileName(name);
    return name;
  }

  /** Writes a log (and its summary), replacing a same-day log of the same name. */
  write(input: WriteLogInput): LogFile {
    const name = this.fileName(input.category, input.stem, input.date);
    this.store.write(input.category, name, input.content);
    if (input.summary !== undefined) {
      this.store.write(
        input.category,
        this.fileName(input.category, input.stem, input.date, true),
        input.summary,
      );
    }
    this.changed();
    return { category: input.category, name, date: input.date, summary: false };
  }

  /** Drops a file into the inbox. A name already taken gets a numeric suffix. */
  addToInbox(fileName: string, content: string | Buffer): string {
    assertFileName(fileName);
    const extension = path.extname(fileName);
    const base = path.basename(fileName, extension);
    let name = fileName;
    for (let n = 2; this.store.exists(INBOX, name); n++) name = `${base}-${n}${extension}`;
    this.store.write(INBOX, name, content);
    this.changed();
    return name;
  }

  readInbox(name: string): Buffer {
    assertFileName(name);
    if (!this.store.exists(INBOX, name)) throw new LogError('Không tìm thấy file trong inbox', 404);
    return this.store.read(INBOX, name);
  }

  /** Moves an inbox file into a category under the naming rule, keeping its extension. */
  classify(inboxName: string, category: LogCategoryId, stem: string, date: string): LogFile {
    assertFileName(inboxName);
    if (!this.store.exists(INBOX, inboxName)) throw new LogError('Không tìm thấy file trong inbox', 404);
    const extension = path.extname(inboxName) || '.md';
    const name = `${LOG_FOLDER_NAMES[category]}_${stem}_${compact(date)}${extension}`;
    assertFileName(name);
    this.store.move(INBOX, inboxName, category, name);
    this.changed();
    return { category, name, date, summary: false };
  }

  removeFromInbox(name: string): void {
    assertFileName(name);
    this.store.remove(INBOX, name);
    this.changed();
  }

  /** Case- and accent-insensitive search over text logs. */
  search(query: string, options: { category?: LogCategoryId; limit?: number } = {}): LogSearchHit[] {
    const needle = fold(query);
    if (!needle) return [];
    const limit = options.limit ?? 50;
    const hits: LogSearchHit[] = [];
    for (const category of options.category ? [options.category] : LOG_CATEGORY_IDS) {
      for (const file of this.list(category)) {
        if (!TEXT_EXTENSIONS.has(path.extname(file.name).toLowerCase())) continue;
        const lines = this.store.read(category, file.name).toString('utf8').split(/\r?\n/);
        for (let index = 0; index < lines.length; index++) {
          const text = lines[index] ?? '';
          if (!fold(text).includes(needle)) continue;
          hits.push({ category, name: file.name, line: index + 1, text: text.trim() });
          if (hits.length >= limit) return hits;
        }
      }
    }
    return hits;
  }

  /** First date that is still kept under a retention setting; null keeps everything. */
  retentionCutoff(keep: LogKeep): string | null {
    const now = this.clock.now();
    if (keep === 'Vĩnh viễn') return null;
    if (keep === '2 kỳ') return previousPeriod(periodOf(now)).from;
    const cutoff = new Date(now);
    if (keep === '1 năm') cutoff.setFullYear(cutoff.getFullYear() - 1);
    else cutoff.setMonth(cutoff.getMonth() - 6);
    return toIsoDate(cutoff);
  }

  /** Deletes logs older than each category's "Giữ" setting. Files without a date in their name are kept. */
  applyRetention(logSettings: Settings['logs']): LogFile[] {
    const removed: LogFile[] = [];
    for (const category of LOG_CATEGORY_IDS) {
      const cutoff = this.retentionCutoff(logSettings[category].keep);
      if (!cutoff) continue;
      for (const file of this.list(category)) {
        if (!file.date || file.date >= cutoff) continue;
        this.store.remove(category, file.name);
        removed.push(file);
      }
    }
    if (removed.length) this.changed();
    return removed;
  }

  /** Tells clients the folder contents changed, e.g. after the user dropped a file into the inbox. */
  changed(): void {
    this.bus.publish('logs.changed', this.overview());
  }
}

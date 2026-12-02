import {
  DEFAULT_MEETING_SORT,
  LOG_FOLDER_NAMES,
  MEETING_KIND_CATEGORY,
  MEETING_KIND_LABELS,
  meetingFilterOf,
  meetingStatusKey,
  periodOf,
  planLines,
  slugify,
  toIsoDate,
  type LogCategoryId,
  type Meeting,
  type MeetingDetail,
  type MeetingFilter,
  type MeetingKind,
  type MeetingLog,
  type MeetingSource,
  type MeetingState,
  type MeetingsOverview,
  type MeetingsPage,
  type MeetingsQuery,
  type MeetingsToday,
  type Period,
  type TranscriptFailure,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { DbHandle, Migration } from '../../db/database.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { LogsService } from '../logs/logs.service.js';
import type { AgentRunner } from '../own-agents/agent-runner.js';
import type { OwnRunsService } from '../own-agents/own-runs.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import type { CalendarEvent } from './calendar-source.js';
import {
  SCRIBE_MEETING_LOG_TASK,
  SCRIBE_SYSTEM,
  buildScribePrompt,
  normaliseLines,
  normaliseSummary,
  normaliseTags,
  parseFullLog,
  parseSummaryLog,
  renderFullLog,
  renderSummaryLog,
  scribeLogSchema,
} from './scribe-log.js';
import { pageAround } from './page-around.js';
import { TranscriptFileError, displayFileName, readTranscriptFile } from './transcript-file.js';
import type { TranscriptSource } from './transcript-source.js';

export const meetingsMigrations: Migration[] = [
  {
    id: '0020_meetings',
    sql: `CREATE TABLE meetings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      start_at TEXT NOT NULL,
      end_at TEXT NOT NULL,
      date TEXT NOT NULL,
      organizer TEXT NOT NULL,
      mine INTEGER NOT NULL,
      people INTEGER NOT NULL,
      join_url TEXT,
      state TEXT NOT NULL,
      source TEXT,
      failure TEXT,
      note TEXT NOT NULL DEFAULT '',
      upload TEXT NOT NULL DEFAULT '',
      fixes INTEGER,
      tags TEXT NOT NULL DEFAULT '[]',
      log_category TEXT,
      log_name TEXT,
      log_summary_name TEXT,
      error TEXT,
      reminded INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX meetings_date ON meetings (date, start_at)`,
  },
];

interface MeetingRow {
  id: string;
  title: string;
  kind: MeetingKind;
  start_at: string;
  end_at: string;
  date: string;
  organizer: string;
  mine: number;
  people: number;
  join_url: string | null;
  state: MeetingState;
  source: MeetingSource | null;
  failure: TranscriptFailure | null;
  note: string;
  upload: string;
  fixes: number | null;
  tags: string;
  log_category: LogCategoryId | null;
  log_name: string | null;
  log_summary_name: string | null;
  error: string | null;
  reminded: number;
}

/** A meeting as seeded by demo mode: the stored fields, without what is derived at read time. */
export interface MeetingSeed extends Omit<Meeting, 'auto' | 'date' | 'error'> {
  tags?: string[];
  log?: { category: LogCategoryId; name: string; summaryName: string | null };
}

export class MeetingError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404,
  ) {
    super(message);
  }
}

/** Pauses between pipeline steps. Zero outside demo mode, where the prototype's timing is replayed. */
export interface MeetingsPace {
  fetchMs: number;
  spellMs: number;
  classifyMs: number;
}

export interface MeetingsDeps {
  db: DbHandle;
  bus: EventBus;
  clock: Clock;
  settings: SettingsService;
  logs: LogsService;
  agents: AgentRunner;
  ownRuns: OwnRunsService;
  transcripts: TranscriptSource;
  pace?: MeetingsPace;
}

const PROCESSING: readonly MeetingState[] = ['fetching', 'spell', 'classify'];
const DEFAULT_PAGE_SIZE = 8;
const REMIND_MINUTES = 10;
const MAX_STEM_LENGTH = 80;
const NOTE_SUMMARY_TITLE = 'Ý CHÍNH (TỪ NOTE)';

/**
 * The ideas of a note, one per line of the log and one per item of the summary. A note of one line stays
 * one idea. For a note of several lines the prompt asks Scribe for one corrected line per idea, in order:
 * its lines are used when there are exactly as many, else the lines of the note itself (`corrected` false).
 */
function noteIdeas(note: string, scribeLines: string[]): { ideas: string[]; corrected: boolean } {
  const own = planLines(note);
  if (own.length < 2) return { ideas: [scribeLines.join(' ') || note.replace(/\s+/g, ' ')], corrected: true };
  const fixed = scribeLines.flatMap(planLines);
  return fixed.length === own.length ? { ideas: fixed, corrected: true } : { ideas: own, corrected: false };
}

const two = (value: number): string => String(value).padStart(2, '0');
const clock24 = (date: Date): string => `${two(date.getHours())}:${two(date.getMinutes())}`;

/** "1on1 Minh Anh" → 1on1, "Sharing: testing" → sharing; everything else is a plain meeting. */
export function kindFromTitle(title: string): MeetingKind {
  if (/(^|[^a-z0-9])(1\s?on\s?1|1[:-]1|one[\s-]on[\s-]one)([^a-z0-9]|$)/i.test(title)) return '1on1';
  if (/sharing|chia sẻ|seminar|workshop/i.test(title)) return 'sharing';
  return 'meeting';
}

/** State kept aside while a log is being produced, to return to when it cannot be finished. */
type Snapshot = Pick<Meeting, 'state' | 'source' | 'failure' | 'note' | 'upload' | 'kind'>;

/**
 * Meetings of the current period and the road of each one to a log:
 * held → transcript (fetched or uploaded, or a note instead) → Scribe → files in the logs folder.
 */
export class MeetingsService {
  private readonly running = new Set<Promise<void>>();
  private readonly pace: MeetingsPace;

  constructor(private readonly deps: MeetingsDeps) {
    this.pace = deps.pace ?? { fetchMs: 0, spellMs: 0, classifyMs: 0 };
  }

  // ---- Reading ---------------------------------------------------------------------------------

  period(): Period {
    return periodOf(this.deps.clock.now());
  }

  overview(): MeetingsOverview {
    this.advance();
    return this.buildOverview();
  }

  /** One page of the period's meetings in the asked order; without a page, the page that starts at today. */
  list(query: MeetingsQuery = {}): MeetingsPage {
    this.advance();
    const needle = (query.q ?? '').trim().toLowerCase();
    const filter: MeetingFilter = query.filter ?? 'all';
    const matching = this.periodMeetings().filter((meeting) => {
      if (
        needle &&
        !meeting.title.toLowerCase().includes(needle) &&
        !MEETING_KIND_LABELS[meeting.kind].toLowerCase().includes(needle)
      ) {
        return false;
      }
      if (query.from && meeting.date < query.from) return false;
      if (query.to && meeting.date > query.to) return false;
      return filter === 'all' || meetingFilterOf(meeting) === filter;
    });
    const sort = query.sort ?? DEFAULT_MEETING_SORT;
    const ordered = sort === 'desc' ? matching.reverse() : matching;
    // Opens at today: the first meeting of today or later (asc), of today or earlier (desc).
    const today = toIsoDate(this.deps.clock.now());
    const found = ordered.findIndex((meeting) =>
      sort === 'asc' ? meeting.date >= today : meeting.date <= today,
    );
    const size = query.size ?? DEFAULT_PAGE_SIZE;
    const window = pageAround(ordered.length, size, found < 0 ? ordered.length : found, query.page);
    return {
      items: ordered.slice(window.start, window.end),
      total: ordered.length,
      page: window.page,
      pages: window.pages,
      start: window.start,
      size,
    };
  }

  /** Meetings of the seven days starting at `monday` (ISO date), earliest first. */
  week(monday: string): Meeting[] {
    this.advance();
    const start = new Date(`${monday}T00:00:00`);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return this.between(monday, toIsoDate(end));
  }

  /** Today's meetings and the next one to start: what Overview shows. */
  today(): MeetingsToday {
    this.advance();
    const now = this.deps.clock.now();
    const today = toIsoDate(now);
    const meetings = this.between(today, today);
    return { meetings, next: meetings.find((meeting) => meeting.startAt > now.toISOString()) ?? null };
  }

  /** Meetings that start within the next `minutes`. */
  startingWithin(minutes: number): Meeting[] {
    const now = this.deps.clock.now();
    const until = new Date(now.getTime() + minutes * 60_000).toISOString();
    const rows = this.deps.db
      .get()
      .prepare('SELECT * FROM meetings WHERE start_at > ? AND start_at <= ? ORDER BY start_at, id')
      .all(now.toISOString(), until) as MeetingRow[];
    return this.toMeetings(rows);
  }

  /** Meetings of the period that wait for the user to upload a transcript. */
  needingManualUpload(): Meeting[] {
    this.advance();
    return this.periodMeetings().filter((meeting) => {
      const key = meetingStatusKey(meeting);
      return key === 'manual' || key === 'failed';
    });
  }

  get(id: string): Meeting {
    const row = this.row(id);
    if (!row) throw new MeetingError('Không tìm thấy cuộc họp', 404);
    return this.toMeetings([row])[0] as Meeting;
  }

  /** A meeting with its stored log, as the detail panel shows it. */
  detail(id: string): MeetingDetail {
    this.advance();
    const row = this.row(id);
    if (!row) throw new MeetingError('Không tìm thấy cuộc họp', 404);
    const meeting = this.toMeetings([row])[0] as Meeting;
    return { meeting, log: row.state === 'done' ? this.readLog(row) : null };
  }

  // ---- Actions ---------------------------------------------------------------------------------

  /** "Lấy transcript" / "Thử lại": fetches the transcript in the background, then runs Scribe. */
  fetch(id: string): Meeting {
    const meeting = this.get(id);
    const retry = meeting.state === 'failed' && meeting.failure === 'not-ready';
    if (!meeting.auto || !(meeting.state === 'held' || retry)) {
      throw new MeetingError('Cuộc họp này không lấy transcript tự động được', 400);
    }
    this.assertCanProduce(meeting);
    const previous = snapshotOf(meeting);
    this.patch(id, { state: 'fetching', failure: null, error: null });
    this.changed();
    this.background(() => this.fetchAndProduce(id, previous));
    return this.get(id);
  }

  /** The header button: fetches every held meeting the user organised. Returns how many started. */
  fetchAll(): number {
    this.advance();
    const waiting = this.periodMeetings().filter((meeting) => meeting.state === 'held' && meeting.auto);
    for (const meeting of waiting) this.fetch(meeting.id);
    return waiting.length;
  }

  /** "Tải file transcript" / "Tải file tay": the file's text goes to Scribe. */
  upload(id: string, fileName: string, bytes: Buffer): Meeting {
    const meeting = this.get(id);
    this.assertWaiting(meeting);
    let text: string;
    try {
      text = readTranscriptFile(fileName, bytes);
    } catch (error) {
      // The meeting remembers why the file was refused, so the screen can say it.
      if (error instanceof TranscriptFileError) {
        this.patch(id, { error: error.message });
        this.changed();
      }
      throw error;
    }
    this.assertCanProduce(meeting);
    this.start(meeting, 'upload', text, { upload: displayFileName(fileName) });
    return this.get(id);
  }

  /** "Không, bỏ qua luôn": the meeting gets no log. */
  skip(id: string): Meeting {
    this.assertWaiting(this.get(id));
    this.patch(id, { state: 'skipped', source: null, failure: null, error: null });
    this.changed();
    return this.get(id);
  }

  /** "Lưu note và dùng thay log": the note is corrected and classified by Scribe and stored as the log. */
  saveNote(id: string, text: string): Meeting {
    const meeting = this.get(id);
    this.assertWaiting(meeting);
    const note = text.trim();
    if (!note) throw new MeetingError('Note đang trống', 400);
    this.assertCanProduce(meeting);
    this.start(meeting, 'note', note, { note });
    return this.get(id);
  }

  /** "Bổ sung log": a skipped meeting, or one that only has a note, waits for a transcript again. */
  reopen(id: string): Meeting {
    const meeting = this.get(id);
    const key = meetingStatusKey(meeting);
    if (key !== 'skipped' && key !== 'note') {
      throw new MeetingError('Cuộc họp này không ở trạng thái bổ sung log', 400);
    }
    this.patch(id, { state: 'held', source: null, failure: null, error: null });
    this.changed();
    return this.get(id);
  }

  /** Resolves when no log is being produced any more. */
  async idle(): Promise<void> {
    while (this.running.size) await Promise.all([...this.running]);
  }

  // ---- Calendar --------------------------------------------------------------------------------

  /**
   * Stores what the calendar holds for `[from, to)`. Meetings are matched by id; one that left the
   * calendar is removed unless the user already worked on it.
   */
  applyCalendar(events: readonly CalendarEvent[], range: { from: Date; to: Date }): void {
    const now = this.deps.clock.now().toISOString();
    const db = this.deps.db.get();
    const insert = db.prepare(
      `INSERT INTO meetings (id, title, kind, start_at, end_at, date, organizer, mine, people, join_url, state)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const update = db.prepare(
      `UPDATE meetings SET title = ?, kind = ?, start_at = ?, end_at = ?, date = ?, organizer = ?, mine = ?,
         people = ?, join_url = ?, state = ? WHERE id = ?`,
    );
    const seen = new Set<string>();
    let changes = 0;

    db.transaction(() => {
      for (const event of events) {
        const start = new Date(event.start);
        const end = new Date(event.end);
        if (event.allDay || event.cancelled || event.attendeeCount < 2) continue;
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || seen.has(event.id)) continue;
        seen.add(event.id);
        const title = event.subject.trim() || '(Không có tiêu đề)';
        const startAt = start.toISOString();
        const endAt = end.toISOString();
        const existing = this.row(event.id);
        if (!existing) {
          insert.run(
            event.id,
            title,
            kindFromTitle(title),
            startAt,
            endAt,
            toIsoDate(start),
            event.organizer,
            Number(event.isOrganizer),
            event.attendeeCount,
            event.joinUrl,
            endAt <= now ? 'held' : 'upcoming',
          );
          changes++;
          continue;
        }
        // Only a meeting nobody acted on yet follows the clock and the title; later states are the user's.
        const untouched = existing.state === 'upcoming' || existing.state === 'held';
        const state = untouched ? (endAt <= now ? 'held' : 'upcoming') : existing.state;
        const kind = untouched ? kindFromTitle(title) : existing.kind;
        const same =
          existing.title === title &&
          existing.kind === kind &&
          existing.start_at === startAt &&
          existing.end_at === endAt &&
          existing.organizer === event.organizer &&
          existing.mine === Number(event.isOrganizer) &&
          existing.people === event.attendeeCount &&
          existing.join_url === event.joinUrl &&
          existing.state === state;
        if (same) continue;
        update.run(
          title,
          kind,
          startAt,
          endAt,
          toIsoDate(start),
          event.organizer,
          Number(event.isOrganizer),
          event.attendeeCount,
          event.joinUrl,
          state,
          event.id,
        );
        changes++;
      }

      const stored = db
        .prepare(
          `SELECT id FROM meetings WHERE start_at >= ? AND start_at < ? AND state IN ('upcoming', 'held')`,
        )
        .all(range.from.toISOString(), range.to.toISOString()) as { id: string }[];
      const remove = db.prepare('DELETE FROM meetings WHERE id = ?');
      for (const { id } of stored) {
        if (seen.has(id)) continue;
        remove.run(id);
        changes++;
      }
    })();

    if (changes > 0) this.changed();
  }

  /**
   * Moves time forward: meetings that ended become "held", and meetings about to start are
   * announced. Called by the background timer; reading also calls the first half.
   */
  tick(): void {
    this.advance();
    const db = this.deps.db.get();
    const now = this.deps.clock.now();
    const soon = db
      .prepare(
        `SELECT * FROM meetings WHERE state = 'upcoming' AND reminded = 0 AND start_at > ? AND start_at <= ?
         ORDER BY start_at, id`,
      )
      .all(
        now.toISOString(),
        new Date(now.getTime() + REMIND_MINUTES * 60_000).toISOString(),
      ) as MeetingRow[];
    for (const meeting of this.toMeetings(soon)) {
      db.prepare('UPDATE meetings SET reminded = 1 WHERE id = ?').run(meeting.id);
      this.deps.bus.publish('meetings.starting', meeting);
    }
  }

  /** Meetings left mid-way by a previous server process go back to waiting for a transcript. */
  recoverInterrupted(): void {
    this.deps.db
      .get()
      .prepare(
        `UPDATE meetings SET state = 'held', source = NULL, failure = NULL, error = ?
         WHERE state IN ('fetching', 'spell', 'classify')`,
      )
      .run('Server dừng khi đang xử lý log. Bạn làm lại bước này giúp mình.');
  }

  /** Stores a meeting as is; used for the sample meetings of demo mode. */
  insert(seed: MeetingSeed): void {
    this.deps.db
      .get()
      .prepare(
        `INSERT INTO meetings (id, title, kind, start_at, end_at, date, organizer, mine, people, join_url, state,
           source, failure, note, upload, fixes, tags, log_category, log_name, log_summary_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        seed.id,
        seed.title,
        seed.kind,
        seed.startAt,
        seed.endAt,
        toIsoDate(new Date(seed.startAt)),
        seed.organizer,
        Number(seed.mine),
        seed.people,
        seed.joinUrl,
        seed.state,
        seed.source,
        seed.failure,
        seed.note,
        seed.upload,
        seed.fixes,
        JSON.stringify(seed.tags ?? []),
        seed.log?.category ?? null,
        seed.log?.name ?? null,
        seed.log?.summaryName ?? null,
      );
  }

  /** Name stem of a meeting's log file: the title as a slug, without a leading category prefix. */
  logStem(title: string, category: LogCategoryId): string {
    const folder = LOG_FOLDER_NAMES[category];
    let stem = slugify(title);
    if (stem.startsWith(`${folder}-`)) stem = stem.slice(folder.length + 1);
    return stem.slice(0, MAX_STEM_LENGTH).replace(/-+$/, '') || 'khong-ten';
  }

  // ---- Producing a log -------------------------------------------------------------------------

  private background(work: () => Promise<void>): void {
    // A failure here means the server is shutting down (database closed); nothing is left to report to.
    const task: Promise<void> = work()
      .catch(() => undefined)
      .finally(() => this.running.delete(task));
    this.running.add(task);
  }

  private wait(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, ms).unref());
  }

  private assertWaiting(meeting: Meeting): void {
    if (meeting.state !== 'held' && meeting.state !== 'failed') {
      throw new MeetingError('Cuộc họp này không ở bước chờ transcript', 400);
    }
  }

  /**
   * Scribe must be on and the log category must be set to "Tự động"; otherwise the meeting stays
   * where it is, keeps its actions and remembers why.
   */
  private assertCanProduce(meeting: Meeting): void {
    const settings = this.deps.settings.getAll();
    const reason = !settings.on.scribe
      ? 'Agent Scribe đang tắt. Bật lại ở Module & cài đặt.'
      : !settings.logs[MEETING_KIND_CATEGORY[meeting.kind]].auto
        ? `Log mục ${MEETING_KIND_LABELS[meeting.kind]} đang tắt “Tự động”. Bật lại ở Module & cài đặt.`
        : null;
    if (!reason) return;
    this.patch(meeting.id, { error: reason });
    this.changed();
    throw new MeetingError(reason, 400);
  }

  /** Puts the meeting on "Đang sửa chính tả…" and hands the material to Scribe in the background. */
  private start(
    meeting: Meeting,
    source: MeetingSource,
    material: string,
    extra: { note?: string; upload?: string },
  ): void {
    const previous = snapshotOf(meeting);
    this.patch(meeting.id, { state: 'spell', source, failure: null, error: null, ...extra });
    this.changed();
    this.background(() => this.produce(meeting.id, source, material, previous));
  }

  private async fetchAndProduce(id: string, previous: Snapshot): Promise<void> {
    await this.wait(this.pace.fetchMs);
    const row = this.row(id);
    if (!row) return;
    let result;
    try {
      result = await this.deps.transcripts.fetch({
        id,
        title: row.title,
        startAt: row.start_at,
        endAt: row.end_at,
        joinUrl: row.join_url,
      });
    } catch (error) {
      this.restore(id, previous, `Không lấy được transcript: ${messageOf(error)}`);
      return;
    }
    if (!result.ok) {
      this.patch(id, { state: 'failed', failure: result.reason });
      this.changed();
      this.deps.bus.publish('meetings.transcript-needed', this.get(id));
      return;
    }
    this.patch(id, { state: 'spell', source: 'teams' });
    this.changed();
    await this.produce(id, 'teams', result.text, previous);
  }

  private async produce(
    id: string,
    source: MeetingSource,
    material: string,
    previous: Snapshot,
  ): Promise<void> {
    await this.wait(this.pace.spellMs);
    const row = this.row(id);
    if (!row) return;
    const start = new Date(row.start_at);
    const when = `${two(start.getDate())}/${two(start.getMonth() + 1)}/${start.getFullYear()} ${clock24(start)}–${clock24(new Date(row.end_at))}`;
    const organizer = row.mine ? 'Bạn' : row.organizer;

    let outcome;
    try {
      outcome = await this.deps.agents.run({
        agent: 'scribe',
        kind: 'log',
        task: SCRIBE_MEETING_LOG_TASK,
        title: `Log họp · ${row.title}`,
        system: SCRIBE_SYSTEM,
        // The material is data inside the prompt; the job names no folder, so Scribe gets no tools.
        prompt: buildScribePrompt(
          {
            id,
            title: row.title,
            date: row.date,
            time: `${clock24(start)}–${clock24(new Date(row.end_at))}`,
            organizer,
            people: row.people,
            kind: row.kind,
            material: source === 'note' ? 'note' : 'transcript',
          },
          material,
        ),
        schema: scribeLogSchema,
      });
    } catch (error) {
      this.restore(id, previous, `Scribe chưa tạo được log: ${messageOf(error)}`);
      return;
    }

    const { output, run } = outcome;
    const kind = output.category;
    this.patch(id, { state: 'classify', kind });
    this.changed();
    await this.wait(this.pace.classifyMs);
    if (!this.row(id)) return;

    const category = MEETING_KIND_CATEGORY[kind];
    let fixes = Math.max(0, Math.round(output.fixCount));
    const tags = normaliseTags(output.tags);
    let lines = normaliseLines(output.lines);
    let sections = normaliseSummary(output.summary);
    if (source === 'note') {
      const note = noteIdeas(
        material,
        lines.map((line) => line.text),
      );
      // Scribe's count of corrections belongs to its own lines; the note's own lines carry none.
      if (!note.corrected) fixes = 0;
      lines = note.ideas.map((text) => ({ time: 'note', speaker: 'Bạn', text }));
      sections = [{ title: NOTE_SUMMARY_TITLE, items: note.ideas }];
    }

    let names: { full: string; summary: string | null };
    try {
      const withSummary = this.deps.settings.getAll().logs[category].summary;
      const stem = this.freeStem(id, row.title, category, row.date, start);
      const file = this.deps.logs.write({
        category,
        stem,
        date: row.date,
        content: renderFullLog(
          {
            title: row.title,
            when,
            kind,
            organizer,
            source: source === 'note' ? 'note' : source === 'upload' ? `tải tay (${row.upload})` : 'Teams',
            tags,
            fixes,
          },
          lines,
        ),
        summary: withSummary ? renderSummaryLog(row.title, sections) : undefined,
      });
      names = {
        full: file.name,
        summary: withSummary ? this.deps.logs.fileName(category, stem, row.date, true) : null,
      };
    } catch (error) {
      this.restore(id, previous, `Không ghi được file log: ${messageOf(error)}`);
      return;
    }
    this.deps.ownRuns.describe(
      run.id,
      names.summary ? [names.full, names.summary] : [names.full],
      names.summary ? 'Log đầy đủ + tóm tắt' : 'Log đầy đủ',
    );
    this.patch(id, {
      state: 'done',
      fixes,
      tags: JSON.stringify(tags),
      log_category: category,
      log_name: names.full,
      log_summary_name: names.summary,
    });
    this.changed();
  }

  /** The stem for this meeting's files; a same-day meeting with the same title gets its start time appended. */
  private freeStem(id: string, title: string, category: LogCategoryId, date: string, start: Date): string {
    const stem = this.logStem(title, category);
    const taken = this.deps.db
      .get()
      .prepare('SELECT 1 FROM meetings WHERE id <> ? AND log_category = ? AND log_name = ?')
      .get(id, category, this.deps.logs.fileName(category, stem, date));
    return taken ? `${stem}-${two(start.getHours())}${two(start.getMinutes())}` : stem;
  }

  /** Back to the step before Scribe, with the action still available and the reason kept. */
  private restore(id: string, previous: Snapshot, error: string): void {
    if (!this.row(id)) return;
    this.patch(id, { ...previous, error });
    this.changed();
  }

  // ---- Storage ---------------------------------------------------------------------------------

  private row(id: string): MeetingRow | undefined {
    return this.deps.db.get().prepare('SELECT * FROM meetings WHERE id = ?').get(id) as
      MeetingRow | undefined;
  }

  private between(from: string, to: string): Meeting[] {
    const rows = this.deps.db
      .get()
      .prepare('SELECT * FROM meetings WHERE date >= ? AND date <= ? ORDER BY start_at, id')
      .all(from, to) as MeetingRow[];
    return this.toMeetings(rows);
  }

  /** Meetings of the current period, earliest first. */
  private periodMeetings(): Meeting[] {
    const period = this.period();
    return this.between(period.from, period.to);
  }

  private toMeetings(rows: MeetingRow[]): Meeting[] {
    const canFetch = this.deps.transcripts.available && this.deps.settings.getAll().on.transcript;
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      startAt: row.start_at,
      endAt: row.end_at,
      date: row.date,
      organizer: row.organizer,
      mine: row.mine === 1,
      auto: row.mine === 1 && canFetch,
      people: row.people,
      joinUrl: row.join_url,
      state: row.state,
      source: row.source,
      failure: row.failure,
      note: row.note,
      upload: row.upload,
      fixes: row.fixes,
      error: row.error,
    }));
  }

  private patch(id: string, fields: Record<string, string | number | null>): void {
    const names = Object.keys(fields);
    if (!names.length) return;
    this.deps.db
      .get()
      .prepare(`UPDATE meetings SET ${names.map((name) => `${name} = ?`).join(', ')} WHERE id = ?`)
      .run(...names.map((name) => fields[name] ?? null), id);
  }

  private readLog(row: MeetingRow): MeetingLog | null {
    if (!row.log_category || !row.log_name) return null;
    const read = (name: string | null): string => {
      if (!name) return '';
      try {
        return this.deps.logs.read(row.log_category as LogCategoryId, name);
      } catch {
        return ''; // the file was removed by retention or by hand
      }
    };
    return {
      folder: LOG_FOLDER_NAMES[row.log_category],
      fullName: row.log_name,
      summaryName: row.log_summary_name,
      lines: parseFullLog(read(row.log_name)),
      summary: parseSummaryLog(read(row.log_summary_name)),
      tags: JSON.parse(row.tags) as string[],
    };
  }

  /** Meetings whose end has passed stop being "upcoming". */
  private advance(): void {
    const db = this.deps.db.get();
    const ended = db
      .prepare(`SELECT id FROM meetings WHERE state = 'upcoming' AND end_at <= ? ORDER BY start_at, id`)
      .all(this.deps.clock.now().toISOString()) as { id: string }[];
    if (!ended.length) return;
    const hold = db.prepare(`UPDATE meetings SET state = 'held' WHERE id = ?`);
    for (const { id } of ended) hold.run(id);
    this.changed();
    for (const { id } of ended) {
      const meeting = this.get(id);
      if (!meeting.auto) this.deps.bus.publish('meetings.transcript-needed', meeting);
    }
  }

  private buildOverview(): MeetingsOverview {
    const meetings = this.periodMeetings();
    const counts: Record<MeetingFilter, number> = {
      all: meetings.length,
      todo: 0,
      done: 0,
      skipped: 0,
      upcoming: 0,
    };
    for (const meeting of meetings) {
      const filter = meetingFilterOf(meeting);
      if (filter) counts[filter]++;
    }
    const failed = meetings.filter((meeting) => meeting.state === 'failed');
    const todo = meetings.filter((meeting) => meetingFilterOf(meeting) === 'todo');
    const upcoming = meetings.filter((meeting) => meeting.state === 'upcoming');
    const focus = failed[0] ?? todo.at(-1) ?? upcoming[0] ?? meetings.at(-1);
    return {
      period: this.period(),
      counts,
      processing: meetings.filter((meeting) => PROCESSING.includes(meeting.state)).length,
      failed: failed.map((meeting) => ({ id: meeting.id, startAt: meeting.startAt })),
      fetchable: meetings.filter((meeting) => meeting.state === 'held' && meeting.auto).length,
      focusId: focus?.id ?? null,
    };
  }

  private changed(): void {
    this.deps.bus.publish('meetings.changed', this.buildOverview());
  }
}

function snapshotOf(meeting: Meeting): Snapshot {
  return {
    state: meeting.state,
    source: meeting.source,
    failure: meeting.failure,
    note: meeting.note,
    upload: meeting.upload,
    kind: meeting.kind,
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

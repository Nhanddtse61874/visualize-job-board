import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import type { SessionChatMessage, SessionInfo, SessionNotification, SessionTurn } from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { DbHandle, Migration } from '../../db/database.js';
import type { IntegrationRegistry } from '../../integrations/registry.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SyncStatusRegistry } from '../../realtime/sync-status.js';
import type { SystemBridge } from '../../system/system.js';
import type { SettingsService } from '../settings/settings.service.js';
import { isSessionId, projectsDirOf, safeTranscriptPath } from './claude-home.js';
import type { HookEvent } from './hook-events.js';
import { hooksInstalled } from './hooks-install.js';
import type { SessionMessenger } from './session-messenger.js';
import { readTranscript, type TranscriptSummary } from './transcript.js';

export const sessionsMigrations: Migration[] = [
  {
    id: '0050_sessions',
    sql: `CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      title TEXT,
      ai_title TEXT,
      agent_type TEXT,
      model TEXT,
      cwd TEXT,
      branch TEXT,
      transcript_path TEXT,
      transcript_size INTEGER,
      transcript_mtime INTEGER,
      turn TEXT NOT NULL,
      hooked INTEGER NOT NULL DEFAULT 0,
      ended INTEGER NOT NULL DEFAULT 0,
      notification TEXT,
      started_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      stopped_at TEXT,
      resumes TEXT NOT NULL DEFAULT '[]',
      last_message TEXT,
      error TEXT,
      tokens INTEGER,
      cost_usd REAL,
      context_percent INTEGER,
      duration_ms INTEGER,
      written TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX sessions_started_at ON sessions (started_at DESC)`,
  },
  {
    id: '0091_session_end_reason',
    sql: 'ALTER TABLE sessions ADD COLUMN end_reason TEXT',
  },
];

interface SessionRow {
  id: string;
  title: string | null;
  ai_title: string | null;
  agent_type: string | null;
  model: string | null;
  cwd: string | null;
  branch: string | null;
  transcript_path: string | null;
  transcript_size: number | null;
  transcript_mtime: number | null;
  turn: SessionTurn;
  hooked: number;
  ended: number;
  end_reason: string | null;
  notification: string | null;
  started_at: string;
  updated_at: string;
  stopped_at: string | null;
  resumes: string;
  last_message: string | null;
  error: string | null;
  tokens: number | null;
  cost_usd: number | null;
  context_percent: number | null;
  duration_ms: number | null;
  written: string;
}

const COLUMNS = [
  'id',
  'title',
  'ai_title',
  'agent_type',
  'model',
  'cwd',
  'branch',
  'transcript_path',
  'transcript_size',
  'transcript_mtime',
  'turn',
  'hooked',
  'ended',
  'end_reason',
  'notification',
  'started_at',
  'updated_at',
  'stopped_at',
  'resumes',
  'last_message',
  'error',
  'tokens',
  'cost_usd',
  'context_percent',
  'duration_ms',
  'written',
] as const satisfies readonly (keyof SessionRow)[];

const HOUR_MS = 60 * 60 * 1000;
/** A session that says it is working but has shown no sign of life for this long is treated as stopped. */
const RUNNING_STALE_MS = 12 * HOUR_MS;
/** Without hooks only the transcript tells; a turn left open that long was most likely interrupted. */
const RUNNING_STALE_TRANSCRIPT_ONLY_MS = 15 * 60 * 1000;
const MAX_RESUMES = 50;
const SCAN_MAX_AGE_MS = 30 * 24 * HOUR_MS;

export class SessionError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 = 400,
  ) {
    super(message);
  }
}

interface PendingMessage {
  text: string;
  /** Set when the message could not be delivered. */
  error: string | null;
}

export interface SessionsDeps {
  db: DbHandle;
  bus: EventBus;
  clock: Clock;
  settings: SettingsService;
  sync: SyncStatusRegistry;
  integrations: IntegrationRegistry;
  system: SystemBridge;
  /** Sends messages into sessions; null when that is not available (demo mode). */
  messenger: SessionMessenger | null;
  /** Claude Code's folder; null when the dashboard must not read it (demo mode, tests without one). */
  claudeHome: string | null;
  demo: boolean;
}

function parseList(json: string): string[] {
  try {
    const value = JSON.parse(json) as unknown;
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function parseNotification(json: string | null): SessionNotification | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json) as Partial<SessionNotification>;
    if (typeof value.type !== 'string' || typeof value.at !== 'string') return null;
    return {
      type: value.type,
      message: typeof value.message === 'string' ? value.message : '',
      at: value.at,
    };
  } catch {
    return null;
  }
}

/**
 * Claude Code sessions as the dashboard knows them: what hooks reported and what the transcript
 * files say. Everything that arrives here is untrusted input and is only ever stored and shown.
 */
export class SessionsService {
  private readonly pending = new Map<string, PendingMessage>();
  private chatCache: { file: string; size: number; mtime: number; summary: TranscriptSummary } | null = null;
  private batching = false;

  constructor(private readonly deps: SessionsDeps) {
    deps.sync.register('hooks', 'Claude hooks', { realtime: true });
  }

  // ---- Reading ---------------------------------------------------------------------------------

  private row(id: string): SessionRow | undefined {
    return this.deps.db.get().prepare('SELECT * FROM sessions WHERE id = ?').get(id) as
      SessionRow | undefined;
  }

  /** Newest first. */
  list(): SessionInfo[] {
    const rows = this.deps.db
      .get()
      .prepare('SELECT * FROM sessions ORDER BY started_at DESC, rowid DESC')
      .all() as SessionRow[];
    const now = this.deps.clock.now().getTime();
    return rows.map((row) => this.toInfo(row, now));
  }

  get(id: string): SessionInfo | null {
    const row = isSessionId(id) ? this.row(id) : undefined;
    return row ? this.toInfo(row, this.deps.clock.now().getTime()) : null;
  }

  private toInfo(row: SessionRow, now: number): SessionInfo {
    const staleAfter = row.hooked ? RUNNING_STALE_MS : RUNNING_STALE_TRANSCRIPT_ONLY_MS;
    const stale = row.turn === 'running' && now - Date.parse(row.updated_at) > staleAfter;
    return {
      id: row.id,
      title: row.title,
      aiTitle: row.ai_title,
      agentType: row.agent_type,
      model: row.model,
      cwd: row.cwd,
      branch: row.branch,
      turn: stale ? 'stopped' : row.turn,
      notification: parseNotification(row.notification),
      ended: row.ended === 1,
      endReason: row.end_reason,
      startedAt: row.started_at,
      updatedAt: row.updated_at,
      stoppedAt: row.stopped_at ?? (stale ? row.updated_at : null),
      resumes: parseList(row.resumes),
      lastMessage: row.last_message,
      error: row.error,
      usage:
        row.tokens === null
          ? null
          : {
              tokens: row.tokens,
              costUsd: row.cost_usd ?? 0,
              contextPercent: row.context_percent ?? 0,
              durationMs: row.duration_ms ?? 0,
            },
      written: parseList(row.written),
      hasTranscript: row.transcript_path !== null,
    };
  }

  // ---- Writing ---------------------------------------------------------------------------------

  private save(row: SessionRow): void {
    const names = COLUMNS.join(', ');
    const marks = COLUMNS.map(() => '?').join(', ');
    this.deps.db
      .get()
      .prepare(`INSERT OR REPLACE INTO sessions (${names}) VALUES (${marks})`)
      .run(...COLUMNS.map((column) => row[column]));
  }

  private blank(id: string, at: string): SessionRow {
    return {
      id,
      title: null,
      ai_title: null,
      agent_type: null,
      model: null,
      cwd: null,
      branch: null,
      transcript_path: null,
      transcript_size: null,
      transcript_mtime: null,
      turn: 'running',
      hooked: 0,
      ended: 0,
      end_reason: null,
      notification: null,
      started_at: at,
      updated_at: at,
      stopped_at: null,
      resumes: '[]',
      last_message: null,
      error: null,
      tokens: null,
      cost_usd: null,
      context_percent: null,
      duration_ms: null,
      written: '[]',
    };
  }

  private changed(): void {
    if (!this.batching) this.deps.bus.publish('sessions.changed', this.list());
  }

  private get reading(): boolean {
    return !this.deps.demo && this.deps.claudeHome !== null && this.deps.settings.getAll().on.sessions;
  }

  // ---- Hooks -----------------------------------------------------------------------------------

  /** Stores what a Claude Code hook reported. Returns whether the event was taken. */
  handleHook(event: HookEvent): boolean {
    if (this.deps.demo || !this.deps.settings.getAll().on.hooks) return false;
    const now = this.deps.clock.now();
    const at = now.toISOString();
    const name = event.hook_event_name;
    const existing = this.row(event.session_id);
    const row = existing ?? this.blank(event.session_id, at);
    // An event fired from inside a subagent says nothing about the turn of the session itself.
    const inSubagent = Boolean(event.agent_id) && name !== 'SubagentStart' && name !== 'SubagentStop';

    row.hooked = 1;
    row.updated_at = at;
    if (!row.cwd && event.cwd && path.isAbsolute(event.cwd)) row.cwd = path.resolve(event.cwd);
    if (this.deps.claudeHome) {
      row.transcript_path =
        safeTranscriptPath(this.deps.claudeHome, event.transcript_path, event.session_id) ??
        row.transcript_path;
    }

    if (name === 'SessionStart' && !inSubagent) {
      row.title = event.session_title ?? row.title;
      row.model = event.model ?? row.model;
      row.agent_type = event.agent_type ?? row.agent_type;
      row.ended = 0;
      row.end_reason = null;
      if (event.source === 'resume') {
        row.resumes = JSON.stringify([...parseList(row.resumes), at].slice(-MAX_RESUMES));
      }
      if (!existing || event.source === 'startup') {
        row.turn = 'running';
        row.notification = null;
        row.error = null;
      }
    } else if (name === 'UserPromptSubmit' && !inSubagent) {
      row.title = event.session_title ?? row.title;
      row.turn = 'running';
      row.ended = 0;
      row.end_reason = null;
      row.notification = null;
      row.error = null;
    } else if (name === 'Stop' && !inSubagent) {
      row.turn = 'stopped';
      row.stopped_at = at;
      row.last_message = event.last_assistant_message ?? row.last_message;
    } else if (name === 'StopFailure' && !inSubagent) {
      row.turn = 'failed';
      row.stopped_at = at;
      row.error =
        [event.error, event.error_details ?? event.last_assistant_message].filter(Boolean).join(' · ') ||
        'Lỗi API';
    } else if (name === 'Notification') {
      const notification: SessionNotification = {
        type: event.notification_type ?? '',
        message: event.message ?? '',
        at,
      };
      row.notification = JSON.stringify(notification);
    } else if (name === 'SessionEnd' && !inSubagent) {
      row.ended = 1;
      row.end_reason = event.reason ?? null;
      row.notification = null;
      if (row.turn === 'running') {
        row.turn = 'stopped';
        row.stopped_at = at;
      }
    }

    this.save(row);
    if (this.reading) this.refreshFromTranscript(row.id);
    this.deps.sync.report('hooks', now);
    this.deps.integrations.report({ id: 'hooks', state: 'ok' });
    this.changed();
    return true;
  }

  /**
   * Tells the Settings screen whether the hooks are installed. Reads Claude's settings file, so
   * it is only called from the background jobs, never while the app is being created.
   */
  checkHooks(): void {
    const { claudeHome, demo, integrations, settings } = this.deps;
    if (demo || !claudeHome || !settings.getAll().on.hooks) return;
    if (hooksInstalled(claudeHome)) integrations.report({ id: 'hooks', state: 'ok' });
    else {
      integrations.report({
        id: 'hooks',
        state: 'unconfigured',
        detail: 'Chưa cài hook · chạy npm run hooks:install',
      });
    }
  }

  // ---- Transcripts -----------------------------------------------------------------------------

  /** Reads the transcript of a known session again when the file changed. Returns whether it did. */
  private refreshFromTranscript(id: string): boolean {
    const row = this.row(id);
    if (!row?.transcript_path) return false;
    let size: number;
    let mtime: number;
    let summary: TranscriptSummary;
    try {
      const stat = statSync(row.transcript_path);
      size = stat.size;
      mtime = Math.floor(stat.mtimeMs);
      if (size === row.transcript_size && mtime === row.transcript_mtime) return false;
      summary = readTranscript(row.transcript_path);
    } catch {
      return false;
    }

    row.transcript_size = size;
    row.transcript_mtime = mtime;
    row.title = summary.title ?? row.title;
    row.ai_title = summary.aiTitle ?? row.ai_title;
    row.model = summary.model ?? row.model;
    // The folder recorded by Claude Code itself is the one a resume has to run in.
    row.cwd = summary.cwd && path.isAbsolute(summary.cwd) ? path.resolve(summary.cwd) : row.cwd;
    row.branch = summary.branch ?? row.branch;
    row.written = JSON.stringify(summary.written);
    if (summary.startedAt) {
      row.tokens = summary.usage.tokens;
      row.cost_usd = summary.usage.costUsd;
      row.context_percent = summary.usage.contextPercent;
      row.duration_ms = summary.usage.durationMs;
      if (summary.startedAt < row.started_at) row.started_at = summary.startedAt;
    }
    // The transcript went on after the last hook: hooks were missed (e.g. the dashboard was not running).
    const hooksMissed = summary.lastAt !== null && summary.lastAt > row.updated_at;
    if (hooksMissed && summary.lastAt) row.updated_at = summary.lastAt;
    if (!row.hooked) {
      row.turn = summary.open ? 'running' : 'stopped';
      row.stopped_at = summary.open ? null : (summary.lastAt ?? row.stopped_at);
    } else if (hooksMissed && row.turn === 'running' && !summary.open) {
      row.turn = 'stopped';
      row.stopped_at = summary.lastAt;
    }
    this.save(row);
    return true;
  }

  /**
   * Takes a transcript file the watcher saw. Only `<projects>/<project>/<session id>.jsonl` files
   * inside Claude's folder are read. Returns whether anything changed.
   */
  ingestTranscriptFile(file: string): boolean {
    const { claudeHome } = this.deps;
    if (!this.reading || !claudeHome) return false;
    const id = path.basename(file, '.jsonl');
    if (!isSessionId(id)) return false;
    const safe = safeTranscriptPath(claudeHome, file, id);
    if (!safe || path.dirname(path.dirname(safe)) !== path.resolve(projectsDirOf(claudeHome))) return false;

    if (!this.row(id)) {
      let summary: TranscriptSummary;
      try {
        summary = readTranscript(safe);
      } catch {
        return false;
      }
      // A file without a single message is not a session yet.
      if (!summary.startedAt) return false;
      this.save({ ...this.blank(id, summary.startedAt), transcript_path: safe });
    } else if (this.row(id)?.transcript_path !== safe) {
      const row = this.row(id);
      if (row) this.save({ ...row, transcript_path: safe });
    }
    const updated = this.refreshFromTranscript(id);
    if (updated) this.changed();
    return updated;
  }

  /** Reads the transcripts changed in the last 30 days, a few at a time so requests are not held up. */
  async scanTranscripts(): Promise<void> {
    const { claudeHome } = this.deps;
    if (!this.reading || !claudeHome) return;
    const root = projectsDirOf(claudeHome);
    const oldest = this.deps.clock.now().getTime() - SCAN_MAX_AGE_MS;
    const files: string[] = [];
    try {
      for (const project of readdirSync(root, { withFileTypes: true })) {
        if (!project.isDirectory()) continue;
        for (const entry of readdirSync(path.join(root, project.name), { withFileTypes: true })) {
          if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue;
          const file = path.join(root, project.name, entry.name);
          if (statSync(file).mtimeMs >= oldest) files.push(file);
        }
      }
    } catch {
      return;
    }

    let updated = false;
    this.batching = true;
    try {
      for (const file of files) {
        if (!this.reading) break;
        if (this.ingestTranscriptFile(file)) updated = true;
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    } finally {
      this.batching = false;
    }
    if (updated) this.changed();
  }

  // ---- Chat, open, send ------------------------------------------------------------------------

  private require(id: string): SessionRow {
    const row = isSessionId(id) ? this.row(id) : undefined;
    if (!row) throw new SessionError('Không tìm thấy session', 404);
    return row;
  }

  private transcriptOf(row: SessionRow): TranscriptSummary | null {
    if (!this.reading || !row.transcript_path) return null;
    try {
      const stat = statSync(row.transcript_path);
      const mtime = Math.floor(stat.mtimeMs);
      const cached = this.chatCache;
      if (
        cached &&
        cached.file === row.transcript_path &&
        cached.size === stat.size &&
        cached.mtime === mtime
      ) {
        return cached.summary;
      }
      const summary = readTranscript(row.transcript_path);
      this.chatCache = { file: row.transcript_path, size: stat.size, mtime, summary };
      return summary;
    } catch {
      return null;
    }
  }

  /** The conversation of a session, plus a message that is still on its way. */
  chat(id: string): SessionChatMessage[] {
    const row = this.require(id);
    const messages = [...(this.transcriptOf(row)?.messages ?? [])];
    const pending = this.pending.get(id);
    if (!pending) return messages;

    const lastTyped = messages.findLast((message) => message.kind === 'user' || message.kind === 'from');
    if (pending.error || lastTyped?.text !== pending.text)
      messages.push({ kind: 'user', text: pending.text });
    if (pending.error) messages.push({ kind: 'error', text: pending.error });
    return messages;
  }

  /** The folder to run `claude --resume` in: it must exist. */
  private cwdOf(row: SessionRow): string {
    const cwd = row.cwd;
    try {
      if (cwd && path.isAbsolute(cwd) && existsSync(cwd) && statSync(cwd).isDirectory()) return cwd;
    } catch {
      // falls through to the error below
    }
    throw new SessionError('Không tìm thấy thư mục làm việc của session');
  }

  /**
   * Claude Code resumes a session from its transcript. A session started as the child of another
   * Claude Code session can run for an hour without ever writing one; resuming it then fails with
   * "No conversation found".
   */
  private requireTranscript(row: SessionRow): void {
    if (row.transcript_path && existsSync(row.transcript_path)) return;
    throw new SessionError('Claude Code không lưu cuộc hội thoại của session này nên không tiếp tục được');
  }

  /** "Mở session": a new terminal running `claude --resume <session id>` in the session's folder. */
  async open(id: string): Promise<void> {
    const row = this.require(id);
    const cwd = this.cwdOf(row);
    this.requireTranscript(row);
    await this.deps.system.openTerminal(cwd, ['claude', '--resume', row.id]);
  }

  /**
   * Sends a message into the session. The answer arrives in the background; the returned chat
   * already shows the message.
   */
  /**
   * The agent answered a message of the dashboard ("Nhắn cho agent"). That is a turn of its own, so the
   * session stops again with a new stop time and its result asks for review again, even when the hooks of
   * that turn never reached the dashboard. A stop a hook reported after the message was sent is kept; a
   * message that was not delivered changes nothing.
   */
  private markAnswered(id: string, sentAt: string): void {
    const row = this.row(id);
    if (!row) return;
    const at = this.deps.clock.now().toISOString();
    const hooked = row.stopped_at !== null && row.stopped_at >= sentAt && row.turn === 'stopped';
    if (!hooked) {
      row.turn = 'stopped';
      row.stopped_at = at;
      // A session the user had closed is open again: the turn that was just answered is not covered by that close.
      row.ended = 0;
      row.end_reason = null;
    }
    row.updated_at = at;
    this.save(row);
    this.changed();
  }

  /** Runs a step after a message turn; the server may be shutting down by then, which is not worth a failure. */
  private finishTurn(step: () => unknown): void {
    try {
      step();
    } catch {
      // Nothing left to tell.
    }
  }

  send(id: string, text: string): SessionChatMessage[] {
    const row = this.require(id);
    const message = text.trim();
    if (!message) throw new SessionError('Tin nhắn trống');
    const { messenger } = this.deps;
    if (!messenger) throw new SessionError('Không gửi được tin nhắn ở chế độ này');
    if (this.pending.get(id)?.error === null) throw new SessionError('Agent đang xử lý tin nhắn trước');
    const cwd = this.cwdOf(row);
    this.requireTranscript(row);

    this.pending.set(id, { text: message, error: null });
    const sentAt = this.deps.clock.now().toISOString();
    void messenger
      .send({ sessionId: row.id, cwd, text: message })
      .then(
        () => {
          this.pending.delete(id);
          this.finishTurn(() => this.markAnswered(id, sentAt));
        },
        (error: unknown) => {
          const reason = error instanceof Error && error.message ? error.message : 'lỗi không rõ';
          this.pending.set(id, {
            text: message,
            error: `Không gửi được tin nhắn: ${reason.slice(0, 500)}`,
          });
        },
      )
      .then(() => {
        try {
          if (this.reading) this.refreshFromTranscript(id);
          this.changed();
        } catch {
          // The server is shutting down; nothing left to tell.
        }
      });
    return this.chat(id);
  }
}

import {
  criteriaKeys,
  type GradeCriteria,
  type GradeCriteriaUsage,
  type CriteriaChange,
  type GradeAction,
  type GradeEvidence,
  type GradeExtractItem,
  type GradeOneOnOne,
  type GradePhase,
  type GradeProposal,
  type GradeReqNote,
  type GradeReqResult,
  type GradeReqStatus,
  type GradeScore,
  type GradeSourceType,
  type GradeThreadMessage,
  type GradeNoteAuthor,
} from '@dev-cockpit/shared';
import type { DbHandle, Migration } from '../../db/database.js';

export const gradeMigrations: Migration[] = [
  {
    id: '0030_grade_members',
    sql: `CREATE TABLE grade_members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      track TEXT NOT NULL,
      level TEXT NOT NULL,
      full INTEGER NOT NULL,
      color TEXT NOT NULL,
      eval_window TEXT,
      position INTEGER NOT NULL
    );
    CREATE TABLE grade_scores (
      member_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      cur INTEGER,
      target INTEGER,
      PRIMARY KEY (member_id, topic_id)
    );
    CREATE TABLE grade_notes (
      member_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      text TEXT NOT NULL,
      PRIMARY KEY (member_id, topic_id)
    )`,
  },
  {
    id: '0031_grade_evaluation',
    sql: `CREATE TABLE grade_runs (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      period TEXT NOT NULL,
      number INTEGER NOT NULL,
      status TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      own_run_id TEXT,
      file TEXT,
      error TEXT
    );
    CREATE INDEX grade_runs_period ON grade_runs (member_id, period, number);
    CREATE TABLE grade_results (
      member_id TEXT NOT NULL,
      period TEXT NOT NULL,
      req_key TEXT NOT NULL,
      status TEXT NOT NULL,
      evidence TEXT NOT NULL,
      summary TEXT NOT NULL,
      PRIMARY KEY (member_id, period, req_key)
    );
    CREATE TABLE grade_proposals (
      member_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      conf TEXT NOT NULL,
      reason TEXT NOT NULL,
      PRIMARY KEY (member_id, topic_id)
    );
    CREATE TABLE grade_thread_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id TEXT NOT NULL,
      period TEXT NOT NULL,
      req_key TEXT NOT NULL,
      who TEXT NOT NULL,
      text TEXT NOT NULL,
      pending INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX grade_thread_key ON grade_thread_messages (member_id, period, req_key)`,
  },
  {
    id: '0032_grade_oneonones',
    sql: `CREATE TABLE grade_oneonones (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      date TEXT NOT NULL,
      file TEXT NOT NULL,
      review TEXT NOT NULL,
      next TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX grade_oneonones_member ON grade_oneonones (member_id, date DESC);
    CREATE TABLE grade_extracts (
      member_id TEXT PRIMARY KEY,
      file TEXT NOT NULL,
      date TEXT NOT NULL,
      items TEXT NOT NULL
    )`,
  },
  {
    id: '0033_grade_links',
    sql: `CREATE TABLE grade_actions (
      id TEXT PRIMARY KEY,
      period TEXT NOT NULL,
      name TEXT NOT NULL,
      src_type TEXT NOT NULL,
      src TEXT NOT NULL,
      extracting INTEGER NOT NULL DEFAULT 0,
      position INTEGER NOT NULL
    );
    CREATE INDEX grade_actions_period ON grade_actions (period, position);
    CREATE TABLE grade_steps (
      id TEXT PRIMARY KEY,
      action_id TEXT NOT NULL REFERENCES grade_actions (id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      phase TEXT NOT NULL,
      text TEXT NOT NULL,
      cite TEXT NOT NULL,
      topic_id TEXT
    );
    CREATE INDEX grade_steps_action ON grade_steps (action_id, position)`,
  },
  {
    id: '0034_grade_config',
    sql: `CREATE TABLE grade_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  },
  {
    id: '0035_grade_req_notes',
    // The column is called "author": BY is a keyword.
    sql: `CREATE TABLE grade_req_notes (
      member_id TEXT NOT NULL,
      req_key TEXT NOT NULL,
      text TEXT NOT NULL,
      author TEXT NOT NULL CHECK (author IN ('me', 'agent')),
      updated_at TEXT NOT NULL,
      PRIMARY KEY (member_id, req_key)
    )`,
  },
];

export interface MemberRow {
  id: string;
  name: string;
  track: string;
  level: string;
  full: boolean;
  color: string;
  window: string[] | null;
}

export interface RunRow {
  id: string;
  number: number;
  status: 'running' | 'done' | 'failed';
  startedAt: string;
  finishedAt: string | null;
}

export interface StoredExtract {
  file: string;
  date: string;
  items: GradeExtractItem[];
}

export interface StepInput {
  phase: GradePhase;
  text: string;
  cite: string;
  topic?: string | null;
}

const json = <T>(text: string): T => JSON.parse(text) as T;

/** SQL of the grade module. Every method reads the connection through `DbHandle.get()`. */
export class GradeRepo {
  constructor(private readonly db: DbHandle) {}

  // ---- members, scores, notes -------------------------------------------------------------

  members(): MemberRow[] {
    const rows = this.db.get().prepare('SELECT * FROM grade_members ORDER BY position').all() as {
      id: string;
      name: string;
      track: string;
      level: string;
      full: number;
      color: string;
      eval_window: string | null;
    }[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      track: row.track,
      level: row.level,
      full: row.full === 1,
      color: row.color,
      window: row.eval_window ? json<string[]>(row.eval_window) : null,
    }));
  }

  member(id: string): MemberRow | null {
    return this.members().find((member) => member.id === id) ?? null;
  }

  insertMember(member: Omit<MemberRow, 'window'>): void {
    const db = this.db.get();
    const { position } = db
      .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM grade_members')
      .get() as { position: number };
    db.prepare(
      'INSERT INTO grade_members (id, name, track, level, full, color, eval_window, position) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)',
    ).run(member.id, member.name, member.track, member.level, member.full ? 1 : 0, member.color, position);
  }

  updateMember(id: string, change: { track?: string; level?: string }): void {
    const db = this.db.get();
    if (change.track !== undefined)
      db.prepare('UPDATE grade_members SET track = ? WHERE id = ?').run(change.track, id);
    if (change.level !== undefined)
      db.prepare('UPDATE grade_members SET level = ? WHERE id = ?').run(change.level, id);
  }

  setWindow(id: string, levels: string[] | null): void {
    this.db
      .get()
      .prepare('UPDATE grade_members SET eval_window = ? WHERE id = ?')
      .run(levels ? JSON.stringify(levels) : null, id);
  }

  scores(): Record<string, Record<string, GradeScore>> {
    const rows = this.db.get().prepare('SELECT * FROM grade_scores').all() as {
      member_id: string;
      topic_id: string;
      cur: number | null;
      target: number | null;
    }[];
    const out: Record<string, Record<string, GradeScore>> = {};
    for (const row of rows) (out[row.member_id] ??= {})[row.topic_id] = { cur: row.cur, target: row.target };
    return out;
  }

  setScore(memberId: string, topicId: string, change: Partial<GradeScore>): void {
    const db = this.db.get();
    db.prepare(
      'INSERT OR IGNORE INTO grade_scores (member_id, topic_id, cur, target) VALUES (?, ?, NULL, NULL)',
    ).run(memberId, topicId);
    if (change.cur !== undefined)
      db.prepare('UPDATE grade_scores SET cur = ? WHERE member_id = ? AND topic_id = ?').run(
        change.cur,
        memberId,
        topicId,
      );
    if (change.target !== undefined)
      db.prepare('UPDATE grade_scores SET target = ? WHERE member_id = ? AND topic_id = ?').run(
        change.target,
        memberId,
        topicId,
      );
  }

  notes(memberId: string): Record<string, string> {
    const rows = this.db
      .get()
      .prepare('SELECT topic_id, text FROM grade_notes WHERE member_id = ?')
      .all(memberId) as { topic_id: string; text: string }[];
    return Object.fromEntries(rows.map((row) => [row.topic_id, row.text]));
  }

  setNote(memberId: string, topicId: string, text: string): void {
    const db = this.db.get();
    if (!text) {
      db.prepare('DELETE FROM grade_notes WHERE member_id = ? AND topic_id = ?').run(memberId, topicId);
      return;
    }
    db.prepare(
      `INSERT INTO grade_notes (member_id, topic_id, text) VALUES (?, ?, ?)
       ON CONFLICT (member_id, topic_id) DO UPDATE SET text = excluded.text`,
    ).run(memberId, topicId, text);
  }

  // ---- notes per requirement, settings kept by the module --------------------------------------

  reqNotes(memberId: string): Record<string, GradeReqNote> {
    const rows = this.db
      .get()
      .prepare('SELECT req_key, text, author FROM grade_req_notes WHERE member_id = ?')
      .all(memberId) as { req_key: string; text: string; author: GradeNoteAuthor }[];
    return Object.fromEntries(rows.map((row) => [row.req_key, { text: row.text, by: row.author }]));
  }

  setReqNote(memberId: string, key: string, text: string, author: GradeNoteAuthor, at: string): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO grade_req_notes (member_id, req_key, text, author, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (member_id, req_key)
         DO UPDATE SET text = excluded.text, author = excluded.author, updated_at = excluded.updated_at`,
      )
      .run(memberId, key, text, author, at);
  }

  deleteReqNote(memberId: string, key: string): void {
    this.db
      .get()
      .prepare('DELETE FROM grade_req_notes WHERE member_id = ? AND req_key = ?')
      .run(memberId, key);
  }

  config(key: string): string | null {
    const row = this.db.get().prepare('SELECT value FROM grade_config WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row?.value ?? null;
  }

  /** Null removes the setting. */
  setConfig(key: string, value: string | null, at: string): void {
    const db = this.db.get();
    if (value === null) {
      db.prepare('DELETE FROM grade_config WHERE key = ?').run(key);
      return;
    }
    db.prepare(
      `INSERT INTO grade_config (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).run(key, value, at);
  }

  /** How many times the criteria were saved (or imported); 0 while the sample is in use. */
  criteriaRev(): number {
    return Number(this.config('criteria_rev') ?? 0) || 0;
  }

  /**
   * Which requirements and topics of `criteria` hold data in any period and any table, i.e. what removing
   * them would lose: results, discussions and notes; scores, general notes, proposals and step links.
   */
  criteriaUsage(criteria: GradeCriteria): GradeCriteriaUsage {
    const db = this.db.get();
    const known = criteriaKeys(criteria);
    const topics = new Set(
      [...criteria.tabs.org.topics, ...criteria.tabs.prod.topics].map((topic) => topic.id),
    );
    const column = (sql: string, name: string): string[] =>
      (db.prepare(sql).all() as Record<string, string>[]).map((row) => row[name] ?? '');
    const reqKeys = new Set([
      ...column('SELECT DISTINCT req_key FROM grade_results', 'req_key'),
      ...column('SELECT DISTINCT req_key FROM grade_thread_messages', 'req_key'),
      ...column('SELECT DISTINCT req_key FROM grade_req_notes', 'req_key'),
    ]);
    const topicIds = new Set([
      ...column(
        'SELECT DISTINCT topic_id FROM grade_scores WHERE cur IS NOT NULL OR target IS NOT NULL',
        'topic_id',
      ),
      ...column("SELECT DISTINCT topic_id FROM grade_notes WHERE TRIM(text) <> ''", 'topic_id'),
      ...column('SELECT DISTINCT topic_id FROM grade_proposals', 'topic_id'),
      ...column('SELECT DISTINCT topic_id FROM grade_steps WHERE topic_id IS NOT NULL', 'topic_id'),
    ]);
    return {
      reqKeys: [...reqKeys].filter((key) => known.has(key)).sort(),
      topicIds: [...topicIds].filter((id) => topics.has(id)).sort(),
    };
  }

  /** Stores criteria without moving any data, e.g. the ones imported from the old file. */
  importCriteria(criteria: GradeCriteria, at: string): void {
    this.db.get().transaction(() => {
      this.setConfig('criteria', JSON.stringify(criteria), at);
      this.setConfig('criteria_rev', String(this.criteriaRev() + 1), at);
      this.sweep(criteria);
    })();
  }

  /**
   * Removes what hangs on requirements and topics the criteria do not have: leftovers of the times the
   * criteria file was edited by hand. They must never land on a requirement or topic that takes the key later.
   */
  private sweep(criteria: GradeCriteria): void {
    const db = this.db.get();
    const known = criteriaKeys(criteria);
    for (const table of ['grade_results', 'grade_thread_messages', 'grade_req_notes']) {
      const stored = db.prepare(`SELECT DISTINCT req_key FROM ${table}`).all() as { req_key: string }[];
      for (const { req_key } of stored)
        if (!known.has(req_key)) db.prepare(`DELETE FROM ${table} WHERE req_key = ?`).run(req_key);
    }
    const topics = new Set(
      [...criteria.tabs.org.topics, ...criteria.tabs.prod.topics].map((topic) => topic.id),
    );
    for (const table of ['grade_scores', 'grade_notes', 'grade_proposals']) {
      const stored = db.prepare(`SELECT DISTINCT topic_id FROM ${table}`).all() as { topic_id: string }[];
      for (const { topic_id } of stored)
        if (!topics.has(topic_id)) db.prepare(`DELETE FROM ${table} WHERE topic_id = ?`).run(topic_id);
    }
    const steps = db
      .prepare('SELECT DISTINCT topic_id FROM grade_steps WHERE topic_id IS NOT NULL')
      .all() as {
      topic_id: string;
    }[];
    for (const { topic_id } of steps)
      if (!topics.has(topic_id))
        db.prepare('UPDATE grade_steps SET topic_id = NULL WHERE topic_id = ?').run(topic_id);
  }

  /** The own run ("Agent & phase") of the newest finished evaluation of a member, if it has one. */
  latestOwnRunId(memberId: string): string | null {
    const row = this.db
      .get()
      .prepare(
        `SELECT own_run_id FROM grade_runs WHERE member_id = ? AND status = 'done' AND own_run_id IS NOT NULL
         ORDER BY finished_at DESC, rowid DESC LIMIT 1`,
      )
      .get(memberId) as { own_run_id: string } | undefined;
    return row?.own_run_id ?? null;
  }

  /** True while an evaluation runs, in any period. */
  hasRunningRun(): boolean {
    return (
      this.db.get().prepare("SELECT 1 FROM grade_runs WHERE status = 'running' LIMIT 1").get() !== undefined
    );
  }

  /** True while an agent still has to answer a message of a discussion. */
  hasPendingThread(): boolean {
    return (
      this.db.get().prepare('SELECT 1 FROM grade_thread_messages WHERE pending = 1 LIMIT 1').get() !==
      undefined
    );
  }

  /**
   * Stores new criteria and moves everything that hangs on the old ones, all or nothing: members follow
   * renamed levels and tracks, requirement data follows its new key (or goes when the requirement is gone),
   * and data of topics that no longer exist is removed.
   */
  applyCriteriaChange(saved: GradeCriteria, change: CriteriaChange, at: string): void {
    const db = this.db.get();
    db.transaction(() => {
      // Leftovers first: they could collide with, or be taken over by, a requirement that moves or is added.
      this.sweep(saved);
      this.setConfig('criteria', JSON.stringify(change.criteria), at);
      this.setConfig('criteria_rev', String(this.criteriaRev() + 1), at);

      const levelRenames = new Map(Object.entries(change.levelRenames));
      const trackRenames = new Map(Object.entries(change.trackRenames));
      const order = change.criteria.levels;
      const members = db.prepare('SELECT id, level, track, eval_window FROM grade_members').all() as {
        id: string;
        level: string;
        track: string;
        eval_window: string | null;
      }[];
      const updateMember = db.prepare(
        'UPDATE grade_members SET level = ?, track = ?, eval_window = ? WHERE id = ?',
      );
      // Computed here, not in SQL, so two levels that swap names stay right.
      for (const member of members) {
        const window = member.eval_window
          ? json<string[]>(member.eval_window)
              .map((level) => levelRenames.get(level) ?? level)
              .filter((level) => order.includes(level))
              .sort((a, b) => order.indexOf(a) - order.indexOf(b))
          : null;
        updateMember.run(
          levelRenames.get(member.level) ?? member.level,
          trackRenames.get(member.track) ?? member.track,
          window ? JSON.stringify(window) : null,
          member.id,
        );
      }

      // A temporary prefix keeps a key that moves onto the old place of another one from colliding with it.
      for (const table of ['grade_results', 'grade_thread_messages', 'grade_req_notes']) {
        for (const [from, to] of Object.entries(change.keyMap)) {
          if (to === null) db.prepare(`DELETE FROM ${table} WHERE req_key = ?`).run(from);
          else db.prepare(`UPDATE ${table} SET req_key = '~' || ? WHERE req_key = ?`).run(to, from);
        }
        db.prepare(`UPDATE ${table} SET req_key = substr(req_key, 2) WHERE req_key LIKE '~%'`).run();
      }
      this.sweep(change.criteria);
    })();
  }

  // ---- evaluation runs, results, proposals -------------------------------------------------

  runs(memberId: string, period: string): RunRow[] {
    const rows = this.db
      .get()
      .prepare('SELECT * FROM grade_runs WHERE member_id = ? AND period = ? ORDER BY number')
      .all(memberId, period) as {
      id: string;
      number: number;
      status: RunRow['status'];
      started_at: string;
      finished_at: string | null;
    }[];
    return rows.map((row) => ({
      id: row.id,
      number: row.number,
      status: row.status,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
    }));
  }

  insertRun(run: {
    id: string;
    memberId: string;
    period: string;
    number: number;
    status: RunRow['status'];
    startedAt: string;
    finishedAt?: string | null;
    file?: string | null;
  }): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO grade_runs (id, member_id, period, number, status, started_at, finished_at, file)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        run.id,
        run.memberId,
        run.period,
        run.number,
        run.status,
        run.startedAt,
        run.finishedAt ?? null,
        run.file ?? null,
      );
  }

  finishRun(
    id: string,
    change: {
      status: 'done' | 'failed';
      finishedAt: string;
      ownRunId?: string;
      file?: string;
      error?: string;
    },
  ): void {
    this.db
      .get()
      .prepare(
        'UPDATE grade_runs SET status = ?, finished_at = ?, own_run_id = ?, file = ?, error = ? WHERE id = ?',
      )
      .run(
        change.status,
        change.finishedAt,
        change.ownRunId ?? null,
        change.file ?? null,
        change.error ?? null,
        id,
      );
  }

  /** Marks everything that was still in progress when the server stopped. Returns true if anything changed. */
  failInterrupted(at: string): boolean {
    const db = this.db.get();
    const runs = db
      .prepare(`UPDATE grade_runs SET status = 'failed', finished_at = ?, error = ? WHERE status = 'running'`)
      .run(at, 'Server dừng khi agent đang chạy');
    const threads = db
      .prepare('UPDATE grade_thread_messages SET text = ?, pending = 0 WHERE pending = 1')
      .run('Server dừng trước khi agent trả lời xong.');
    const actions = db.prepare('DELETE FROM grade_actions WHERE extracting = 1').run();
    return runs.changes + threads.changes + actions.changes > 0;
  }

  results(memberId: string, period: string): Record<string, GradeReqResult> {
    const rows = this.db
      .get()
      .prepare('SELECT * FROM grade_results WHERE member_id = ? AND period = ?')
      .all(memberId, period) as {
      req_key: string;
      status: GradeReqStatus;
      evidence: string;
      summary: string;
    }[];
    return Object.fromEntries(
      rows.map((row) => [
        row.req_key,
        {
          status: row.status,
          evidence: json<GradeEvidence[]>(row.evidence),
          summary: json<string[]>(row.summary),
        },
      ]),
    );
  }

  setResult(memberId: string, period: string, key: string, result: GradeReqResult): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO grade_results (member_id, period, req_key, status, evidence, summary) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (member_id, period, req_key)
         DO UPDATE SET status = excluded.status, evidence = excluded.evidence, summary = excluded.summary`,
      )
      .run(
        memberId,
        period,
        key,
        result.status,
        JSON.stringify(result.evidence),
        JSON.stringify(result.summary),
      );
  }

  proposals(memberId: string): Record<string, GradeProposal> {
    const rows = this.db.get().prepare('SELECT * FROM grade_proposals WHERE member_id = ?').all(memberId) as {
      topic_id: string;
      score: number;
      conf: string;
      reason: string;
    }[];
    return Object.fromEntries(
      rows.map((row) => [row.topic_id, { score: row.score, conf: row.conf, reason: row.reason }]),
    );
  }

  replaceProposals(memberId: string, proposals: Record<string, GradeProposal>): void {
    const db = this.db.get();
    db.prepare('DELETE FROM grade_proposals WHERE member_id = ?').run(memberId);
    const insert = db.prepare(
      'INSERT INTO grade_proposals (member_id, topic_id, score, conf, reason) VALUES (?, ?, ?, ?, ?)',
    );
    for (const [topicId, proposal] of Object.entries(proposals))
      insert.run(memberId, topicId, proposal.score, proposal.conf, proposal.reason);
  }

  removeProposal(memberId: string, topicId: string): void {
    this.db
      .get()
      .prepare('DELETE FROM grade_proposals WHERE member_id = ? AND topic_id = ?')
      .run(memberId, topicId);
  }

  // ---- threads -----------------------------------------------------------------------------

  threads(memberId: string, period: string): Record<string, GradeThreadMessage[]> {
    const rows = this.db
      .get()
      .prepare('SELECT * FROM grade_thread_messages WHERE member_id = ? AND period = ? ORDER BY id')
      .all(memberId, period) as { req_key: string; who: 'me' | 'agent'; text: string; pending: number }[];
    const out: Record<string, GradeThreadMessage[]> = {};
    for (const row of rows)
      (out[row.req_key] ??= []).push({ who: row.who, text: row.text, pending: row.pending === 1 });
    return out;
  }

  addThreadMessage(
    memberId: string,
    period: string,
    key: string,
    message: { who: 'me' | 'agent'; text: string; pending?: boolean; at: string },
  ): number {
    const result = this.db
      .get()
      .prepare(
        'INSERT INTO grade_thread_messages (member_id, period, req_key, who, text, pending, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(memberId, period, key, message.who, message.text, message.pending ? 1 : 0, message.at);
    return Number(result.lastInsertRowid);
  }

  fillThreadMessage(id: number, text: string): void {
    this.db
      .get()
      .prepare('UPDATE grade_thread_messages SET text = ?, pending = 0 WHERE id = ?')
      .run(text, id);
  }

  // ---- 1on1 --------------------------------------------------------------------------------

  oneOnOnes(): Record<string, GradeOneOnOne[]> {
    const rows = this.db
      .get()
      .prepare('SELECT * FROM grade_oneonones ORDER BY date DESC, created_at DESC, rowid DESC')
      .all() as {
      id: string;
      member_id: string;
      date: string;
      file: string;
      review: string;
      next: string;
      notes: string;
    }[];
    const out: Record<string, GradeOneOnOne[]> = {};
    for (const row of rows)
      (out[row.member_id] ??= []).push({
        id: row.id,
        date: row.date,
        file: row.file,
        review: json<GradeOneOnOne['review']>(row.review),
        next: json<string[]>(row.next),
        notes: json<string[]>(row.notes),
      });
    return out;
  }

  insertOneOnOne(memberId: string, entry: GradeOneOnOne, createdAt: string): void {
    this.db
      .get()
      .prepare(
        'INSERT INTO grade_oneonones (id, member_id, date, file, review, next, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        entry.id,
        memberId,
        entry.date,
        entry.file,
        JSON.stringify(entry.review),
        JSON.stringify(entry.next),
        JSON.stringify(entry.notes),
        createdAt,
      );
  }

  extracts(): Record<string, StoredExtract> {
    const rows = this.db.get().prepare('SELECT * FROM grade_extracts').all() as {
      member_id: string;
      file: string;
      date: string;
      items: string;
    }[];
    return Object.fromEntries(
      rows.map((row) => [
        row.member_id,
        { file: row.file, date: row.date, items: json<GradeExtractItem[]>(row.items) },
      ]),
    );
  }

  setExtract(memberId: string, extract: StoredExtract | null): void {
    const db = this.db.get();
    db.prepare('DELETE FROM grade_extracts WHERE member_id = ?').run(memberId);
    if (extract)
      db.prepare('INSERT INTO grade_extracts (member_id, file, date, items) VALUES (?, ?, ?, ?)').run(
        memberId,
        extract.file,
        extract.date,
        JSON.stringify(extract.items),
      );
  }

  // ---- links -------------------------------------------------------------------------------

  actions(period: string): GradeAction[] {
    const db = this.db.get();
    const actions = db
      .prepare('SELECT * FROM grade_actions WHERE period = ? ORDER BY position')
      .all(period) as {
      id: string;
      name: string;
      src_type: GradeSourceType;
      src: string;
      extracting: number;
    }[];
    const steps = db.prepare('SELECT * FROM grade_steps WHERE action_id = ? ORDER BY position');
    return actions.map((action) => ({
      id: action.id,
      name: action.name,
      srcType: action.src_type,
      src: action.src,
      extracting: action.extracting === 1,
      steps: (
        steps.all(action.id) as {
          id: string;
          phase: GradePhase;
          text: string;
          cite: string;
          topic_id: string | null;
        }[]
      ).map((step) => ({
        id: step.id,
        phase: step.phase,
        text: step.text,
        cite: step.cite,
        topic: step.topic_id,
      })),
    }));
  }

  action(id: string): { id: string; period: string; src: string; srcType: GradeSourceType } | null {
    const row = this.db
      .get()
      .prepare('SELECT id, period, src, src_type FROM grade_actions WHERE id = ?')
      .get(id) as { id: string; period: string; src: string; src_type: GradeSourceType } | undefined;
    return row ? { id: row.id, period: row.period, src: row.src, srcType: row.src_type } : null;
  }

  insertAction(action: {
    id: string;
    period: string;
    name: string;
    srcType: GradeSourceType;
    src: string;
    extracting: boolean;
  }): void {
    const db = this.db.get();
    const { position } = db
      .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM grade_actions WHERE period = ?')
      .get(action.period) as { position: number };
    db.prepare(
      'INSERT INTO grade_actions (id, period, name, src_type, src, extracting, position) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(
      action.id,
      action.period,
      action.name,
      action.srcType,
      action.src,
      action.extracting ? 1 : 0,
      position,
    );
  }

  /** Stores the steps of an action (ids `<action>s<n>`) and ends its "extracting" state. */
  setSteps(actionId: string, name: string | null, steps: StepInput[], firstIndex = 0): void {
    const db = this.db.get();
    db.prepare('DELETE FROM grade_steps WHERE action_id = ?').run(actionId);
    const insert = db.prepare(
      'INSERT INTO grade_steps (id, action_id, position, phase, text, cite, topic_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    steps.forEach((step, index) =>
      insert.run(
        `${actionId}s${index + firstIndex}`,
        actionId,
        index,
        step.phase,
        step.text,
        step.cite,
        step.topic ?? null,
      ),
    );
    db.prepare('UPDATE grade_actions SET extracting = 0, name = COALESCE(?, name) WHERE id = ?').run(
      name,
      actionId,
    );
  }

  removeAction(id: string): boolean {
    return this.db.get().prepare('DELETE FROM grade_actions WHERE id = ?').run(id).changes > 0;
  }

  setStepTopic(stepId: string, topicId: string | null): boolean {
    return (
      this.db.get().prepare('UPDATE grade_steps SET topic_id = ? WHERE id = ?').run(topicId, stepId).changes >
      0
    );
  }
}

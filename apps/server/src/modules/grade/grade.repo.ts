import type {
  GradeAction,
  GradeEvidence,
  GradeExtractItem,
  GradeOneOnOne,
  GradePhase,
  GradeProposal,
  GradeReqResult,
  GradeReqStatus,
  GradeScore,
  GradeSourceType,
  GradeThreadMessage,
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

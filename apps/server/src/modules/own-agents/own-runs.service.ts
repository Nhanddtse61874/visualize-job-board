import { randomUUID } from 'node:crypto';
import type {
  EffortLevel,
  ModelName,
  OwnAgentId,
  OwnRun,
  OwnRunKind,
  OwnRunStatus,
} from '@dev-cockpit/shared';
import { OWN_RUN_KEYS } from '@dev-cockpit/shared';
import type { DbHandle, Migration } from '../../db/database.js';
import type { EventBus } from '../../realtime/event-bus.js';

export const ownRunsMigrations: Migration[] = [
  {
    id: '0003_own_runs',
    sql: `CREATE TABLE own_runs (
      id TEXT PRIMARY KEY,
      agent TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      job TEXT,
      status TEXT NOT NULL,
      model TEXT NOT NULL,
      effort TEXT NOT NULL,
      started_at TEXT NOT NULL,
      duration_ms INTEGER,
      tokens INTEGER,
      cost_usd REAL,
      context_percent INTEGER,
      session_id TEXT,
      outputs TEXT NOT NULL,
      end_text TEXT,
      error TEXT
    );
    CREATE INDEX own_runs_started_at ON own_runs (started_at DESC)`,
  },
];

interface OwnRunRow {
  id: string;
  agent: OwnAgentId;
  kind: OwnRunKind;
  title: string;
  job: string | null;
  status: OwnRunStatus;
  model: ModelName;
  effort: EffortLevel;
  started_at: string;
  duration_ms: number | null;
  tokens: number | null;
  cost_usd: number | null;
  context_percent: number | null;
  session_id: string | null;
  outputs: string;
  end_text: string | null;
  error: string | null;
}

export interface StartRunInput {
  agent: OwnAgentId;
  kind: OwnRunKind;
  title: string;
  job?: string | null;
  model: ModelName;
  effort: EffortLevel;
  startedAt: Date;
}

export interface FinishRunInput {
  durationMs: number;
  tokens: number;
  costUsd: number;
  contextPercent: number;
  sessionId: string | null;
  outputs?: string[];
  end?: string | null;
}

/** The ledger of dashboard agent runs. Every run of Supervisor, Scribe, Planner or Assistant is one row. */
export class OwnRunsService {
  constructor(
    private readonly db: DbHandle,
    private readonly bus: EventBus,
  ) {}

  /** Newest first. */
  list(): OwnRun[] {
    const rows = this.db
      .get()
      .prepare('SELECT * FROM own_runs ORDER BY started_at DESC, rowid DESC')
      .all() as OwnRunRow[];
    return rows.map(toRun);
  }

  get(id: string): OwnRun | null {
    const row = this.db.get().prepare('SELECT * FROM own_runs WHERE id = ?').get(id) as OwnRunRow | undefined;
    return row ? toRun(row) : null;
  }

  start(input: StartRunInput): OwnRun {
    return this.insert({
      id: randomUUID(),
      agent: input.agent,
      kind: input.kind,
      key: OWN_RUN_KEYS[input.kind],
      title: input.title,
      job: input.job ?? null,
      status: 'running',
      model: input.model,
      effort: input.effort,
      startedAt: input.startedAt.toISOString(),
      durationMs: null,
      tokens: null,
      costUsd: null,
      contextPercent: null,
      sessionId: null,
      outputs: [],
      end: null,
      error: null,
    });
  }

  /** Stores a complete run as is; used for the sample runs of demo mode. */
  insert(run: OwnRun): OwnRun {
    this.db
      .get()
      .prepare(
        `INSERT INTO own_runs (id, agent, kind, title, job, status, model, effort, started_at, duration_ms,
           tokens, cost_usd, context_percent, session_id, outputs, end_text, error)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        run.id,
        run.agent,
        run.kind,
        run.title,
        run.job,
        run.status,
        run.model,
        run.effort,
        run.startedAt,
        run.durationMs,
        run.tokens,
        run.costUsd,
        run.contextPercent,
        run.sessionId,
        JSON.stringify(run.outputs),
        run.end,
        run.error,
      );
    this.changed();
    return run;
  }

  /**
   * The agent answered. `waiting`: its proposal waits for the user to accept it (a Planner plan update,
   * a Supervisor score) and the run stays open until `settle`.
   */
  finish(id: string, result: FinishRunInput, status: 'done' | 'waiting' = 'done'): OwnRun {
    this.db
      .get()
      .prepare(
        `UPDATE own_runs SET status = ?, duration_ms = ?, tokens = ?, cost_usd = ?, context_percent = ?,
           session_id = ?, outputs = ?, end_text = ? WHERE id = ?`,
      )
      .run(
        status,
        result.durationMs,
        result.tokens,
        result.costUsd,
        result.contextPercent,
        result.sessionId,
        JSON.stringify(result.outputs ?? []),
        result.end ?? null,
        id,
      );
    return this.after(id);
  }

  /** The user dealt with the proposal of a run that was waiting for them; `end` replaces the END text when given. */
  settle(id: string, end?: string): OwnRun | null {
    const run = this.get(id);
    if (!run || run.status !== 'waiting') return run;
    this.db
      .get()
      .prepare(`UPDATE own_runs SET status = 'done', end_text = ? WHERE id = ?`)
      .run(end ?? run.end, id);
    return this.after(id);
  }

  /**
   * A finished run whose proposal is still open goes back to waiting (used at startup, for runs finished before
   * runs could wait). A run in any other state is left as it is, so calling it again changes nothing.
   */
  holdForUser(id: string, end?: string): OwnRun | null {
    const run = this.get(id);
    if (!run || run.status !== 'done') return run;
    this.db
      .get()
      .prepare(`UPDATE own_runs SET status = 'waiting', end_text = ? WHERE id = ?`)
      .run(end ?? run.end, id);
    return this.after(id);
  }

  /** Runs whose proposal waits for the user, newest first. */
  waiting(kind: OwnRunKind): OwnRun[] {
    return this.list().filter((run) => run.kind === kind && run.status === 'waiting');
  }

  /** Marks a finished run as running again: the next answer of a continued session is added to it. */
  reopen(id: string): OwnRun {
    this.db.get().prepare(`UPDATE own_runs SET status = 'running', error = NULL WHERE id = ?`).run(id);
    return this.after(id);
  }

  /** Adds what the run produced once the caller has stored it (e.g. the names of the log files). */
  describe(id: string, outputs: string[], end: string | null): OwnRun {
    this.db
      .get()
      .prepare('UPDATE own_runs SET outputs = ?, end_text = ? WHERE id = ?')
      .run(JSON.stringify(outputs), end, id);
    return this.after(id);
  }

  fail(id: string, error: string, durationMs: number): OwnRun {
    this.db
      .get()
      .prepare(`UPDATE own_runs SET status = 'failed', error = ?, duration_ms = ? WHERE id = ?`)
      .run(error, durationMs, id);
    return this.after(id);
  }

  /** Runs that were still marked running when the server stopped can never finish. */
  failInterrupted(): void {
    const result = this.db
      .get()
      .prepare(`UPDATE own_runs SET status = 'failed', error = ? WHERE status = 'running'`)
      .run('Server dừng khi agent đang chạy');
    if (result.changes > 0) this.changed();
  }

  private after(id: string): OwnRun {
    const run = this.get(id);
    if (!run) throw new Error(`Unknown run: ${id}`);
    this.changed();
    return run;
  }

  private changed(): void {
    this.bus.publish('own-runs.changed', this.list());
  }
}

function toRun(row: OwnRunRow): OwnRun {
  return {
    id: row.id,
    agent: row.agent,
    kind: row.kind,
    key: OWN_RUN_KEYS[row.kind],
    title: row.title,
    job: row.job,
    status: row.status,
    model: row.model,
    effort: row.effort,
    startedAt: row.started_at,
    durationMs: row.duration_ms,
    tokens: row.tokens,
    costUsd: row.cost_usd,
    contextPercent: row.context_percent,
    sessionId: row.session_id,
    outputs: JSON.parse(row.outputs) as string[],
    end: row.end_text,
    error: row.error,
  };
}

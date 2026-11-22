import type { ModelName } from '@dev-cockpit/shared';
import type { DbHandle, Migration } from '../../db/database.js';

export const agentSessionsMigrations: Migration[] = [
  {
    id: '0070_agent_sessions',
    sql: `CREATE TABLE agent_sessions (
      key TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      run_id TEXT NOT NULL,
      day TEXT NOT NULL,
      model TEXT NOT NULL,
      context_tokens INTEGER NOT NULL,
      context_window INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  },
];

/** A Claude session a job may continue instead of starting a new one. */
export interface AgentSession {
  key: string;
  sessionId: string;
  /** The run that recorded the session's last answer. */
  runId: string;
  /** Local day (YYYY-MM-DD) the session was last used. */
  day: string;
  model: ModelName;
  /** Tokens in the context window after the last answer; 0 when unknown. */
  contextTokens: number;
  /** Size of the model's context window; 0 when unknown. */
  contextWindow: number;
}

/** Context in use above which a session is not continued: 300k tokens, or 70% of a smaller window. */
export const CONTEXT_LIMIT_TOKENS = 300_000;
export const CONTEXT_LIMIT_SHARE = 0.7;

export function contextLimit(contextWindow: number): number {
  return contextWindow > 0
    ? Math.min(CONTEXT_LIMIT_TOKENS, Math.floor(contextWindow * CONTEXT_LIMIT_SHARE))
    : CONTEXT_LIMIT_TOKENS;
}

interface Row {
  key: string;
  session_id: string;
  run_id: string;
  day: string;
  model: ModelName;
  context_tokens: number;
  context_window: number;
}

/** The sessions that jobs continue, one per job key (e.g. the Assistant's conversation, the Planner of a task). */
export class AgentSessionsRepo {
  constructor(private readonly db: DbHandle) {}

  get(key: string): AgentSession | null {
    const row = this.db.get().prepare('SELECT * FROM agent_sessions WHERE key = ?').get(key) as
      Row | undefined;
    return row
      ? {
          key: row.key,
          sessionId: row.session_id,
          runId: row.run_id,
          day: row.day,
          model: row.model,
          contextTokens: row.context_tokens,
          contextWindow: row.context_window,
        }
      : null;
  }

  save(session: AgentSession, now: Date): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO agent_sessions (key, session_id, run_id, day, model, context_tokens, context_window, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET session_id = excluded.session_id, run_id = excluded.run_id,
           day = excluded.day, model = excluded.model, context_tokens = excluded.context_tokens,
           context_window = excluded.context_window, updated_at = excluded.updated_at`,
      )
      .run(
        session.key,
        session.sessionId,
        session.runId,
        session.day,
        session.model,
        session.contextTokens,
        session.contextWindow,
        now.toISOString(),
      );
  }

  forget(key: string): void {
    this.db.get().prepare('DELETE FROM agent_sessions WHERE key = ?').run(key);
  }
}

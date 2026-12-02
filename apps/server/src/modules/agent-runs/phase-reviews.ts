import type { DbHandle, Migration } from '../../db/database.js';
import type { KvRepo } from '../../db/kv.repo.js';

export const phaseReviewsMigrations: Migration[] = [
  {
    id: '0090_phase_reviews',
    sql: 'CREATE TABLE phase_reviews (subject TEXT PRIMARY KEY, approved_at TEXT NOT NULL)',
  },
];

const SINCE_KEY = 'agent-runs.reviews-since';

/** "Duyệt kết quả": when the user accepted what a stopped session produced. Only a mark on the dashboard. */
export class PhaseReviewsRepo {
  constructor(
    private readonly db: DbHandle,
    private readonly kv: KvRepo,
  ) {}

  /** The moment reviews began, remembered from the first call: phases that stopped earlier count as accepted. */
  since(now: Date): string {
    const stored = this.kv.read(SINCE_KEY);
    if (typeof stored === 'string') return stored;
    const first = now.toISOString();
    this.kv.write(SINCE_KEY, first);
    return first;
  }

  approvals(): Map<string, string> {
    const rows = this.db.get().prepare('SELECT subject, approved_at FROM phase_reviews').all() as {
      subject: string;
      approved_at: string;
    }[];
    return new Map(rows.map((row) => [row.subject, row.approved_at]));
  }

  approve(subject: string, at: string): void {
    this.db
      .get()
      .prepare(
        `INSERT INTO phase_reviews (subject, approved_at) VALUES (?, ?)
         ON CONFLICT(subject) DO UPDATE SET approved_at = excluded.approved_at`,
      )
      .run(subject, at);
  }
}

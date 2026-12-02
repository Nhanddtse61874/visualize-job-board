import { afterEach, describe, expect, it } from 'vitest';
import { DbHandle, IN_MEMORY, migrate } from '../../db/database.js';
import { KvRepo, kvMigrations } from '../../db/kv.repo.js';
import { PhaseReviewsRepo, phaseReviewsMigrations } from './phase-reviews.js';

const dbs: DbHandle[] = [];
afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
});

function repos() {
  const db = new DbHandle(IN_MEMORY);
  dbs.push(db);
  migrate(db.get(), [...kvMigrations, ...phaseReviewsMigrations]);
  const kv = new KvRepo(db);
  return { kv, reviews: new PhaseReviewsRepo(db, kv) };
}

describe('PhaseReviewsRepo', () => {
  it('remembers when reviews started, once', () => {
    const { kv, reviews } = repos();
    const first = new Date(2026, 10, 20, 9, 0);
    expect(reviews.since(first)).toBe(first.toISOString());
    expect(reviews.since(new Date(2026, 10, 21, 9, 0))).toBe(first.toISOString());
    expect(kv.read('agent-runs.reviews-since')).toBe(first.toISOString());
  });

  it('keeps the latest approval per session', () => {
    const { reviews } = repos();
    reviews.approve('s1', 'A');
    reviews.approve('s1', 'B');
    reviews.approve('s2', 'C');
    expect(reviews.approvals()).toEqual(
      new Map([
        ['s1', 'B'],
        ['s2', 'C'],
      ]),
    );
  });
});

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fixedClock } from '../../clock.js';
import { DbHandle, IN_MEMORY, migrate } from '../../db/database.js';
import { EventBus } from '../../realtime/event-bus.js';
import { makeTempHome } from '../../test/temp-home.js';
import { TeamsService, teamsMigrations } from './teams.service.js';

const temp = makeTempHome();
afterEach(() => temp.cleanup());

function makeDb(): DbHandle {
  const db = new DbHandle(IN_MEMORY);
  migrate(db.get(), teamsMigrations);
  return db;
}

const serviceAt = (db: DbHandle, at: Date): TeamsService =>
  new TeamsService(db, new EventBus(), { openTerminal: async () => undefined }, fixedClock(at));

function makePlugin(): string {
  const dir = path.join(temp.create(), 'aidd-game');
  mkdirSync(path.join(dir, 'agents'), { recursive: true });
  writeFileSync(path.join(dir, 'agents', 'qa.md'), '---\nname: qa\nmodel: opus\n---\n');
  return dir;
}

describe('TeamsService clock', () => {
  it('stamps a new team and a rescan with the time of the clock', () => {
    const db = makeDb();
    const at = new Date(2030, 4, 6, 7, 8);
    const added = serviceAt(db, at).add(makePlugin());
    expect(added[0]?.scannedAt).toBe(at.toISOString());

    const later = new Date(2031, 0, 2, 3, 4);
    const rescanned = serviceAt(db, later).rescan('aidd-game');
    expect(rescanned[0]?.scannedAt).toBe(later.toISOString());
  });
});

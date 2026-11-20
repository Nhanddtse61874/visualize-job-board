import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTempHome } from '../test/temp-home.js';
import { migrate, openDatabase, type Migration } from './database.js';

const temp = makeTempHome();
afterEach(() => temp.cleanup());

const first: Migration = { id: '0001_a', sql: 'CREATE TABLE a (v TEXT)' };
const second: Migration = { id: '0002_b', sql: 'CREATE TABLE b (v TEXT)' };

describe('migrate', () => {
  it('applies migrations in id order regardless of input order', () => {
    const db = openDatabase(path.join(temp.create(), 'data.db'));
    expect(migrate(db, [second, first])).toEqual(['0001_a', '0002_b']);
    db.close();
  });

  it('applies each migration only once and keeps data across reopen', () => {
    const file = path.join(temp.create(), 'data.db');
    let db = openDatabase(file);
    migrate(db, [first]);
    db.prepare('INSERT INTO a (v) VALUES (?)').run('kept');
    db.close();

    db = openDatabase(file);
    expect(migrate(db, [first, second])).toEqual(['0002_b']);
    expect(db.prepare('SELECT v FROM a').all()).toEqual([{ v: 'kept' }]);
    db.close();
  });

  it('rolls back a failing migration and does not record it', () => {
    const db = openDatabase(path.join(temp.create(), 'data.db'));
    const broken: Migration = { id: '0003_c', sql: 'CREATE TABLE c (v TEXT); THIS IS NOT SQL;' };
    expect(() => migrate(db, [broken])).toThrow();
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'c'").all()).toEqual([]);
    expect(db.prepare('SELECT id FROM schema_migrations').all()).toEqual([]);
    db.close();
  });

  it('rejects duplicate ids', () => {
    const db = openDatabase(path.join(temp.create(), 'data.db'));
    expect(() => migrate(db, [first, first])).toThrow('Duplicate migration id');
    db.close();
  });
});

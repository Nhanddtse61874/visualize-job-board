import { rmSync } from 'node:fs';
import Database from 'better-sqlite3';

export type Db = Database.Database;

export interface Migration {
  /** Sortable, unique id, e.g. `0001_settings`. Never rename one that has shipped. */
  id: string;
  sql: string;
}

export const IN_MEMORY = ':memory:';

export function openDatabase(filePath: string): Db {
  const db = new Database(filePath);
  if (filePath !== IN_MEMORY) db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
}

/**
 * The open database. Code reads it through `get()` on every use, never keeping the connection,
 * because the file can be moved to another folder while the server runs.
 */
export class DbHandle {
  private db: Db;

  constructor(private filePath: string) {
    this.db = openDatabase(filePath);
  }

  get(): Db {
    return this.db;
  }

  get file(): string {
    return this.filePath;
  }

  /** Copies the database to `newFile`, continues on the copy and removes the old file. */
  moveTo(newFile: string): void {
    if (this.filePath === IN_MEMORY) throw new Error('An in-memory database cannot be moved');
    const oldFile = this.filePath;
    this.db.prepare('VACUUM INTO ?').run(newFile);
    this.db.close();
    this.db = openDatabase(newFile);
    this.filePath = newFile;
    for (const suffix of ['', '-wal', '-shm']) rmSync(oldFile + suffix, { force: true });
  }

  close(): void {
    this.db.close();
  }
}

/** Applies pending migrations in id order, each exactly once. Returns the ids applied by this call. */
export function migrate(db: Db, migrations: readonly Migration[]): string[] {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const ids = migrations.map((migration) => migration.id);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate migration id');

  const appliedRows = db.prepare('SELECT id FROM schema_migrations').all() as { id: string }[];
  const applied = new Set(appliedRows.map((row) => row.id));
  const record = db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)');
  const pending = [...migrations]
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((migration) => !applied.has(migration.id));

  const run = db.transaction((migration: Migration) => {
    db.exec(migration.sql);
    record.run(migration.id, new Date().toISOString());
  });
  for (const migration of pending) run(migration);
  return pending.map((migration) => migration.id);
}

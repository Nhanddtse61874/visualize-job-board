import Database from 'better-sqlite3';

export type Db = Database.Database;

export interface Migration {
  /** Sortable, unique id, e.g. `0001_settings`. Never rename one that has shipped. */
  id: string;
  sql: string;
}

export function openDatabase(filePath: string): Db {
  const db = new Database(filePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  return db;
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

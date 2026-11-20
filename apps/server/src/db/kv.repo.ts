import type { DbHandle, Migration } from './database.js';

export const kvMigrations: Migration[] = [
  {
    id: '0001_settings',
    sql: `CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  },
];

/** Key → JSON value store for small pieces of configuration. */
export class KvRepo {
  constructor(private readonly db: DbHandle) {}

  readAll(): Record<string, unknown> {
    const rows = this.db.get().prepare('SELECT key, value FROM settings').all() as {
      key: string;
      value: string;
    }[];
    return Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]));
  }

  read(key: string): unknown {
    const row = this.db.get().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row ? (JSON.parse(row.value) as unknown) : undefined;
  }

  writeMany(entries: Record<string, unknown>): void {
    const db = this.db.get();
    const upsert = db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    );
    const now = new Date().toISOString();
    db.transaction(() => {
      for (const [key, value] of Object.entries(entries)) upsert.run(key, JSON.stringify(value), now);
    })();
  }

  write(key: string, value: unknown): void {
    this.writeMany({ [key]: value });
  }
}

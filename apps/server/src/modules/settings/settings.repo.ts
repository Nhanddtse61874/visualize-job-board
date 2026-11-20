import type { Db, Migration } from '../../db/database.js';

export const settingsMigrations: Migration[] = [
  {
    id: '0001_settings',
    sql: `CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  },
];

/** Key → JSON value store behind the Settings screen. */
export class SettingsRepo {
  constructor(private readonly db: Db) {}

  readAll(): Record<string, unknown> {
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
    return Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value) as unknown]));
  }

  writeMany(entries: Record<string, unknown>): void {
    const upsert = this.db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    );
    const now = new Date().toISOString();
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(entries)) upsert.run(key, JSON.stringify(value), now);
    })();
  }
}

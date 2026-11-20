import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { IN_MEMORY } from '../db/database.js';

export const DATABASE_FILE_NAME = 'data.db';
const LOCATION_FILE_NAME = 'location.json';

export interface HomePaths {
  home: string;
  /** Database file, or `:memory:` in demo mode. */
  database: string;
  /** Default logs folder; the storage service applies the user's override. */
  logs: string;
  /** Default exports folder; the storage service applies the user's override. */
  exports: string;
}

/**
 * Reads where the database lives. It is kept in a file next to the default location because the
 * database cannot say where it is itself.
 */
function readDatabaseDir(home: string): string {
  try {
    const parsed = JSON.parse(readFileSync(path.join(home, LOCATION_FILE_NAME), 'utf8')) as {
      databaseDir?: unknown;
    };
    if (typeof parsed.databaseDir === 'string' && existsSync(parsed.databaseDir)) return parsed.databaseDir;
  } catch {
    // no location file: the database is in the home folder
  }
  return home;
}

export function writeDatabaseDir(home: string, databaseDir: string): void {
  writeFileSync(path.join(home, LOCATION_FILE_NAME), JSON.stringify({ databaseDir }, null, 2));
}

/** Creates the local data folders when they are missing and returns their paths. */
export function ensureHome(home: string): HomePaths {
  const logs = path.join(home, 'logs');
  const exports = path.join(home, 'exports');
  for (const dir of [home, logs, exports]) mkdirSync(dir, { recursive: true });
  return { home, database: path.join(readDatabaseDir(home), DATABASE_FILE_NAME), logs, exports };
}

/** Demo mode keeps everything in memory and creates nothing on disk. */
export function demoHome(home: string): HomePaths {
  return {
    home,
    database: IN_MEMORY,
    logs: path.join(home, 'logs'),
    exports: path.join(home, 'exports'),
  };
}

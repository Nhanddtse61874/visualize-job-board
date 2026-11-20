import { mkdirSync } from 'node:fs';
import path from 'node:path';

export interface HomePaths {
  home: string;
  database: string;
  logs: string;
  exports: string;
}

/** Creates the local data folders when they are missing and returns their paths. */
export function ensureHome(home: string): HomePaths {
  const paths: HomePaths = {
    home,
    database: path.join(home, 'data.db'),
    logs: path.join(home, 'logs'),
    exports: path.join(home, 'exports'),
  };
  for (const dir of [paths.home, paths.logs, paths.exports]) mkdirSync(dir, { recursive: true });
  return paths;
}

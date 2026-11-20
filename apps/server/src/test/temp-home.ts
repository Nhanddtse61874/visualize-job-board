import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Temporary data folders for tests, so no test touches the real ~/dev-cockpit. */
export function makeTempHome() {
  const created: string[] = [];
  return {
    create(): string {
      const dir = mkdtempSync(path.join(os.tmpdir(), 'dev-cockpit-test-'));
      created.push(dir);
      return dir;
    },
    cleanup(): void {
      for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true });
    },
  };
}

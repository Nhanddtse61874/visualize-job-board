import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { toDisplayPath } from '../../storage/display.js';

/** Saves exported `.md` files (plans, reports) into the exports folder. */
export class ExportsService {
  /** `exportsDir` is null in demo mode, where nothing is written to disk. */
  constructor(private readonly exportsDir: (() => string) | null) {}

  /** Returns the display path of the saved file. */
  save(name: string, content: string): string {
    if (name !== path.basename(name) || name.includes('\\') || !name.toLowerCase().endsWith('.md')) {
      throw Object.assign(new Error('Tên file xuất không hợp lệ'), { statusCode: 400 });
    }
    if (!this.exportsDir) return `~/dev-cockpit/exports/${name}`;
    const dir = this.exportsDir();
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, name);
    writeFileSync(file, content);
    return toDisplayPath(file);
  }
}

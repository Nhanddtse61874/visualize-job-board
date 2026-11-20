import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * A flat set of folders holding files. The disk store is the real logs folder; the memory store
 * backs demo mode, where nothing may be written to disk.
 */
export interface LogStore {
  list(folder: string): string[];
  exists(folder: string, name: string): boolean;
  read(folder: string, name: string): Buffer;
  write(folder: string, name: string, content: string | Buffer): void;
  remove(folder: string, name: string): void;
  move(fromFolder: string, name: string, toFolder: string, newName: string): void;
}

/** Files on disk; `resolveFolder` maps a folder key to its directory at call time (folders can be relocated). */
export class DiskLogStore implements LogStore {
  constructor(private readonly resolveFolder: (folder: string) => string) {}

  list(folder: string): string[] {
    const dir = this.resolveFolder(folder);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  }

  exists(folder: string, name: string): boolean {
    return existsSync(path.join(this.resolveFolder(folder), name));
  }

  read(folder: string, name: string): Buffer {
    return readFileSync(path.join(this.resolveFolder(folder), name));
  }

  write(folder: string, name: string, content: string | Buffer): void {
    const dir = this.resolveFolder(folder);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, name), content);
  }

  remove(folder: string, name: string): void {
    rmSync(path.join(this.resolveFolder(folder), name), { force: true });
  }

  move(fromFolder: string, name: string, toFolder: string, newName: string): void {
    const target = this.resolveFolder(toFolder);
    mkdirSync(target, { recursive: true });
    renameSync(path.join(this.resolveFolder(fromFolder), name), path.join(target, newName));
  }
}

export class MemoryLogStore implements LogStore {
  private readonly folders = new Map<string, Map<string, Buffer>>();

  private folder(key: string): Map<string, Buffer> {
    let files = this.folders.get(key);
    if (!files) {
      files = new Map();
      this.folders.set(key, files);
    }
    return files;
  }

  list(folder: string): string[] {
    return [...this.folder(folder).keys()].sort();
  }

  exists(folder: string, name: string): boolean {
    return this.folder(folder).has(name);
  }

  read(folder: string, name: string): Buffer {
    const content = this.folder(folder).get(name);
    if (!content) throw Object.assign(new Error(`ENOENT: ${folder}/${name}`), { code: 'ENOENT' });
    return content;
  }

  write(folder: string, name: string, content: string | Buffer): void {
    this.folder(folder).set(name, Buffer.from(content));
  }

  remove(folder: string, name: string): void {
    this.folder(folder).delete(name);
  }

  move(fromFolder: string, name: string, toFolder: string, newName: string): void {
    this.write(toFolder, newName, this.read(fromFolder, name));
    this.remove(fromFolder, name);
  }
}

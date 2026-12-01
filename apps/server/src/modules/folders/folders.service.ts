import type { Dirent } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FolderListing } from '@dev-cockpit/shared';
import { systemClock, type Clock } from '../../clock.js';
import { toDisplayPath } from '../../storage/display.js';
import { FolderError, resolveFolderInput } from '../../storage/folder-path.js';

/** What the in-page folder picker reads ("Chọn thư mục"). Demo mode uses the design's sample folders instead. */
export interface FolderBrowser {
  /** `~/` first, then each drive (`C:/`) on Windows, or `/`. */
  roots(): Promise<string[]>;
  /** The subfolders of a folder; the default folder when `input` is missing. */
  list(input?: string): Promise<FolderListing>;
  /** Creates one subfolder and opens it. */
  create(parent: string, name: string): Promise<FolderListing>;
}

const READ_TIMEOUT_MS = 5000;
const DRIVE_TIMEOUT_MS = 800;
// Probing every drive letter can pin threads on a dead network drive, so the answer is reused for a while.
const ROOTS_TTL_MS = 30_000;
// A: and B: are skipped: probing a floppy drive is slow.
const DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ';
const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true }).compare;

/** Stops waiting after `ms`. The file system call itself keeps running; only the request is answered. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FolderError('Thư mục không phản hồi')), ms);
    timer.unref();
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Names Windows refuses or that would leave the folder. */
export function isValidFolderName(name: string): boolean {
  if (name.length === 0 || name.length > 255) return false;
  if (/[<>:"/\\|?*]/.test(name) || [...name].some((char) => char.charCodeAt(0) < 32)) return false;
  if (/[. ]$/.test(name)) return false; // also ".", ".."
  return !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(name);
}

function readError(error: unknown): FolderError {
  if (error instanceof FolderError) return error;
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'ENOENT') return new FolderError('Không tìm thấy thư mục', 404);
  if (code === 'ENOTDIR') return new FolderError('Đây không phải thư mục');
  if (code === 'EACCES' || code === 'EPERM') return new FolderError('Không có quyền mở thư mục này');
  return new FolderError('Không mở được thư mục này');
}

/** Reads the folders of this machine. Only names of folders leave the server, never files. */
export class DiskFolderBrowser implements FolderBrowser {
  private rootsCache: { at: number; roots: string[] } | null = null;
  private rootsProbe: Promise<string[]> | null = null;

  constructor(private readonly options: { defaultDir: string; clock?: Clock }) {}

  /** Drives answer slowly or not at all when a network drive is gone: probe once, reuse for 30 seconds. */
  async roots(): Promise<string[]> {
    if (process.platform !== 'win32') return ['~/', '/'];
    const now = (this.options.clock ?? systemClock).now().getTime();
    if (this.rootsCache && now - this.rootsCache.at < ROOTS_TTL_MS) return this.rootsCache.roots;
    this.rootsProbe ??= this.probeDrives()
      .then((roots) => {
        this.rootsCache = { at: now, roots };
        return roots;
      })
      .finally(() => {
        this.rootsProbe = null;
      });
    return this.rootsProbe;
  }

  private async probeDrives(): Promise<string[]> {
    const drives = await Promise.all(
      [...DRIVE_LETTERS].map(async (letter) => {
        try {
          // A disconnected network drive can take seconds to fail; it is left out instead.
          const info = await withTimeout(stat(`${letter}:\\`), DRIVE_TIMEOUT_MS);
          return info.isDirectory() ? `${letter}:/` : null;
        } catch {
          return null;
        }
      }),
    );
    return ['~/', ...drives.filter((drive): drive is string => drive !== null)];
  }

  async list(input?: string): Promise<FolderListing> {
    const dir = input === undefined ? path.resolve(this.options.defaultDir) : resolveFolderInput(input);
    let names: string[];
    try {
      const entries = await withTimeout(readdir(dir, { withFileTypes: true }), READ_TIMEOUT_MS);
      const checked = await Promise.all(entries.map((entry) => this.isFolder(dir, entry)));
      names = entries
        .filter((_, index) => checked[index])
        .map((entry) => entry.name)
        .sort(byName);
    } catch (error) {
      throw readError(error);
    }
    const parent = path.dirname(dir);
    return {
      path: toDisplayPath(dir, { directory: true }),
      parent: parent === dir ? null : toDisplayPath(parent, { directory: true }),
      folders: names.map((name) => ({
        name,
        path: toDisplayPath(path.join(dir, name), { directory: true }),
      })),
    };
  }

  /**
   * A folder, or a link or cloud placeholder (Dropbox, OneDrive, junctions) that leads to one.
   * Those are not reported as directories by readdir, so they are looked at with stat.
   */
  private async isFolder(dir: string, entry: Dirent): Promise<boolean> {
    if (entry.isDirectory()) return true;
    if (entry.isFile()) return false;
    try {
      return (await withTimeout(stat(path.join(dir, entry.name)), READ_TIMEOUT_MS)).isDirectory();
    } catch {
      return false;
    }
  }

  async create(parentInput: string, name: string): Promise<FolderListing> {
    const parent = resolveFolderInput(parentInput);
    const trimmed = name.trim();
    if (!isValidFolderName(trimmed)) throw new FolderError('Tên thư mục không hợp lệ');
    const target = path.join(parent, trimmed);
    try {
      await withTimeout(mkdir(target), READ_TIMEOUT_MS);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') throw new FolderError('Đã có thư mục tên này');
      if (code === 'EACCES' || code === 'EPERM') throw new FolderError('Không có quyền tạo thư mục ở đây');
      throw readError(error);
    }
    return this.list(target);
  }
}

import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FolderListing } from '@dev-cockpit/shared';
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
  constructor(private readonly options: { defaultDir: string }) {}

  async roots(): Promise<string[]> {
    if (process.platform !== 'win32') return ['~/', '/'];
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
      names = entries
        .filter((entry) => entry.isDirectory())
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

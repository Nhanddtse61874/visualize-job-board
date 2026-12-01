import type { Dirent } from 'node:fs';
import { mkdir, opendir, readdir, readlink, stat } from 'node:fs/promises';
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

/** The `\\?\` device prefix Windows puts before some link targets. */
const DEVICE_PREFIX = /^[\\/]{2}\?[\\/]/;

/** Links are followed at most this far before the entry is left out. */
const MAX_LINK_HOPS = 8;

/** The OS calls behind link entries and drives, replaceable in tests. */
export interface DiskAccess {
  /** The entries of a folder. */
  readFolder(folder: string): Promise<Dirent[]>;
  readlink(link: string): Promise<string>;
  /** True when the folder can be opened (a link is followed). */
  canOpenFolder(folder: string): Promise<boolean>;
  /** True when the drive root answers as a folder. */
  isDriveReady(root: string): Promise<boolean>;
}

const REAL_DISK: DiskAccess = {
  readFolder: (folder) => readdir(folder, { withFileTypes: true }),
  readlink: (link) => readlink(link),
  canOpenFolder: async (folder) => {
    const handle = await opendir(folder);
    await handle.close();
    return true;
  },
  isDriveReady: async (root) => (await stat(root)).isDirectory(),
};

/**
 * True when a link target points at another machine: `\\host\share`, `//host/share` or
 * `\\?\UNC\host\share`. Windows junctions often report local targets as `\\?\C:\x`; that prefix is
 * stripped first so those are still followed.
 */
export function isNetworkTarget(target: string): boolean {
  if (/^[\\/]{2}\?[\\/]UNC[\\/]/i.test(target)) return true;
  const local = target.replace(DEVICE_PREFIX, '');
  return /^[\\/]{2}/.test(local);
}

/** Reads the folders of this machine. Only names of folders leave the server, never files. */
export class DiskFolderBrowser implements FolderBrowser {
  private rootsCache: { at: number; roots: string[] } | null = null;
  private rootsProbe: Promise<string[]> | null = null;
  /** Drive letters whose last probe has not answered yet: a stuck drive is not probed again. */
  private readonly pendingDrives = new Set<string>();
  /**
   * Reads (`dir:`, `open:`, `link:` + path) that were started and have not come back. Giving up on a
   * dead drive stops the wait, not the read: it keeps one of the few threads the OS calls share, so the
   * same read is not started again until it ends.
   */
  private readonly pendingReads = new Set<string>();

  constructor(
    private readonly options: {
      defaultDir: string;
      clock?: Clock;
      /** Replaces the OS calls of the picker; tests pass fakes. */
      fs?: Partial<DiskAccess>;
    },
  ) {}

  private get disk(): DiskAccess {
    return { ...REAL_DISK, ...this.options.fs };
  }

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
    const drives = await Promise.all([...DRIVE_LETTERS].map((letter) => this.probeDrive(letter)));
    return ['~/', ...drives.filter((drive): drive is string => drive !== null)];
  }

  private async probeDrive(letter: string): Promise<string | null> {
    // The earlier probe of a dead drive is still hanging on a thread; do not add another.
    if (this.pendingDrives.has(letter)) return null;
    this.pendingDrives.add(letter);
    const probe = this.disk.isDriveReady(`${letter}:\\`).finally(() => this.pendingDrives.delete(letter));
    try {
      // A disconnected network drive can take seconds to fail; it is left out instead.
      return (await withTimeout(probe, DRIVE_TIMEOUT_MS)) ? `${letter}:/` : null;
    } catch {
      return null;
    }
  }

  /** Runs one OS read with a timeout, refusing at once to start it again while an earlier one still hangs. */
  private async guarded<T>(kind: string, target: string, start: () => Promise<T>): Promise<T> {
    const resolved = path.resolve(target);
    const key = `${kind}:${process.platform === 'win32' ? resolved.toLowerCase() : resolved}`;
    if (this.pendingReads.has(key)) throw new FolderError('Thư mục không phản hồi');
    this.pendingReads.add(key);
    const work = start().finally(() => this.pendingReads.delete(key));
    // When the timeout has already answered, a late failure of the read is nobody's to handle.
    work.catch(() => undefined);
    return withTimeout(work, READ_TIMEOUT_MS);
  }

  async list(input?: string): Promise<FolderListing> {
    const dir = input === undefined ? path.resolve(this.options.defaultDir) : resolveFolderInput(input);
    let names: string[];
    try {
      const entries = await this.guarded('dir', dir, () => this.disk.readFolder(dir));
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
   * A folder, or a link or cloud placeholder (Dropbox, OneDrive, junctions) that leads to a folder
   * that can be opened. readdir does not report those as directories, so they are looked at one by one.
   * A link to a network share is never followed: Windows would contact that host.
   */
  private async isFolder(dir: string, entry: Dirent): Promise<boolean> {
    if (entry.isDirectory()) return true;
    if (entry.isFile()) return false;
    const full = path.join(dir, entry.name);
    try {
      if (entry.isSymbolicLink() && !(await this.staysOnThisMachine(full))) return false;
      // Legacy junctions of the home folder (Application Data, Cookies…) exist but refuse to open.
      return await this.guarded('open', full, () => this.disk.canOpenFolder(full));
    } catch {
      return false;
    }
  }

  /**
   * Follows a link hop by hop (a link may point at another link) and says whether the chain ends
   * on this machine. A network target on any hop, a chain longer than MAX_LINK_HOPS or a read that
   * fails other than "not a link" (the end of the chain) means no.
   */
  private async staysOnThisMachine(link: string): Promise<boolean> {
    let current = link;
    for (let hop = 0; hop < MAX_LINK_HOPS; hop++) {
      let target: string;
      try {
        target = await this.guarded('link', current, () => this.disk.readlink(current));
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'EINVAL'; // not a link: the chain ends here
      }
      if (isNetworkTarget(target)) return false;
      current = path.resolve(path.dirname(current), target.replace(DEVICE_PREFIX, ''));
    }
    return false;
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

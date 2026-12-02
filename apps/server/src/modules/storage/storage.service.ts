import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  LOG_CATEGORY_IDS,
  LOG_FOLDER_NAMES,
  LOG_INBOX_NAME,
  type LogCategoryId,
  type StorageInfo,
  type StorageTarget,
} from '@dev-cockpit/shared';
import { IN_MEMORY, type DbHandle } from '../../db/database.js';
import type { KvRepo } from '../../db/kv.repo.js';
import type { EventBus } from '../../realtime/event-bus.js';
import { formatBytes, isInside, isSameFolder, toDisplayPath } from '../../storage/display.js';
import { requireDirectory, resolveFolderInput } from '../../storage/folder-path.js';
import { DATABASE_FILE_NAME, writeDatabaseDir, type HomePaths } from '../../storage/home.js';

const KV_KEY = 'paths';

interface StoredPaths {
  logs: string | null;
  exports: string | null;
  workspaces: string[];
  logFolders: Partial<Record<LogCategoryId, string>>;
}

export class StorageError extends Error {
  readonly statusCode = 400;
}

function countFiles(dir: string): number {
  if (!existsSync(dir)) return 0;
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) count += countFiles(path.join(dir, entry.name));
    else if (entry.isFile()) count++;
  }
  return count;
}

function isRepo(dir: string): boolean {
  return existsSync(path.join(dir, '.git'));
}

/** Repositories of a workspace folder: the folder itself, or its direct children. */
function findRepos(dir: string): string[] {
  if (!existsSync(dir)) return [];
  if (isRepo(dir)) return [dir];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isRepo(path.join(dir, entry.name)))
    .map((entry) => path.join(dir, entry.name));
}

/** Moves the contents of a folder without overwriting anything already in the destination. */
function moveFolder(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  if (!existsSync(from)) return;
  cpSync(from, to, { recursive: true, force: false, errorOnExist: false });
  rmSync(from, { recursive: true, force: true });
}

/** Where local data lives, and the "Đổi thư mục" action that relocates it. */
export class StorageService {
  private demoInfo: StorageInfo | null = null;

  constructor(
    private readonly paths: HomePaths,
    private readonly db: DbHandle,
    private readonly kv: KvRepo,
    private readonly bus: EventBus,
  ) {}

  private stored(): StoredPaths {
    const value = (this.kv.read(KV_KEY) ?? {}) as Partial<StoredPaths>;
    return {
      logs: value.logs ?? null,
      exports: value.exports ?? null,
      workspaces: value.workspaces ?? [],
      logFolders: value.logFolders ?? {},
    };
  }

  logsDir(): string {
    return this.stored().logs ?? this.paths.logs;
  }

  exportsDir(): string {
    return this.stored().exports ?? this.paths.exports;
  }

  inboxDir(): string {
    return path.join(this.logsDir(), LOG_INBOX_NAME);
  }

  logCategoryDir(id: LogCategoryId): string {
    return this.stored().logFolders[id] ?? path.join(this.logsDir(), LOG_FOLDER_NAMES[id]);
  }

  /** Repositories the dashboard reads `.planning/` from. */
  repos(): string[] {
    return this.stored().workspaces.flatMap(findRepos);
  }

  /** Replaces what the Settings screen shows with the sample values of the design. */
  useDemoInfo(info: StorageInfo): void {
    this.demoInfo = info;
  }

  info(): StorageInfo {
    if (this.demoInfo) return this.demoInfo;
    const repos = this.repos();
    const workspaces = this.stored().workspaces;
    const databaseSize = this.db.file === IN_MEMORY ? 0 : statSync(this.db.file).size;
    return {
      rows: [
        { id: 'database', path: toDisplayPath(this.db.file), size: formatBytes(databaseSize) },
        {
          id: 'logs',
          path: toDisplayPath(this.logsDir(), { directory: true }),
          size: `${countFiles(this.logsDir())} file`,
        },
        {
          id: 'exports',
          path: toDisplayPath(this.exportsDir(), { directory: true }),
          size: `${countFiles(this.exportsDir())} file`,
        },
        {
          id: 'workspace',
          path: (repos.length ? repos : workspaces).map((dir) => toDisplayPath(dir)).join(' · '),
          size: `${repos.length} repo`,
        },
      ],
      workspaceFolders: workspaces.map((dir) => toDisplayPath(dir, { directory: true })),
      logFolders: Object.fromEntries(
        LOG_CATEGORY_IDS.map((id) => [id, toDisplayPath(this.logCategoryDir(id), { directory: true })]),
      ) as Record<LogCategoryId, string>,
      inbox: toDisplayPath(this.inboxDir(), { directory: true }),
    };
  }

  /** Moves the target to the folder the user chose in the folder picker. */
  changeFolder(target: StorageTarget, input: string): StorageInfo {
    if (this.demoInfo) return this.demoInfo;
    const folder = resolveFolderInput(input);
    requireDirectory(folder);

    if (target === 'database') this.moveDatabase(folder);
    else if (target === 'workspace') this.save({ workspaces: [folder] });
    else if (target === 'logs') this.moveData(this.logsDir(), folder, { logs: folder });
    else if (target === 'exports') this.moveData(this.exportsDir(), folder, { exports: folder });
    else {
      const id = target.slice('log:'.length) as LogCategoryId;
      this.moveData(this.logCategoryDir(id), folder, {
        logFolders: { ...this.stored().logFolders, [id]: folder },
      });
    }

    const info = this.info();
    this.bus.publish('storage.changed', info);
    return info;
  }

  private save(change: Partial<StoredPaths>): void {
    this.kv.write(KV_KEY, { ...this.stored(), ...change });
  }

  private moveData(from: string, to: string, change: Partial<StoredPaths>): void {
    if (isSameFolder(from, to)) return;
    if (isInside(to, from) || isInside(from, to)) {
      throw new StorageError('Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ');
    }
    moveFolder(from, to);
    this.save(change);
  }

  private moveDatabase(folder: string): void {
    if (this.db.file === IN_MEMORY) return;
    if (isSameFolder(folder, path.dirname(this.db.file))) return;
    const newFile = path.join(folder, DATABASE_FILE_NAME);
    if (existsSync(newFile)) throw new StorageError('Thư mục đã có sẵn một file data.db');
    this.db.moveTo(newFile);
    writeDatabaseDir(this.paths.home, folder);
  }
}

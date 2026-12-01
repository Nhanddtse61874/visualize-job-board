import type { LogCategoryId } from './settings.js';

/** Folders whose location the user can change with "Đổi thư mục". */
export type StorageTarget = 'database' | 'logs' | 'exports' | 'workspace' | `log:${LogCategoryId}`;

/** One row of "Lưu trữ local". Paths are display strings: home is shown as `~`, separators as `/`. */
export interface StorageRow {
  id: 'database' | 'logs' | 'exports' | 'workspace';
  path: string;
  /** "18 MB", "54 file", "2 repo". */
  size: string;
}

export interface StorageInfo {
  rows: StorageRow[];
  /** Display path of each folder chosen for the workspace; empty until one is chosen. The rows show the repos found in it. */
  workspaceFolders: string[];
  /** Display path of each log category folder. */
  logFolders: Record<LogCategoryId, string>;
  /** Display path of the logs inbox. */
  inbox: string;
}

/** Folder names of the log categories under the logs folder (from the design). */
export const LOG_FOLDER_NAMES: Record<LogCategoryId, string> = {
  meeting: 'meeting',
  sharing: 'sharing',
  oneonone: '1on1',
  plan: 'plan',
  note: 'note',
  agent: 'agent',
  tool: 'tool',
  grade: 'grade',
};

export const LOG_INBOX_NAME = 'inbox';

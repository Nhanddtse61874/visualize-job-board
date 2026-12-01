import { z } from 'zod';

/** A folder as the in-page folder picker shows it. Paths are display strings: home as `~`, separators `/`, ending in `/`. */
export interface FolderEntry {
  name: string;
  path: string;
}

/** One folder opened in the picker ("Chọn thư mục"). */
export interface FolderListing {
  /** e.g. `~/dev-cockpit/logs/`, `E:/work/`. */
  path: string;
  /** The folder above; null at the root of a drive. */
  parent: string | null;
  /** Subfolders only, never files, sorted by name. */
  folders: FolderEntry[];
}

/** A folder sent by the picker: a display path (`~/…`) or a full path with `/` or `\`. */
export const folderPathSchema = z.string().trim().min(1).max(1024);

export const createFolderSchema = z.strictObject({
  parent: folderPathSchema,
  name: z.string().trim().min(1).max(255),
});

import type { LogCategoryId } from './settings.js';

/** One file in a log category folder. */
export interface LogFile {
  category: LogCategoryId;
  /** File name, e.g. `meeting_sprint-review_20261120.md`. */
  name: string;
  /** Date taken from the file name (ISO `yyyy-mm-dd`); null when the name has none. */
  date: string | null;
  /** True for the `_summary` companion of a log. */
  summary: boolean;
}

/** What "Kho logs" shows: unclassified inbox files and the number of logs per category. */
export interface LogsOverview {
  inbox: string[];
  folders: Record<LogCategoryId, number>;
}

export interface LogSearchHit {
  category: LogCategoryId;
  name: string;
  /** 1-based line number. */
  line: number;
  text: string;
}

/** "Design review màn hình kết quả" → "design-review-man-hinh-ket-qua" */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

import { statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A folder the user asked for cannot be used. 404 when it does not exist, 400 otherwise. */
export class FolderError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 = 400,
  ) {
    super(message);
  }
}

/**
 * Turns what the folder picker sends into an absolute path: a display path (`~` for home), or a full
 * path with `/` or `\`. Only folders on this machine's drives: relative, UNC (`\\server`) and device
 * (`\\?\`) paths are refused, so nothing is read relative to the server's working folder and no
 * Windows credentials are sent to another machine.
 */
export function resolveFolderInput(input: string): string {
  // Explorer's "Copy as path" puts the path in double quotes.
  const text = input
    .trim()
    .replace(/^"([^"]*)"$/, '$1')
    .trim();
  if (!text || text.includes('\0')) throw new FolderError('Đường dẫn không hợp lệ');
  const expanded = text === '~' || /^~[\\/]/.test(text) ? path.join(os.homedir(), text.slice(1)) : text;
  if (/^[\\/]{2}/.test(expanded)) throw new FolderError('Chỉ chọn được thư mục trên ổ đĩa của máy này');
  if (process.platform === 'win32') {
    const rooted = /^[A-Za-z]:$/.test(expanded) ? `${expanded}\\` : expanded;
    if (!/^[A-Za-z]:[\\/]/.test(rooted))
      throw new FolderError('Cần đường dẫn đầy đủ, ví dụ E:/work hoặc ~/work');
    const resolved = path.resolve(rooted);
    // "e:\work" and "E:\work" are the same folder; one spelling keeps display paths and roots in step.
    return resolved.charAt(0).toUpperCase() + resolved.slice(1);
  }
  if (!expanded.startsWith('/')) throw new FolderError('Cần đường dẫn đầy đủ, ví dụ E:/work hoặc ~/work');
  return path.resolve(expanded);
}

/** The folder must exist; a missing path or a file answers 404. */
export function requireDirectory(dir: string): void {
  let isDirectory = false;
  try {
    isDirectory = statSync(dir).isDirectory();
  } catch {
    // missing or unreadable
  }
  if (!isDirectory) throw new FolderError('Không tìm thấy thư mục', 404);
}

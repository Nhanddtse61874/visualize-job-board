import os from 'node:os';
import path from 'node:path';

/** Path as the design shows it: the user's home becomes `~`, separators become `/`. */
export function toDisplayPath(target: string, options: { directory?: boolean } = {}): string {
  const home = os.homedir();
  const resolved = path.resolve(target);
  const inHome = resolved === home || resolved.startsWith(home + path.sep);
  const shown = (inHome ? '~' + resolved.slice(home.length) : resolved).replaceAll('\\', '/');
  return options.directory && !shown.endsWith('/') ? shown + '/' : shown;
}

const KB = 1024;
const MB = KB * KB;

/** "18 MB" / "640 KB", whole numbers as in the design. */
export function formatBytes(bytes: number): string {
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.max(1, Math.round(bytes / KB))} KB`;
}

/** True when `child` is the same folder as `parent` or lies inside it. */
export function isInside(child: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/** True when both paths name the same folder (on Windows regardless of case and a trailing separator). */
export function isSameFolder(a: string, b: string): boolean {
  return path.relative(path.resolve(a), path.resolve(b)) === '';
}

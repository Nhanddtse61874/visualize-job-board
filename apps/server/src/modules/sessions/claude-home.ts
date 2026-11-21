import os from 'node:os';
import path from 'node:path';
import { isInside } from '../../storage/display.js';

/** Claude Code's own folder: `CLAUDE_CONFIG_DIR` when set (as Claude Code does), else `~/.claude`. */
export function claudeHomeFromEnv(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.CLAUDE_CONFIG_DIR?.trim();
  return path.resolve(configured || path.join(os.homedir(), '.claude'));
}

/** Where Claude Code keeps session transcripts: `<home>/projects/<project>/<session id>.jsonl`. */
export function projectsDirOf(claudeHome: string): string {
  return path.join(claudeHome, 'projects');
}

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Session ids are UUIDs. Anything else is never used in a command, a path or a query. */
export function isSessionId(value: unknown): value is string {
  return typeof value === 'string' && SESSION_ID.test(value);
}

/**
 * A transcript path taken from a hook is only accepted when it is the `.jsonl` file of that
 * session inside Claude's projects folder. Returns the normalised path, or null.
 */
export function safeTranscriptPath(claudeHome: string, candidate: unknown, sessionId: string): string | null {
  if (typeof candidate !== 'string' || !candidate || candidate.includes('\0')) return null;
  const expanded = candidate.startsWith('~') ? path.join(os.homedir(), candidate.slice(1)) : candidate;
  if (!path.isAbsolute(expanded)) return null;
  const resolved = path.resolve(expanded);
  const projects = projectsDirOf(claudeHome);
  if (resolved === path.resolve(projects) || !isInside(resolved, projects)) return null;
  if (path.basename(resolved).toLowerCase() !== `${sessionId.toLowerCase()}.jsonl`) return null;
  return resolved;
}

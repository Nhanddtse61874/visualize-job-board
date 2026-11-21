import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Adds the dashboard's hooks to Claude Code's user settings (`<claude home>/settings.json`) and
 * removes them again. Format per https://code.claude.com/docs/en/hooks:
 *
 *   { "hooks": { "<Event>": [ { "matcher"?: "...", "hooks": [ { "type": "command", "command": "..." } ] } ] } }
 *
 * A command hook receives the event as JSON on stdin; ours forwards it to the dashboard. It is a
 * command hook (not `type: "http"`) because SessionStart only supports command hooks. `async: true`
 * makes Claude Code never wait for it.
 *
 * This file only uses Node built-ins so the CLI runs without a build.
 */

/** Events the dashboard subscribes to; keep in sync with HOOK_EVENT_NAMES in hook-events.ts. */
export const INSTALLED_HOOK_EVENTS = [
  'SessionStart',
  'SubagentStart',
  'Stop',
  'Notification',
  'UserPromptSubmit',
  'SubagentStop',
  'StopFailure',
  'SessionEnd',
] as const;

/** File name of the forwarding script; a hook whose command mentions it is one of ours. */
export const HOOK_SCRIPT_NAME = 'dev-cockpit-hook.mjs';
const SETTINGS_FILE = 'settings.json';
const HOOK_TIMEOUT_SECONDS = 10;

export class HookInstallError extends Error {}

export interface HookInstallResult {
  changed: boolean;
  settingsFile: string;
  /** Copy of the settings file as it was before this change; null when nothing was written or the file was new. */
  backupFile: string | null;
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isOurs(handler: unknown): boolean {
  return (
    isObject(handler) && typeof handler.command === 'string' && handler.command.includes(HOOK_SCRIPT_NAME)
  );
}

/** The command Claude Code runs for every subscribed event. */
export function hookCommand(scriptPath: string, port: number): string {
  const script = path.resolve(scriptPath).replaceAll('\\', '/');
  // The path sits inside double quotes for both bash and PowerShell; refuse what would break out of them.
  if (/["$`\r\n]/.test(script)) throw new HookInstallError(`Đường dẫn script không dùng được: ${script}`);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new HookInstallError('Cổng không hợp lệ');
  return `node "${script}" ${port}`;
}

interface Loaded {
  file: string;
  /** Original text; null when the file does not exist. */
  raw: string | null;
  settings: Json;
}

function load(claudeHome: string): Loaded {
  const file = path.join(claudeHome, SETTINGS_FILE);
  if (!existsSync(file)) return { file, raw: null, settings: {} };
  const raw = readFileSync(file, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw);
  } catch {
    throw new HookInstallError(`${file} không phải JSON hợp lệ · không thay đổi gì`);
  }
  if (!isObject(parsed)) throw new HookInstallError(`${file} không phải một object JSON · không thay đổi gì`);
  if (parsed.hooks !== undefined && !isObject(parsed.hooks)) {
    throw new HookInstallError(`Mục "hooks" trong ${file} có dạng lạ · không thay đổi gì`);
  }
  for (const [event, groups] of Object.entries(parsed.hooks ?? {})) {
    if (!Array.isArray(groups)) {
      throw new HookInstallError(`Mục "hooks.${event}" trong ${file} có dạng lạ · không thay đổi gì`);
    }
  }
  return { file, raw, settings: parsed };
}

const two = (value: number): string => String(value).padStart(2, '0');
function stamp(date: Date): string {
  return (
    `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}` +
    `-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`
  );
}

/** Writes the settings back in the file's own style, after copying the original next to it. */
function save(loaded: Loaded, settings: Json, now: Date): string | null {
  const raw = loaded.raw;
  const indent = raw?.match(/^[{[]\r?\n([ \t]+)"/)?.[1] ?? '  ';
  const newline = raw?.includes('\r\n') ? '\r\n' : '\n';
  let output = JSON.stringify(settings, null, indent).replaceAll('\n', newline);
  if (raw === null || /\n\s*$/.test(raw)) output += newline;
  if (raw?.charCodeAt(0) === 0xfeff) output = String.fromCharCode(0xfeff) + output;

  mkdirSync(path.dirname(loaded.file), { recursive: true });
  let backupFile: string | null = null;
  if (raw !== null) {
    backupFile = `${loaded.file}.dev-cockpit-${stamp(now)}.bak`;
    for (let suffix = 2; existsSync(backupFile); suffix++) {
      backupFile = `${loaded.file}.dev-cockpit-${stamp(now)}-${suffix}.bak`;
    }
    copyFileSync(loaded.file, backupFile);
  }
  const temporary = `${loaded.file}.dev-cockpit.tmp`;
  writeFileSync(temporary, output, 'utf8');
  renameSync(temporary, loaded.file);
  return backupFile;
}

/** Removes our handlers from one event; containers we emptied go too, everything else stays as it was. */
function withoutOurs(groups: unknown[]): { groups: unknown[]; removed: number } {
  let removed = 0;
  const kept: unknown[] = [];
  for (const group of groups) {
    if (!isObject(group) || !Array.isArray(group.hooks) || !group.hooks.some(isOurs)) {
      kept.push(group);
      continue;
    }
    const handlers = group.hooks.filter((handler) => !isOurs(handler));
    removed += group.hooks.length - handlers.length;
    if (handlers.length > 0) kept.push({ ...group, hooks: handlers });
  }
  return { groups: kept, removed };
}

function sameHandler(a: unknown, b: Json): boolean {
  return isObject(a) && JSON.stringify(a) === JSON.stringify(b);
}

export interface HookInstallOptions {
  /** Claude Code's folder, e.g. `~/.claude`. */
  claudeHome: string;
  /** Port of the dashboard server. */
  port: number;
  /** Absolute path of scripts/dev-cockpit-hook.mjs. */
  scriptPath: string;
  now?: Date;
}

/** Adds the hooks. Running it again changes nothing; a different port or script path replaces the old entries. */
export function installHooks(options: HookInstallOptions): HookInstallResult {
  const loaded = load(options.claudeHome);
  const handler: Json = {
    type: 'command',
    command: hookCommand(options.scriptPath, options.port),
    async: true,
    timeout: HOOK_TIMEOUT_SECONDS,
  };
  const hooks: Json = { ...(loaded.settings.hooks as Json | undefined) };
  let changed = false;

  for (const event of INSTALLED_HOOK_EVENTS) {
    const groups = (hooks[event] as unknown[] | undefined) ?? [];
    const ours = groups.flatMap((group) =>
      isObject(group) && Array.isArray(group.hooks) ? group.hooks.filter(isOurs) : [],
    );
    if (ours.length === 1 && sameHandler(ours[0], handler)) continue;
    hooks[event] = [...withoutOurs(groups).groups, { hooks: [handler] }];
    changed = true;
  }

  if (!changed) return { changed: false, settingsFile: loaded.file, backupFile: null };
  const backupFile = save(loaded, { ...loaded.settings, hooks }, options.now ?? new Date());
  return { changed: true, settingsFile: loaded.file, backupFile };
}

/** Removes exactly the handlers `installHooks` added, whatever port they were installed with. */
export function uninstallHooks(options: { claudeHome: string; now?: Date }): HookInstallResult {
  const loaded = load(options.claudeHome);
  const current = loaded.settings.hooks as Json | undefined;
  if (!current) return { changed: false, settingsFile: loaded.file, backupFile: null };

  const hooks: Json = {};
  let removed = 0;
  for (const [event, groups] of Object.entries(current)) {
    const result = withoutOurs(groups as unknown[]);
    removed += result.removed;
    if (result.removed === 0 || result.groups.length > 0) hooks[event] = result.groups;
  }
  if (removed === 0) return { changed: false, settingsFile: loaded.file, backupFile: null };

  const settings: Json = { ...loaded.settings, hooks };
  if (Object.keys(hooks).length === 0) delete settings.hooks;
  const backupFile = save(loaded, settings, options.now ?? new Date());
  return { changed: true, settingsFile: loaded.file, backupFile };
}

/** Whether every subscribed event has one of our handlers. An unreadable settings file counts as not installed. */
export function hooksInstalled(claudeHome: string): boolean {
  try {
    const hooks = load(claudeHome).settings.hooks as Json | undefined;
    if (!hooks) return false;
    return INSTALLED_HOOK_EVENTS.every((event) =>
      ((hooks[event] as unknown[] | undefined) ?? []).some(
        (group) => isObject(group) && Array.isArray(group.hooks) && group.hooks.some(isOurs),
      ),
    );
  } catch {
    return false;
  }
}

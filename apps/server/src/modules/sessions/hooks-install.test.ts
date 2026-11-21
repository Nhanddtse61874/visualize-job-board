import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTempHome } from '../../test/temp-home.js';
import { HOOK_EVENT_NAMES } from './hook-events.js';
import {
  HookInstallError,
  INSTALLED_HOOK_EVENTS,
  hookCommand,
  hooksInstalled,
  installHooks,
  uninstallHooks,
} from './hooks-install.js';

const temp = makeTempHome();
afterEach(() => temp.cleanup());

const SCRIPT = 'E:/apps/dev-cockpit/scripts/dev-cockpit-hook.mjs';
const NOW = new Date(2026, 10, 20, 10, 15, 0);

function claudeHome(settings?: string): { home: string; file: string } {
  const home = path.join(temp.create(), '.claude');
  const file = path.join(home, 'settings.json');
  if (settings !== undefined) {
    mkdirSync(home, { recursive: true });
    writeFileSync(file, settings);
  }
  return { home, file };
}
const read = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));
const install = (home: string, port = 4000) =>
  installHooks({ claudeHome: home, port, scriptPath: SCRIPT, now: NOW });

/** Settings a user could already have: other keys, and hooks of their own on the same events. */
const EXISTING = `{
  "model": "opus",
  "permissions": { "allow": ["Bash(npm test)"] },
  "hooks": {
    "Stop": [
      { "hooks": [{ "type": "command", "command": "say done" }] }
    ],
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [{ "type": "command", "command": "./check.sh" }] }
    ]
  },
  "enabledPlugins": { "aidd-game@team": true }
}
`;

describe('installHooks', () => {
  it('subscribes to the same events the endpoint understands', () => {
    expect([...INSTALLED_HOOK_EVENTS]).toEqual([...HOOK_EVENT_NAMES]);
  });

  it('creates the settings file when Claude Code has none', () => {
    const { home, file } = claudeHome();
    const result = install(home);
    expect(result).toEqual({ changed: true, settingsFile: file, backupFile: null });

    const settings = read(file) as { hooks: Record<string, { matcher?: string; hooks: object[] }[]> };
    expect(Object.keys(settings.hooks)).toEqual([...INSTALLED_HOOK_EVENTS]);
    expect(settings.hooks.SessionStart).toEqual([
      {
        hooks: [
          {
            type: 'command',
            command: 'node "E:/apps/dev-cockpit/scripts/dev-cockpit-hook.mjs" 4000',
            async: true,
            timeout: 10,
          },
        ],
      },
    ]);
    expect(hooksInstalled(home)).toBe(true);
  });

  it('keeps everything else in the file and makes a backup of the original', () => {
    const { home, file } = claudeHome(EXISTING);
    const result = install(home);

    expect(result.changed).toBe(true);
    expect(result.backupFile).toBe(`${file}.dev-cockpit-20261120-101500.bak`);
    expect(readFileSync(result.backupFile ?? '', 'utf8')).toBe(EXISTING);

    const before = read(file) as { hooks: Record<string, { hooks: { command: string }[] }[]> };
    const original = JSON.parse(EXISTING) as typeof before;
    expect({ ...before, hooks: undefined }).toEqual({ ...original, hooks: undefined });
    expect(before.hooks.PreToolUse).toEqual(original.hooks.PreToolUse);
    // The user's own Stop hook stays first; ours is added as a separate group.
    expect(before.hooks.Stop?.map((group) => group.hooks[0]?.command)).toEqual([
      'say done',
      'node "E:/apps/dev-cockpit/scripts/dev-cockpit-hook.mjs" 4000',
    ]);
  });

  it('changes nothing when run again', () => {
    const { home, file } = claudeHome(EXISTING);
    install(home);
    const afterFirst = readFileSync(file, 'utf8');

    expect(install(home)).toEqual({ changed: false, settingsFile: file, backupFile: null });
    expect(readFileSync(file, 'utf8')).toBe(afterFirst);
    expect(readdirSync(home).filter((name) => name.endsWith('.bak'))).toHaveLength(1);
  });

  it('replaces its own entries when the port changes, without duplicating them', () => {
    const { home, file } = claudeHome(EXISTING);
    install(home, 4000);
    expect(install(home, 4321).changed).toBe(true);

    const settings = read(file) as { hooks: Record<string, { hooks: { command: string }[] }[]> };
    for (const event of INSTALLED_HOOK_EVENTS) {
      const ours = (settings.hooks[event] ?? [])
        .flatMap((group) => group.hooks)
        .filter((hook) => hook.command.includes('dev-cockpit-hook.mjs'));
      expect(ours.map((hook) => hook.command)).toEqual([
        'node "E:/apps/dev-cockpit/scripts/dev-cockpit-hook.mjs" 4321',
      ]);
    }
  });

  it('refuses to touch a settings file it cannot read as JSON', () => {
    const broken = '{ "model": "opus", // my comment\n}';
    const { home, file } = claudeHome(broken);
    expect(() => install(home)).toThrow(HookInstallError);
    expect(readFileSync(file, 'utf8')).toBe(broken);
    expect(readdirSync(home)).toEqual(['settings.json']);
    expect(hooksInstalled(home)).toBe(false);
  });

  it('refuses a script path that could break out of the command', () => {
    expect(() => hookCommand('E:/a"; rm -rf x; "/hook.mjs', 4000)).toThrow(HookInstallError);
    expect(() => hookCommand('E:/a/$(whoami)/hook.mjs', 4000)).toThrow(HookInstallError);
    expect(() => hookCommand(SCRIPT, 0)).toThrow(HookInstallError);
  });
});

describe('uninstallHooks', () => {
  it('removes exactly what the installation added', () => {
    const { home, file } = claudeHome(EXISTING);
    install(home);
    const result = uninstallHooks({ claudeHome: home, now: new Date(2026, 10, 20, 10, 16, 0) });

    expect(result.changed).toBe(true);
    expect(read(file)).toEqual(JSON.parse(EXISTING));
    // Written back with the indentation and line ends the file had.
    expect(readFileSync(file, 'utf8')).toBe(JSON.stringify(JSON.parse(EXISTING), null, 2) + '\n');
    expect(hooksInstalled(home)).toBe(false);
    expect(uninstallHooks({ claudeHome: home }).changed).toBe(false);
  });

  it('leaves a file without our hooks alone, and a missing file missing', () => {
    const { home, file } = claudeHome(EXISTING);
    expect(uninstallHooks({ claudeHome: home })).toEqual({
      changed: false,
      settingsFile: file,
      backupFile: null,
    });
    expect(readFileSync(file, 'utf8')).toBe(EXISTING);

    const empty = claudeHome();
    expect(uninstallHooks({ claudeHome: empty.home }).changed).toBe(false);
    expect(existsSync(empty.file)).toBe(false);
  });

  it('removes the hooks section it created', () => {
    const { home, file } = claudeHome('{\n\t"model": "opus"\n}\n');
    install(home);
    expect(readFileSync(file, 'utf8')).toContain('\n\t"hooks"');
    uninstallHooks({ claudeHome: home });
    expect(readFileSync(file, 'utf8')).toBe('{\n\t"model": "opus"\n}\n');
  });
});

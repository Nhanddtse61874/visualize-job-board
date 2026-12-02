import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ServerEvent, StorageInfo, Team } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../app.js';
import type { SystemBridge } from '../system/system.js';
import { toDisplayPath } from '../storage/display.js';
import { makeTempHome } from '../test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];

function fakeSystem() {
  return { openTerminal: vi.fn(async () => undefined) } satisfies SystemBridge;
}

async function start(options: { home?: string; system?: SystemBridge; demo?: boolean } = {}): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: options.home ?? temp.create(), demo: options.demo ?? false },
    system: options.system ?? fakeSystem(),
  });
  apps.push(app);
  return app;
}

async function stopAll(): Promise<void> {
  for (const app of apps.splice(0)) await app.server.close();
}

afterEach(async () => {
  await stopAll();
  temp.cleanup();
});

const post = (app: App, url: string, payload?: object) => app.server.inject({ method: 'POST', url, payload });
const changeFolder = (app: App, target: string, folder?: string) =>
  post(app, '/api/storage/change-folder', folder === undefined ? { target } : { target, folder });
const rowOf = (info: StorageInfo, id: string) => info.rows.find((row) => row.id === id);

describe('local-only guard', () => {
  it('accepts requests from this machine, with or without an Origin', async () => {
    const app = await start();
    for (const headers of [
      { host: '127.0.0.1:4000' },
      { host: 'localhost:4000', origin: 'http://localhost:4000' },
      { host: '[::1]:4000', origin: 'http://127.0.0.1:4000' },
    ]) {
      expect((await app.server.inject({ method: 'GET', url: '/api/health', headers })).statusCode).toBe(200);
    }
  });

  it('rejects other websites (CSRF) and other host names (DNS rebinding)', async () => {
    const app = await start();
    for (const headers of [
      { host: '127.0.0.1:4000', origin: 'https://evil.example' },
      { host: 'evil.example:4000' },
      { host: '127.0.0.1.evil.example' },
      { host: '127.0.0.1:4000', origin: 'null' },
    ]) {
      const response = await app.server.inject({ method: 'POST', url: '/api/teams', headers });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('forbidden_origin');
    }
  });
});

describe('storage', () => {
  it('describes the local folders', async () => {
    const home = temp.create();
    const app = await start({ home });
    writeFileSync(path.join(home, 'logs', 'a.md'), 'a');
    mkdirSync(path.join(home, 'logs', 'meeting'));
    writeFileSync(path.join(home, 'logs', 'meeting', 'b.md'), 'b');

    const info = (await app.server.inject({ method: 'GET', url: '/api/storage' })).json() as StorageInfo;
    expect(rowOf(info, 'database')?.path.endsWith('/data.db')).toBe(true);
    expect(rowOf(info, 'database')?.size).toMatch(/^\d+ (KB|MB)$/);
    expect(rowOf(info, 'logs')).toMatchObject({ size: '2 file' });
    expect(rowOf(info, 'logs')?.path.endsWith('/logs/')).toBe(true);
    expect(rowOf(info, 'exports')).toMatchObject({ size: '0 file' });
    expect(rowOf(info, 'workspace')).toEqual({ id: 'workspace', path: '', size: '0 repo' });
    expect(info.logFolders.oneonone.endsWith('/logs/1on1/')).toBe(true);
    expect(info.inbox.endsWith('/logs/inbox/')).toBe(true);
  });

  it('moves the logs folder with its files and tells other clients', async () => {
    const home = temp.create();
    const destination = path.join(temp.create(), 'my-logs');
    mkdirSync(destination);
    const app = await start({ home });
    writeFileSync(path.join(home, 'logs', 'a.md'), 'kept');
    const events: ServerEvent[] = [];
    app.bus.subscribe((event) => events.push(event));

    const response = await changeFolder(app, 'logs', destination);
    expect(response.statusCode).toBe(200);
    expect(readFileSync(path.join(destination, 'a.md'), 'utf8')).toBe('kept');
    expect(existsSync(path.join(home, 'logs'))).toBe(false);
    expect(app.storage.logsDir()).toBe(destination);
    expect(app.storage.logCategoryDir('meeting')).toBe(path.join(destination, 'meeting'));
    expect(events.map((event) => event.type)).toEqual(['storage.changed']);
  });

  it('refuses a folder that does not exist and changes nothing', async () => {
    const home = temp.create();
    const app = await start({ home });
    const events: ServerEvent[] = [];
    app.bus.subscribe((event) => events.push(event));
    const response = await changeFolder(app, 'exports', path.join(home, 'missing'));
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe('not_found');
    expect(app.storage.exportsDir()).toBe(path.join(home, 'exports'));
    expect(events).toEqual([]);
  });

  it('treats the current folder as no change', async () => {
    const home = temp.create();
    const app = await start({ home });
    writeFileSync(path.join(home, 'logs', 'a.md'), 'kept');
    const response = await changeFolder(app, 'logs', path.join(home, 'logs') + path.sep);
    expect(response.statusCode).toBe(200);
    expect(app.storage.logsDir()).toBe(path.join(home, 'logs'));
    expect(existsSync(path.join(home, 'logs', 'a.md'))).toBe(true);
  });

  it('refuses a destination inside the current folder', async () => {
    const home = temp.create();
    const app = await start({ home });
    mkdirSync(path.join(home, 'logs', 'deeper'));
    writeFileSync(path.join(home, 'logs', 'a.md'), 'kept');

    const response = await changeFolder(app, 'logs', path.join(home, 'logs', 'deeper'));
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('bad_request');
    expect(readFileSync(path.join(home, 'logs', 'a.md'), 'utf8')).toBe('kept');
  });

  it('gives one log category its own folder', async () => {
    const home = temp.create();
    const destination = path.join(temp.create(), 'meetings');
    mkdirSync(destination);
    const app = await start({ home });
    mkdirSync(path.join(home, 'logs', 'meeting'));
    writeFileSync(path.join(home, 'logs', 'meeting', 'm.md'), 'm');

    await changeFolder(app, 'log:meeting', destination);
    expect(app.storage.logCategoryDir('meeting')).toBe(destination);
    expect(app.storage.logCategoryDir('sharing')).toBe(path.join(home, 'logs', 'sharing'));
    expect(existsSync(path.join(destination, 'm.md'))).toBe(true);
  });

  it('moves the database, keeps its data and finds it again after restart', async () => {
    const home = temp.create();
    const destination = temp.create();
    const first = await start({ home });
    await first.server.inject({ method: 'PATCH', url: '/api/settings', payload: { on: { jira: false } } });

    expect((await changeFolder(first, 'database', destination)).statusCode).toBe(200);
    expect(existsSync(path.join(destination, 'data.db'))).toBe(true);
    expect(existsSync(path.join(home, 'data.db'))).toBe(false);
    expect(first.settings.getAll().on.jira).toBe(false);
    await first.server.inject({ method: 'PATCH', url: '/api/settings', payload: { on: { git: false } } });
    await stopAll();

    const second = await start({ home });
    expect(second.db.file).toBe(path.join(destination, 'data.db'));
    expect(second.settings.getAll().on).toMatchObject({ jira: false, git: false });
  });

  it('counts the repositories of the chosen workspace', async () => {
    const workspace = temp.create();
    for (const repo of ['api', 'web']) mkdirSync(path.join(workspace, repo, '.git'), { recursive: true });
    mkdirSync(path.join(workspace, 'not-a-repo'));
    const app = await start();

    const info = (await changeFolder(app, 'workspace', workspace)).json() as StorageInfo;
    expect(rowOf(info, 'workspace')?.size).toBe('2 repo');
    expect(info.workspaceFolders).toEqual([toDisplayPath(workspace, { directory: true })]);
    expect(rowOf(info, 'workspace')?.path.split(' · ')).toHaveLength(2);
    expect(app.storage.repos()).toEqual([path.join(workspace, 'api'), path.join(workspace, 'web')]);
  });

  it('rejects an unknown target', async () => {
    const app = await start();
    const home = temp.create();
    expect((await changeFolder(app, 'log:unknown', home)).statusCode).toBe(400);
    expect((await changeFolder(app, '../etc', home)).statusCode).toBe(400);
  });

  it('rejects a missing or relative folder', async () => {
    const app = await start();
    const missing = await changeFolder(app, 'logs');
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error.code).toBe('invalid_request');
    expect((await changeFolder(app, 'logs', 'work')).statusCode).toBe(400);
  });
});

describe('teams', () => {
  function makePlugin(name: string): string {
    const dir = path.join(temp.create(), name);
    mkdirSync(path.join(dir, 'agents'), { recursive: true });
    mkdirSync(path.join(dir, '.claude-plugin'));
    writeFileSync(
      path.join(dir, '.claude-plugin', 'plugin.json'),
      JSON.stringify({ name, description: 'Team Lead → Design → Develop → QA' }),
    );
    writeFileSync(
      path.join(dir, 'agents', 'team-lead.md'),
      '---\nname: team-lead\ndescription: Phân tích requirement, rã task\nmodel: opus\n---\nPrompt body',
    );
    writeFileSync(
      path.join(dir, 'agents', 'qa.md'),
      '---\nname: qa\ndescription: "Viết UT, ST và chạy test"\nmodel: claude-sonnet-5-5\n---\n',
    );
    writeFileSync(path.join(dir, 'agents', 'notes.txt'), 'not an agent');
    return dir;
  }

  it('adds a team from the plugin folder the user picks', async () => {
    const pluginDir = makePlugin('aidd-game');
    const app = await start();

    const teams = (await post(app, '/api/teams', { folder: pluginDir })).json() as Team[];
    expect(teams).toHaveLength(1);
    expect(teams[0]).toMatchObject({
      id: 'aidd-game',
      name: 'Team Game',
      plugin: 'aidd-game',
      flow: 'Team Lead → Design → Develop → QA',
      repos: [],
      agents: [
        { name: 'QA', model: 'Sonnet 5.5', role: 'Viết UT, ST và chạy test', file: 'agents/qa.md' },
        {
          name: 'Team Lead',
          model: 'Opus 5.5',
          role: 'Phân tích requirement, rã task',
          file: 'agents/team-lead.md',
        },
      ],
    });
    expect(teams[0]?.scannedAt).not.toBeNull();
    expect((await app.server.inject({ method: 'GET', url: '/api/teams' })).json()).toEqual(teams);
  });

  it('keeps ids unique and refuses a missing plugin folder', async () => {
    const pluginDir = makePlugin('aidd-game');
    const app = await start();
    await post(app, '/api/teams', { folder: pluginDir });
    const teams = (await post(app, '/api/teams', { folder: pluginDir })).json() as Team[];
    expect(teams.map((team) => team.id)).toEqual(['aidd-game', 'aidd-game-2']);

    const missing = await post(app, '/api/teams', { folder: path.join(pluginDir, 'missing') });
    expect(missing.statusCode).toBe(404);
    expect((await app.server.inject({ method: 'GET', url: '/api/teams' })).json()).toHaveLength(2);
  });

  it('refuses a folder that holds no agent and adds no team', async () => {
    const app = await start();
    const empty = temp.create();
    const response = await post(app, '/api/teams', { folder: empty });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.message).toContain('agents/');
    mkdirSync(path.join(empty, 'agents'));
    expect((await post(app, '/api/teams', { folder: empty })).statusCode).toBe(400);
    expect((await app.server.inject({ method: 'GET', url: '/api/teams' })).json()).toEqual([]);
  });

  it('rescans a plugin after it was edited', async () => {
    const pluginDir = makePlugin('aidd-game');
    const app = await start();
    await post(app, '/api/teams', { folder: pluginDir });
    writeFileSync(path.join(pluginDir, 'agents', 'design.md'), '---\nname: design\nmodel: opus\n---\n');

    const teams = (await post(app, '/api/teams/aidd-game/rescan')).json() as Team[];
    expect(teams[0]?.agents.map((agent) => agent.name)).toEqual(['Design', 'QA', 'Team Lead']);
  });

  it('opens a Claude Code session in the plugin folder', async () => {
    const pluginDir = makePlugin('aidd-game');
    const system = fakeSystem();
    const app = await start({ system });
    await post(app, '/api/teams', { folder: pluginDir });

    expect((await post(app, '/api/teams/aidd-game/open-session')).statusCode).toBe(200);
    expect(system.openTerminal).toHaveBeenCalledWith(pluginDir, ['claude']);
  });

  it('answers 404 for an unknown team', async () => {
    const app = await start();
    for (const action of ['rescan', 'open-session']) {
      const response = await post(app, `/api/teams/nope/${action}`);
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe('not_found');
    }
  });
});

describe('demo mode', () => {
  it('serves the sample data of the design and writes nothing to disk', async () => {
    const home = path.join(temp.create(), 'never-created');
    const system = fakeSystem();
    const app = await start({ home, system, demo: true });

    const health = (await app.server.inject({ method: 'GET', url: '/api/health' })).json();
    expect(health.demo).toBe(true);
    expect(new Date(health.now).getFullYear()).toBe(2026);

    const teams = (await app.server.inject({ method: 'GET', url: '/api/teams' })).json() as Team[];
    expect(teams.map((team) => [team.name, team.agents.length])).toEqual([
      ['Team Game', 4],
      ['Team Platform', 3],
    ]);

    const before = (await app.server.inject({ method: 'GET', url: '/api/storage' })).json() as StorageInfo;
    expect(rowOf(before, 'database')).toEqual({
      id: 'database',
      path: '~/dev-cockpit/data.db',
      size: '18 MB',
    });
    expect((await changeFolder(app, 'logs', 'E:/work/')).json()).toEqual(before);
    expect((await post(app, '/api/teams', { folder: '~/.claude/plugins/aidd-game/' })).json()).toHaveLength(
      2,
    );
    await post(app, '/api/teams/game/open-session');
    expect(system.openTerminal).not.toHaveBeenCalled();

    const rescanned = (await post(app, '/api/teams/game/rescan')).json() as Team[];
    expect(rescanned[0]?.scannedAt).toBe(health.now);
    expect(existsSync(home)).toBe(false);
  });
});

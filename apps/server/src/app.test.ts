import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, type ServerEvent } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp, type App } from './app.js';
import { makeTempHome } from './test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(home = temp.create(), webDir?: string): Promise<App> {
  const app = await createApp({ config: { port: 0, home, demo: false }, webDir });
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

describe('storage', () => {
  it('creates data.db, logs/ and exports/ on first start', async () => {
    const home = path.join(temp.create(), 'nested', 'dev-cockpit');
    await start(home);
    for (const name of ['data.db', 'logs', 'exports']) expect(existsSync(path.join(home, name))).toBe(true);
  });
});

describe('GET /api/health', () => {
  it('returns ok', async () => {
    const app = await start();
    const response = await app.server.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      version: '0.1.0',
      demo: false,
      address: '127.0.0.1:0',
      now: null,
    });
  });
});

describe('settings API', () => {
  it('returns the design defaults before anything is saved', async () => {
    const app = await start();
    const response = await app.server.inject({ method: 'GET', url: '/api/settings' });
    expect(response.json()).toEqual(DEFAULT_SETTINGS);
  });

  it('persists a patch across restart', async () => {
    const home = temp.create();
    const first = await start(home);
    const patched = await first.server.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { on: { jira: false }, models: { scribe: 'Opus 5.5' }, logs: { note: { keep: '1 năm' } } },
    });
    expect(patched.statusCode).toBe(200);
    await first.server.close();
    apps.length = 0;

    const second = await start(home);
    const settings = (await second.server.inject({ method: 'GET', url: '/api/settings' })).json();
    expect(settings.on.jira).toBe(false);
    expect(settings.on.git).toBe(true);
    expect(settings.models.scribe).toBe('Opus 5.5');
    expect(settings.logs.note).toEqual({ auto: true, summary: false, keep: '1 năm' });
  });

  it('persists switching a module off', async () => {
    const home = temp.create();
    const first = await start(home);
    await first.server.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { modules: { grade: false } },
    });
    await first.server.close();
    apps.length = 0;

    const second = await start(home);
    const settings = (await second.server.inject({ method: 'GET', url: '/api/settings' })).json();
    expect(settings.modules.grade).toBe(false);
    expect(settings.modules.meetings).toBe(true);
  });

  it('treats settings saved before modules existed as every module on', async () => {
    const app = await start();
    app.kv.writeMany({ on: { ...DEFAULT_SETTINGS.on, jira: false } });
    const settings = (await app.server.inject({ method: 'GET', url: '/api/settings' })).json();
    expect(settings.on.jira).toBe(false);
    expect(settings.modules).toEqual(DEFAULT_SETTINGS.modules);
  });

  it('rejects an invalid body with the common error shape', async () => {
    const app = await start();
    const response = await app.server.inject({
      method: 'PATCH',
      url: '/api/settings',
      payload: { on: { chApp: true } },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('invalid_request');
    expect(typeof response.json().error.message).toBe('string');
  });

  it('rejects malformed JSON with the common error shape', async () => {
    const app = await start();
    const response = await app.server.inject({
      method: 'PATCH',
      url: '/api/settings',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('bad_request');
  });
});

describe('sync status', () => {
  it('lists registered sources with their last sync', async () => {
    const app = await start();
    app.sync.register('jira', 'Jira');
    app.sync.register('hooks', 'Claude hooks', { realtime: true });
    app.sync.report('jira', new Date('2026-11-20T03:13:00.000Z'));
    const response = await app.server.inject({ method: 'GET', url: '/api/sync-status' });
    expect(response.json()).toEqual([
      { id: 'jira', label: 'Jira', lastSyncAt: '2026-11-20T03:13:00.000Z', realtime: false },
      { id: 'hooks', label: 'Claude hooks', lastSyncAt: null, realtime: true },
    ]);
  });
});

describe('realtime', () => {
  it('sends settings.changed to connected clients', async () => {
    const app = await start();
    await app.server.listen({ host: '127.0.0.1', port: 0 });
    const address = app.server.server.address();
    if (!address || typeof address === 'string') throw new Error('no address');

    const socket = new WebSocket(`ws://127.0.0.1:${address.port}/ws`);
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    const received = new Promise<ServerEvent>((resolve) => {
      socket.once('message', (data) => resolve(JSON.parse(String(data)) as ServerEvent));
    });

    await app.server.inject({ method: 'PATCH', url: '/api/settings', payload: { on: { git: false } } });
    const event = await received;
    socket.close();

    expect(event.type).toBe('settings.changed');
    if (event.type !== 'settings.changed') throw new Error('wrong event');
    expect(event.payload.on.git).toBe(false);
    expect(Number.isNaN(Date.parse(event.at))).toBe(false);
  });
});

describe('web app serving', () => {
  function makeWebDir(): string {
    const dir = path.join(temp.create(), 'web');
    mkdirSync(path.join(dir, 'assets'), { recursive: true });
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Dev Cockpit</title>');
    writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
    return dir;
  }

  it('serves index.html for app routes and static files as they are', async () => {
    const app = await start(temp.create(), makeWebDir());
    for (const url of ['/', '/settings', '/agents?x=1']) {
      const response = await app.server.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain('<title>Dev Cockpit</title>');
    }
    const asset = await app.server.inject({ method: 'GET', url: '/assets/app.js' });
    expect(asset.body).toBe('console.log(1)');
  });

  it('answers unknown API paths with 404 JSON, never with index.html', async () => {
    const app = await start(temp.create(), makeWebDir());
    for (const url of ['/api/khong-co', '/hooks/x', '/api']) {
      const response = await app.server.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe('not_found');
    }
  });

  it('serves only the API when the web app is not built', async () => {
    const app = await start(temp.create(), path.join(temp.create(), 'missing'));
    expect((await app.server.inject({ method: 'GET', url: '/' })).statusCode).toBe(404);
    expect((await app.server.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
  });
});

describe('offline mode', () => {
  it('uses no external source: no Claude, GitHub, Atlassian, notification, terminal or dialog', async () => {
    const app = await createApp({ config: { port: 0, home: temp.create(), demo: false, offline: true } });
    apps.push(app);

    expect(app.agents.isEnabled('assistant')).toBe(false);
    // With their real sources these would run `gh` and open the Atlassian sign-in page.
    expect(await app.prs.refresh()).toEqual([]);
    expect(await app.jira.refresh({ interactive: true })).toEqual([]);
    // The native folder dialog is never shown; the request ends as if the user had cancelled it.
    const before = (await app.server.inject({ method: 'GET', url: '/api/storage' })).json();
    const folder = await app.server.inject({
      method: 'POST',
      url: '/api/storage/change-folder',
      payload: { target: 'workspace' },
    });
    expect(folder.statusCode).toBe(200);
    expect(folder.json()).toEqual(before);
    // Storage and logic still work on the real data folder.
    app.overview.addTodo('Việc thử');
    expect(app.tasks.listTasks()).toHaveLength(1);
  });
});

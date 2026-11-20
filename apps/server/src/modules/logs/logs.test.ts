import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, type LogFile, type LogsOverview, type ServerEvent } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { fixedClock } from '../../clock.js';
import { EventBus } from '../../realtime/event-bus.js';
import { makeTempHome } from '../../test/temp-home.js';
import { MemoryLogStore } from './log-store.js';
import { LogsService } from './logs.service.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { home?: string; demo?: boolean } = {}): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: options.home ?? temp.create(), demo: options.demo ?? false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
  });
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

function memoryLogs(now = new Date(2026, 10, 20, 10, 15)) {
  const bus = new EventBus();
  const events: ServerEvent[] = [];
  bus.subscribe((event) => events.push(event));
  return { logs: new LogsService(new MemoryLogStore(), bus, fixedClock(now)), events };
}

describe('writing logs', () => {
  it('names files <category>_<description>_yyyymmdd.md, with an optional summary', () => {
    const { logs, events } = memoryLogs();
    const file = logs.write({
      category: 'meeting',
      stem: 'design-review-man-hinh-ket-qua',
      date: '2026-11-16',
      content: 'full',
      summary: 'short',
    });
    expect(file).toEqual({
      category: 'meeting',
      name: 'meeting_design-review-man-hinh-ket-qua_20261116.md',
      date: '2026-11-16',
      summary: false,
    });
    expect(logs.read('meeting', 'meeting_design-review-man-hinh-ket-qua_20261116_summary.md')).toBe('short');
    expect(events.map((event) => event.type)).toEqual(['logs.changed']);
  });

  it('uses the folder name of the category as prefix and keeps the given stem as is', () => {
    const { logs } = memoryLogs();
    expect(logs.write({ category: 'oneonone', stem: 'minh-anh', date: '2026-11-05', content: '' }).name).toBe(
      '1on1_minh-anh_20261105.md',
    );
    expect(
      logs.write({ category: 'grade', stem: 'eval_FY2026_2nd_toi', date: '2026-11-18', content: '' }).name,
    ).toBe('grade_eval_FY2026_2nd_toi_20261118.md');
  });

  it('replaces a log written again on the same day', () => {
    const { logs } = memoryLogs();
    logs.write({ category: 'plan', stem: 'lobby-load', date: '2026-11-19', content: 'v13' });
    logs.write({ category: 'plan', stem: 'lobby-load', date: '2026-11-19', content: 'v14' });
    expect(logs.list('plan')).toHaveLength(1);
    expect(logs.read('plan', 'plan_lobby-load_20261119.md')).toBe('v14');
  });

  it('refuses names that would leave the folder', () => {
    const { logs } = memoryLogs();
    expect(() =>
      logs.write({ category: 'note', stem: '../../evil', date: '2026-11-20', content: '' }),
    ).toThrow('Tên file không hợp lệ');
    for (const name of ['../secret.md', 'a/b.md', 'a\\b.md', '..', '']) {
      expect(() => logs.read('note', name)).toThrow('Tên file không hợp lệ');
      expect(() => logs.addToInbox(name, 'x')).toThrow('Tên file không hợp lệ');
    }
  });
});

describe('listing and overview', () => {
  it('lists newest first, filters by date and does not count summaries', () => {
    const { logs } = memoryLogs();
    logs.write({ category: 'meeting', stem: 'a', date: '2026-11-01', content: '', summary: '' });
    logs.write({ category: 'meeting', stem: 'b', date: '2026-11-10', content: '' });
    logs.write({ category: 'meeting', stem: 'c', date: '2026-11-20', content: '' });

    expect(logs.list('meeting').map((file) => file.name)).toEqual([
      'meeting_c_20261120.md',
      'meeting_b_20261110.md',
      'meeting_a_20261101.md',
      'meeting_a_20261101_summary.md',
    ]);
    expect(logs.list('meeting', { from: '2026-11-05', to: '2026-11-10' }).map((file) => file.name)).toEqual([
      'meeting_b_20261110.md',
    ]);
    expect(logs.overview().folders).toMatchObject({ meeting: 3, sharing: 0 });
  });
});

describe('inbox', () => {
  it('keeps both files when a name is dropped twice', () => {
    const { logs } = memoryLogs();
    expect(logs.addToInbox('note.md', 'one')).toBe('note.md');
    expect(logs.addToInbox('note.md', 'two')).toBe('note-2.md');
    expect(logs.overview().inbox).toEqual(['note-2.md', 'note.md']);
    expect(logs.readInbox('note-2.md').toString()).toBe('two');
  });

  it('classifies a file into a category under the naming rule, keeping its extension', () => {
    const { logs } = memoryLogs();
    logs.addToInbox('Ghi am hop 18-11.vtt', 'WEBVTT');
    const file = logs.classify('Ghi am hop 18-11.vtt', 'meeting', 'hop-18-11', '2026-11-18');
    expect(file.name).toBe('meeting_hop-18-11_20261118.vtt');
    expect(logs.overview()).toMatchObject({ inbox: [], folders: { meeting: 1 } });
    expect(() => logs.classify('missing.md', 'note', 'x', '2026-11-18')).toThrow(
      'Không tìm thấy file trong inbox',
    );
  });
});

describe('search', () => {
  it('ignores case and Vietnamese accents and reports the line', () => {
    const { logs } = memoryLogs();
    logs.write({
      category: 'meeting',
      stem: 'tech-sync',
      date: '2026-11-12',
      content: '# Tech sync\nChốt dùng Redis để cache leaderboard\nViệc khác',
    });
    logs.write({
      category: 'note',
      stem: 'y-tuong',
      date: '2026-11-13',
      content: 'redis cho danh sách vai trò',
    });

    expect(logs.search('CHOT DUNG redis')).toEqual([
      {
        category: 'meeting',
        name: 'meeting_tech-sync_20261112.md',
        line: 2,
        text: 'Chốt dùng Redis để cache leaderboard',
      },
    ]);
    expect(logs.search('redis').map((hit) => hit.category)).toEqual(['meeting', 'note']);
    expect(logs.search('redis', { category: 'note' })).toHaveLength(1);
    expect(logs.search('redis', { limit: 1 })).toHaveLength(1);
    expect(logs.search('   ')).toEqual([]);
  });
});

describe('retention', () => {
  it('computes the first kept date for each "Giữ" option', () => {
    const { logs } = memoryLogs(new Date(2026, 10, 20));
    expect(logs.retentionCutoff('Vĩnh viễn')).toBeNull();
    expect(logs.retentionCutoff('6 tháng')).toBe('2026-05-20');
    expect(logs.retentionCutoff('1 năm')).toBe('2025-11-20');
    // "2 kỳ": the current period (FY2026_2nd) and the one before it (from 04/2026).
    expect(logs.retentionCutoff('2 kỳ')).toBe('2026-04-01');
  });

  it('deletes only dated logs older than the cutoff of their category', () => {
    const { logs } = memoryLogs(new Date(2026, 10, 20));
    logs.write({ category: 'note', stem: 'old', date: '2026-03-31', content: '' });
    logs.write({ category: 'note', stem: 'kept', date: '2026-04-01', content: '' });
    logs.write({ category: 'agent', stem: 'old', date: '2025-11-19', content: '', summary: '' });
    logs.write({ category: 'meeting', stem: 'ancient', date: '2020-01-01', content: '' });
    logs.addToInbox('undated.md', '');

    const removed = logs.applyRetention(DEFAULT_SETTINGS.logs);
    expect(removed.map((file) => file.name).sort()).toEqual([
      'agent_old_20251119.md',
      'agent_old_20251119_summary.md',
      'note_old_20260331.md',
    ]);
    expect(logs.list('note').map((file) => file.name)).toEqual(['note_kept_20260401.md']);
    expect(logs.list('meeting')).toHaveLength(1);
    expect(logs.overview().inbox).toEqual(['undated.md']);
  });
});

describe('logs API', () => {
  it('reads and lists logs from the real folders, including a relocated category', async () => {
    const home = temp.create();
    const app = await start({ home });
    mkdirSync(path.join(home, 'logs', 'meeting'), { recursive: true });
    writeFileSync(path.join(home, 'logs', 'meeting', 'meeting_daily_20261120.md'), 'Nội dung họp');

    const overview = (await app.server.inject({ method: 'GET', url: '/api/logs' })).json() as LogsOverview;
    expect(overview).toMatchObject({ inbox: [], folders: { meeting: 1 } });

    const list = (
      await app.server.inject({ method: 'GET', url: '/api/logs/meeting?from=2026-11-01' })
    ).json();
    expect((list as LogFile[]).map((file) => file.name)).toEqual(['meeting_daily_20261120.md']);

    const file = await app.server.inject({
      method: 'GET',
      url: '/api/logs/meeting/meeting_daily_20261120.md',
    });
    expect(file.json()).toEqual({ name: 'meeting_daily_20261120.md', content: 'Nội dung họp' });
  });

  it('answers 404 for a missing log and 400 for a bad category, name or date', async () => {
    const app = await start();
    const get = (url: string) => app.server.inject({ method: 'GET', url });
    expect((await get('/api/logs/meeting/none.md')).statusCode).toBe(404);
    expect((await get('/api/logs/unknown')).statusCode).toBe(400);
    expect((await get('/api/logs/meeting?from=yesterday')).statusCode).toBe(400);
    expect((await get('/api/logs/meeting/..%2F..%2Fdata.db')).statusCode).toBe(400);
    expect((await get('/api/logs/search?q=')).statusCode).toBe(400);
  });

  it('stores an uploaded file in the inbox, text or binary', async () => {
    const home = temp.create();
    const app = await start({ home });
    const upload = (payload: object) =>
      app.server.inject({ method: 'POST', url: '/api/logs/inbox', payload });

    expect((await upload({ name: 'note.md', content: 'ý tưởng' })).json()).toEqual({ name: 'note.md' });
    const binary = Buffer.from([0, 255, 1, 2]);
    await upload({ name: 'rec.docx', content: binary.toString('base64'), encoding: 'base64' });

    expect(readFileSync(path.join(home, 'logs', 'inbox', 'note.md'), 'utf8')).toBe('ý tưởng');
    expect(readFileSync(path.join(home, 'logs', 'inbox', 'rec.docx'))).toEqual(binary);
    expect((await upload({ name: '../x.md', content: '' })).statusCode).toBe(400);
  });

  it('saves an export into the exports folder and accepts only .md names', async () => {
    const home = temp.create();
    const app = await start({ home });
    const save = (name: string) =>
      app.server.inject({ method: 'POST', url: '/api/exports', payload: { name, content: '# Plan' } });

    const response = await save('plan_lobby-load_20261119.md');
    expect(response.json().path.endsWith('/exports/plan_lobby-load_20261119.md')).toBe(true);
    expect(readFileSync(path.join(home, 'exports', 'plan_lobby-load_20261119.md'), 'utf8')).toBe('# Plan');
    expect((await save('../plan.md')).statusCode).toBe(400);
    expect((await save('plan.exe')).statusCode).toBe(400);
  });

  it('demo mode shows the counts of the design and writes nothing to disk', async () => {
    const home = path.join(temp.create(), 'never-created');
    const app = await start({ home, demo: true });

    const overview = (await app.server.inject({ method: 'GET', url: '/api/logs' })).json() as LogsOverview;
    expect(overview).toEqual({
      inbox: ['Ghi am hop 18-11.vtt', 'export_jira_nov.csv'],
      folders: { meeting: 14, sharing: 3, oneonone: 6, plan: 9, note: 5, agent: 12, tool: 8, grade: 3 },
    });

    app.logs.write({ category: 'meeting', stem: 'x', date: '2026-11-20', content: '' });
    expect(app.logs.overview().folders.meeting).toBe(15);
    await app.server.inject({ method: 'POST', url: '/api/exports', payload: { name: 'a.md', content: '' } });
    app.startBackground();
    expect(existsSync(home)).toBe(false);
  });
});

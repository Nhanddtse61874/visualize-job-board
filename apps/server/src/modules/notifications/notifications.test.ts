import type { JiraIssue, NotificationsState, PhaseNotice, PullRequest } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { fixedClock } from '../../clock.js';
import { makeTempHome } from '../../test/temp-home.js';
import { NotificationRules } from './notification-rules.js';

const temp = makeTempHome();
const apps: App[] = [];

function fakeDesktop() {
  return { show: vi.fn(async () => undefined), playSound: vi.fn(async () => undefined) };
}

async function start(options: { demo?: boolean; desktop?: ReturnType<typeof fakeDesktop> } = {}) {
  const desktop = options.desktop ?? fakeDesktop();
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: options.demo ?? false },
    system: { openTerminal: async () => undefined },
    openUrl: async () => undefined,
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    desktop,
  });
  apps.push(app);
  return { app, desktop };
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const pr = (number: number, change: Partial<PullRequest> = {}): PullRequest => ({
  number,
  title: `PR ${number}`,
  repo: 'acme/api',
  url: `https://github.com/acme/api/pull/${number}`,
  author: 'me',
  branch: 'feature/x',
  ticket: null,
  ci: 'pass',
  review: 'open',
  mergedAt: null,
  meta: '',
  ...change,
});

const ticket = (key: string, change: Partial<JiraIssue> = {}): JiraIssue => ({
  key,
  title: `Việc ${key}`,
  type: 'Task',
  priority: 'TB',
  status: 'To Do',
  statusCategory: 'todo',
  due: '2026-11-20',
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: `https://acme.atlassian.net/browse/${key}`,
  mine: true,
  ...change,
});

describe('NotificationsService', () => {
  it('records a notification, counts it as unread and uses the enabled channels', async () => {
    const { app, desktop } = await start();
    const events: string[] = [];
    app.bus.subscribe((event) => events.push(event.type));

    const sent = app.notifications.notify({
      rule: 'nFail',
      title: 'Phase lỗi',
      body: 'PROJ-149 · QA',
      link: '/agents',
    });

    expect(sent).toMatchObject({ rule: 'nFail', title: 'Phase lỗi', read: false, link: '/agents' });
    expect(app.notifications.state()).toMatchObject({ unread: 1, items: [{ title: 'Phase lỗi' }] });
    expect(events).toContain('notifications.changed');
    expect(desktop.show).toHaveBeenCalledWith('Phase lỗi', 'PROJ-149 · QA');
    // "Kênh: Âm thanh" is off by default.
    expect(desktop.playSound).not.toHaveBeenCalled();
  });

  it('sends nothing for a rule that is switched off', async () => {
    const { app, desktop } = await start();
    // "Ticket đến hạn" is off by default.
    expect(app.notifications.notify({ rule: 'nDue', title: 'x', body: 'y' })).toBeNull();
    app.settings.update({ on: { nFail: false } });
    expect(app.notifications.notify({ rule: 'nFail', title: 'x', body: 'y' })).toBeNull();
    expect(app.notifications.state().unread).toBe(0);
    expect(desktop.show).not.toHaveBeenCalled();
  });

  it('follows the channel switches', async () => {
    const { app, desktop } = await start();
    app.settings.update({ on: { chPush: false, chSound: true } });
    app.notifications.notify({ rule: 'nFail', title: 'a', body: 'b' });
    expect(desktop.show).not.toHaveBeenCalled();
    expect(desktop.playSound).toHaveBeenCalledTimes(1);
    expect(app.notifications.state().unread).toBe(1);
  });

  it('notifies the same thing only once', async () => {
    const { app } = await start();
    const input = {
      rule: 'nMeet' as const,
      title: 'Họp sắp bắt đầu',
      body: 'Sprint Review',
      dedupeKey: 'meet:1',
    };
    expect(app.notifications.notify(input)).not.toBeNull();
    expect(app.notifications.notify(input)).toBeNull();
    expect(app.notifications.state().unread).toBe(1);
  });

  it('survives a failing desktop channel', async () => {
    const desktop = fakeDesktop();
    desktop.show.mockRejectedValue(new Error('no toast for you'));
    const { app } = await start({ desktop });
    expect(app.notifications.notify({ rule: 'nFail', title: 'a', body: 'b' })).not.toBeNull();
  });

  it('marks everything read through the API', async () => {
    const { app } = await start();
    app.notifications.notify({ rule: 'nFail', title: 'a', body: 'b' });
    app.notifications.notify({ rule: 'nDone', title: 'c', body: 'd' });

    const before = (await app.server.inject({ method: 'GET', url: '/api/notifications' })).json();
    expect((before as NotificationsState).unread).toBe(2);
    expect((before as NotificationsState).items.map((item) => item.title)).toEqual(['c', 'a']);

    const after = (await app.server.inject({ method: 'POST', url: '/api/notifications/read-all' })).json();
    expect(after as NotificationsState).toMatchObject({ unread: 0, items: [{ read: true }, { read: true }] });
  });

  it('demo mode shows the four unread notifications of the design and never touches the OS', async () => {
    const { app, desktop } = await start({ demo: true });
    expect(app.notifications.state().unread).toBe(4);
    expect(desktop.show).not.toHaveBeenCalled();
  });
});

describe('notification rules', () => {
  it('announces a PR that starts waiting for review and a CI that starts failing, not what was already there', async () => {
    const { app } = await start();
    app.prs.replace([pr(1, { review: 'mine' }), pr(2, { ci: 'fail' }), pr(3, { ci: 'run' })]);
    expect(app.notifications.state().unread).toBe(0);

    app.prs.replace([
      pr(1, { review: 'mine' }),
      pr(2, { ci: 'fail' }),
      pr(3, { ci: 'fail' }),
      pr(4, { review: 'mine', title: 'Thông báo realtime' }),
    ]);
    const items = app.notifications.state().items;
    expect(items.map((item) => [item.title, item.body]).sort()).toEqual([
      ['CI lỗi', '#3 PR 3'],
      ['PR chờ bạn review', '#4 Thông báo realtime'],
    ]);
    expect(items.every((item) => item.rule === 'nPR')).toBe(true);
  });

  it('words each phase notice by its kind', async () => {
    const { app } = await start();
    const notice = (kind: PhaseNotice['kind']): PhaseNotice => ({
      kind,
      runId: 'session:KAN-4',
      key: 'KAN-4',
      title: 'Thêm trang cài đặt',
      agent: 'Claude Code',
      session: 'KAN-4 · Claude Code',
      files: [],
      next: null,
      error: null,
    });
    for (const kind of ['done', 'review', 'waiting', 'failed'] as const)
      app.notificationRules.onPhase(notice(kind));
    const items = app.notifications.state().items;
    expect(items.map((item) => [item.rule, item.title]).sort()).toEqual([
      ['nConfirm', 'AIDD chờ bạn xác nhận'],
      ['nDone', 'Agent xong, chờ bạn duyệt'],
      ['nDone', 'Phase hoàn thành'],
      ['nFail', 'Phase lỗi'],
    ]);
    expect(items.find((item) => item.title === 'Agent xong, chờ bạn duyệt')?.body).toBe(
      'KAN-4 · Claude Code xong',
    );
  });

  it('announces tickets due today once, from 9:00, only when the rule is on', async () => {
    const { app } = await start();
    app.settings.update({ on: { nDue: true } });
    const issues = [
      ticket('PROJ-150'),
      ticket('PROJ-151', { due: '2026-11-21' }),
      ticket('PROJ-152', { statusCategory: 'done' }),
      ticket('PROJ-153', { mine: false }),
    ];
    const rulesAt = (hour: number, day = 20) =>
      new NotificationRules(app.notifications, app.kv, fixedClock(new Date(2026, 10, day, hour, 0)));

    rulesAt(8).checkDueTickets(issues);
    expect(app.notifications.state().unread).toBe(0);

    rulesAt(9).checkDueTickets(issues);
    rulesAt(10).checkDueTickets(issues);
    expect(app.notifications.state().items.map((item) => item.body)).toEqual(['PROJ-150 Việc PROJ-150']);

    rulesAt(9, 21).checkDueTickets(issues);
    expect(app.notifications.state().items.map((item) => item.body)).toEqual([
      'PROJ-151 Việc PROJ-151',
      'PROJ-150 Việc PROJ-150',
    ]);
  });
});

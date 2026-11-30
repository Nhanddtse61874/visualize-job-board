import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';
import type { CalendarEvent } from './calendar-source.js';

const temp = makeTempHome();
const apps: App[] = [];

afterEach(async () => {
  vi.useRealTimers();
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const at = (hour: number, minute: number): Date => new Date(2026, 10, 20, hour, minute);

const REVIEW: CalendarEvent = {
  id: 'review',
  subject: 'Sprint Review',
  start: at(10, 30).toISOString(),
  end: at(11, 30).toISOString(),
  organizer: 'Thu Trang',
  isOrganizer: false,
  attendeeCount: 8,
  joinUrl: 'https://teams.microsoft.com/l/meetup-join/abc',
  allDay: false,
  cancelled: false,
};

async function start(): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: false },
    calendar: { list: async () => [REVIEW] },
  });
  apps.push(app);
  return app;
}

describe('meetings on the Overview and in notifications', () => {
  it('shows today’s meeting, offers to join when it is about to start, and reminds once', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(9, 0));
    const app = await start();
    await app.calendarSync.poll();

    let overview = app.overview.get();
    expect(overview.kpis).toMatchObject({ meetingsToday: 1, nextMeeting: 'Sprint Review 10:30' });
    expect(overview.timeline).toEqual([
      {
        at: REVIEW.start,
        until: REVIEW.end,
        title: 'Sprint Review',
        meta: 'Teams · 8 người',
        kind: 'meet',
        action: null,
      },
    ]);
    app.meetings.tick();
    expect(app.notifications.state().items).toEqual([]);

    vi.setSystemTime(at(10, 21));
    app.meetings.tick();
    app.meetings.tick();
    expect(
      app.notifications.state().items.map((item) => [item.rule, item.title, item.body, item.link]),
    ).toEqual([['nMeet', 'Họp sắp bắt đầu', 'Sprint Review lúc 10:30 trên Teams', REVIEW.joinUrl]]);
    overview = app.overview.get();
    expect(overview.timeline[0]).toMatchObject({
      meta: 'Teams · 8 người · bắt đầu sau 9 phút',
      action: { label: 'Tham gia Teams', link: REVIEW.joinUrl },
    });
    expect(overview.attention).toEqual([
      {
        id: expect.stringMatching(/^meet:/),
        kind: 'meet',
        when: 'sau 9 phút',
        title: 'Sprint Review lúc 10:30 trên Teams',
        action: { label: 'Tham gia Teams', link: REVIEW.joinUrl },
      },
    ]);
  });

  it('asks for the transcript when a meeting somebody else organised has ended', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at(9, 0));
    const app = await start();
    await app.calendarSync.poll();

    vi.setSystemTime(at(11, 31));
    app.meetings.tick();
    expect(
      app.notifications.state().items.map((item) => [item.rule, item.title, item.body, item.link]),
    ).toEqual([['nTranscript', 'Cần tải transcript tay', 'Sprint Review đã họp xong', '/meetings']]);
  });
});

import type { JiraIssue } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { fixedClock } from '../../clock.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { makeTempHome } from '../../test/temp-home.js';
import { DailyBriefService } from './daily-brief.service.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start() {
  const llm = new DemoLlmClient();
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
    openUrl: async () => undefined,
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    desktop: { show: async () => undefined, playSound: async () => undefined },
    llm,
  });
  apps.push(app);
  return { app, llm };
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const ticket: JiraIssue = {
  key: 'PROJ-144',
  title: 'Thiết kế màn hình kết quả',
  type: 'Task',
  priority: 'Cao',
  status: 'To Do',
  statusCategory: 'todo',
  due: null,
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: 'https://acme.atlassian.net/browse/PROJ-144',
  mine: true,
};

const BRIEF = {
  focusBlocks: [
    { start: '11:30', end: '13:00', title: 'PROJ-144 Thiết kế màn hình kết quả', reason: 'Ưu tiên cao' },
  ],
  prep: [{ meetingTitle: '1:1 với Team Lead', points: ['Tiến độ PROJ-140', 'Đề xuất bootstrap'] }],
};

/** A brief service on the app's services but with its own clock and meetings. */
function briefAt(app: App, hour: number, meetings: unknown[] = []) {
  return new DailyBriefService(
    app.kv,
    app.agents,
    app.ownRuns,
    {
      snapshot: () => ({ meetings, tickets: app.jira.list(), todos: [] }),
      changed: () => undefined,
    },
    fixedClock(new Date(2026, 10, 20, hour, 0)),
  );
}

describe('daily brief', () => {
  it('is made once a day from 8:00 and recorded as an ASSIST run', async () => {
    const { app, llm } = await start();
    app.jira.replace([ticket], new Date());
    llm.register('assistant.daily', () => ({ output: BRIEF }));

    await briefAt(app, 7).ensureToday();
    expect(llm.requests).toHaveLength(0);

    const brief = briefAt(app, 8);
    await brief.ensureToday();
    await brief.ensureToday();
    expect(llm.requests).toHaveLength(1);
    expect(brief.today()).toMatchObject(BRIEF);
    expect(llm.requests[0]?.prompt).toContain('PROJ-144');
    // Local time, not UTC: the agent plans around the time of day the user sees.
    expect(llm.requests[0]?.prompt).toContain('"now": "Thứ sáu 2026-11-20 08:00"');
    expect(llm.requests[0]?.tools).toBeUndefined();

    expect(app.ownRuns.list()[0]).toMatchObject({
      key: 'ASSIST',
      job: 'Lịch hôm nay 20/11',
      title: 'Gợi ý khối tập trung và chuẩn bị họp',
      outputs: ['Khối tập trung 11:30 · PROJ-144 Thiết kế màn hình kết quả', '2 điểm cho 1:1 với Team Lead'],
      end: 'Hiện trên Tổng quan',
    });
  });

  it('does not call Claude on an empty day or while the assistant is switched off', async () => {
    const { app, llm } = await start();
    llm.register('assistant.daily', () => ({ output: BRIEF }));

    await briefAt(app, 9).ensureToday();
    expect(llm.requests).toHaveLength(0);

    app.jira.replace([ticket], new Date());
    app.settings.update({ on: { assistant: false } });
    await briefAt(app, 9).ensureToday();
    expect(llm.requests).toHaveLength(0);
  });

  it('does not retry all day after a failure', async () => {
    const { app, llm } = await start();
    app.jira.replace([ticket], new Date());
    const brief = briefAt(app, 9);

    await brief.ensureToday(); // no canned answer registered: the run fails
    await brief.ensureToday();
    expect(llm.requests).toHaveLength(1);
    expect(brief.today()).toMatchObject({ focusBlocks: [], prep: [] });
  });

  it('is forgotten the next day', async () => {
    const { app } = await start();
    briefAt(app, 9).save(BRIEF);
    const tomorrow = new DailyBriefService(
      app.kv,
      app.agents,
      app.ownRuns,
      { snapshot: () => ({ meetings: [], tickets: [], todos: [] }), changed: () => undefined },
      fixedClock(new Date(2026, 10, 21, 9, 0)),
    );
    expect(tomorrow.today()).toBeNull();
  });

  it('puts today’s focus blocks on the Overview timeline', async () => {
    const { app } = await start();
    const now = new Date();
    app.dailyBrief.save(BRIEF);

    const overview = app.overview.get();
    expect(overview.timeline).toEqual([
      {
        at: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 11, 30).toISOString(),
        until: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 13, 0).toISOString(),
        title: 'Khối tập trung: PROJ-144 Thiết kế màn hình kết quả',
        meta: 'Ưu tiên cao · Trợ lý AI đề xuất',
        kind: 'focus',
        action: null,
      },
    ]);
  });
});

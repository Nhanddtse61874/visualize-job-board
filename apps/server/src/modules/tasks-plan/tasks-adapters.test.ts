import { toIsoDate } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';
import { tasksMcpSources } from './tasks-adapters.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
    openUrl: async () => undefined,
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    desktop: { show: async () => undefined, playSound: async () => undefined },
  });
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const dayMonth = (date: Date): string =>
  `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;

describe('personal tasks on the Overview', () => {
  it('lists single tasks, checklist items and PDCA items in progress', async () => {
    const app = await start();
    const today = new Date();
    const group = app.tasks.createGroup('Phòng Kỹ thuật', 'Department').id;

    const report = app.tasks.addTask(group, 'Gửi báo cáo tuần').id;
    app.tasks.updateTask(report, { due: toIsoDate(today) });

    const release = app.tasks.addTask(group, 'Chuẩn bị release v2').id;
    const board = app.tasks.addCheck(release, 'Chốt ngày freeze code');
    app.tasks.addCheck(release, 'Liệt kê màn hình cần QA');
    const firstCheck = board.groups[0]?.tasks.find((task) => task.id === release)?.checks[0]?.id ?? '';
    app.tasks.setCheck(release, firstCheck, true);

    const lobby = app.tasks.addTask(group, 'Giảm thời gian vào lobby').id;
    // A new plan starts with one Plan item in progress.
    app.tasks.createPlan(lobby, 'problem');

    const overview = app.overview.get();
    expect(overview.todos).toEqual([
      {
        text: 'Gửi báo cáo tuần',
        tag: `Hạn ${dayMonth(today)} · Phòng Kỹ thuật · việc đơn`,
        done: false,
        hot: true,
      },
      {
        text: 'Liệt kê màn hình cần QA',
        tag: 'Chuẩn bị release v2 · checklist 1/2',
        done: false,
        hot: false,
      },
      {
        text: 'Mô tả vấn đề bằng số liệu hiện tại',
        tag: 'Giảm thời gian vào lobby · PDCA Plan',
        done: false,
        hot: false,
      },
      { text: 'Chốt ngày freeze code', tag: 'Chuẩn bị release v2 · đã xong', done: true, hot: false },
    ]);
    expect(overview.kpis).toMatchObject({
      personalTasks: 3,
      groups: 1,
      nearestDue: `1 việc hạn ${dayMonth(today)}`,
      doneByYou: 0,
    });

    app.tasks.updateTask(report, { status: 'done' });
    expect(app.overview.get().kpis).toMatchObject({ personalTasks: 2, nearestDue: null, doneByYou: 1 });
  });

  it('adds a task typed on the Overview to the personal group, creating it when needed', async () => {
    const app = await start();
    app.overview.addTodo('Đặt lịch khám răng');
    app.overview.addTodo('Mua sách system design');

    const groups = app.tasks.board().groups;
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: 'Việc cá nhân', kind: 'Cá nhân' });
    expect(groups[0]?.tasks.map((task) => task.title)).toEqual([
      'Đặt lịch khám răng',
      'Mua sách system design',
    ]);
    expect(app.overview.get().todos.map((todo) => todo.tag)).toEqual([
      'Việc cá nhân · việc đơn',
      'Việc cá nhân · việc đơn',
    ]);
  });
});

describe('personal tasks for the MCP tools', () => {
  it('lists tasks and returns the current plan by title', async () => {
    const app = await start();
    const group = app.tasks.createGroup('Mission Q4', 'Mission').id;
    const plain = app.tasks.addTask(group, 'Gửi báo cáo tuần').id;
    app.tasks.updateTask(plain, { status: 'active', due: '2026-11-21' });
    const planned = app.tasks.addTask(group, 'Giảm thời gian vào lobby').id;
    app.tasks.createPlan(planned, 'problem');

    const sources = tasksMcpSources(app.tasks);
    expect(sources.personalTasks()).toEqual([
      {
        title: 'Gửi báo cáo tuần',
        group: 'Mission Q4',
        status: 'Đang làm',
        due: '2026-11-21',
        hasPlan: false,
      },
      {
        title: 'Giảm thời gian vào lobby',
        group: 'Mission Q4',
        status: 'Đang làm',
        due: null,
        hasPlan: true,
      },
    ]);
    expect(sources.planMarkdown('giam thoi gian vao lobby')).toContain('# Giảm thời gian vào lobby');
    expect(sources.planMarkdown('Gửi báo cáo tuần')).toBeNull();
    expect(sources.planMarkdown('Không có')).toBeNull();
  });
});

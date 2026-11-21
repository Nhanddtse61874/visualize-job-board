import { periodOf, type GradeSources, type GradeState } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

describe('plans written by "Việc cá nhân & Plan" as sources of "Grade roles"', () => {
  it('lists the plan file of a task and takes its PDCA items as the steps of an action', async () => {
    const app = await createApp({ config: { port: 4000, home: temp.create(), demo: false } });
    apps.push(app);
    const period = periodOf(new Date()).id;

    const group = app.tasks.createGroup('Mission Q4', 'Mission').id;
    const task = app.tasks.addTask(group, 'Giảm thời gian vào lobby').id;
    app.tasks.createPlan(task, 'problem');
    app.tasks.addItem(task, 'D', 'Gộp 6 request thành 1 endpoint bootstrap');
    const file = app.tasks.getPlan(task).fileName;
    expect(app.logs.list('plan').map((entry) => entry.name)).toContain(file);

    const sources = (
      await app.server.inject({ method: 'GET', url: `/api/grade/sources?period=${period}` })
    ).json() as GradeSources;
    expect(sources.plan).toEqual([{ src: file, name: 'Giảm thời gian vào lobby', steps: 3 }]);

    const state = (
      await app.server.inject({
        method: 'POST',
        url: '/api/grade/actions',
        payload: { period, type: 'plan', src: file },
      })
    ).json() as GradeState;
    const action = state.links[period]?.at(-1);
    expect(action).toMatchObject({ name: 'Giảm thời gian vào lobby', srcType: 'plan', extracting: false });
    expect(action?.steps.map((step) => [step.phase, step.text])).toEqual([
      ['P', 'Mô tả vấn đề bằng số liệu hiện tại'],
      ['P', 'Liệt kê việc cần làm trong tuần này'],
      ['D', 'Gộp 6 request thành 1 endpoint bootstrap'],
    ]);
  });
});

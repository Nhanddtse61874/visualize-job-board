import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../app.js';
import { makeTempHome } from '../test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];

/** An app whose PR, Jira and calendar sources count how often they are read. */
async function start() {
  const prs = vi.fn(async () => []);
  const jira = vi.fn(async () => []);
  const calendar = vi.fn(async () => []);
  const app = await createApp({
    config: { port: 0, home: temp.create(), demo: false },
    prSource: { list: prs },
    jiraSource: { listMyIssues: jira },
    calendar: { list: calendar },
  });
  apps.push(app);
  return { app, prs, jira, calendar };
}

const patch = (app: App, payload: object) =>
  app.server.inject({ method: 'PATCH', url: '/api/settings', payload });

/** Lets the polls that were just started finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

describe('background work of switched-off modules', () => {
  it('does not read the sources of modules that are off', async () => {
    const { app, prs, jira, calendar } = await start();
    await patch(app, { modules: { git: false, jira: false, meetings: false } });
    app.startBackground();
    await settle();
    expect(prs).not.toHaveBeenCalled();
    expect(jira).not.toHaveBeenCalled();
    expect(calendar).not.toHaveBeenCalled();
  });

  it('keeps reading the sources of modules that stay on', async () => {
    const { app, prs, jira } = await start();
    await patch(app, { modules: { git: false } });
    app.startBackground();
    await settle();
    expect(prs).not.toHaveBeenCalled();
    expect(jira).toHaveBeenCalled();
  });

  it('reads a source at once when its module is switched back on', async () => {
    const { app, prs, calendar } = await start();
    await patch(app, { modules: { git: false, meetings: false } });
    app.startBackground();
    await settle();

    await patch(app, { modules: { git: true, meetings: true } });
    await settle();
    expect(prs).toHaveBeenCalledTimes(1);
    expect(calendar).toHaveBeenCalledTimes(1);
  });

  it('records no notification for a module that is off', async () => {
    const { app } = await start();
    await patch(app, { modules: { git: false } });
    expect(app.notifications.notify({ rule: 'nPR', title: 'PR #1', body: '', link: null })).toBeNull();
    expect(app.notifications.notify({ rule: 'nDone', title: 'Xong', body: '', link: null })).not.toBeNull();
  });
});

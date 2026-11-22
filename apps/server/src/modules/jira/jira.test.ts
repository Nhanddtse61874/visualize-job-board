import type { JiraIssue } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';
import {
  JiraSourceError,
  parseIssues,
  toPriority,
  toStatusCategory,
  type JiraSource,
} from './jira-source.js';
import { AtlassianMcpJiraSource, type McpSession } from './mcp-jira-source.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { jiraSource?: JiraSource; demo?: boolean; home?: string } = {}): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: options.home ?? temp.create(), demo: options.demo ?? false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
    jiraSource: options.jiraSource,
    openUrl: async () => undefined,
  });
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const rawIssue = (key: string, fields: object) => ({ id: '1', key, fields });
const SITE = 'https://acme.atlassian.net/';

describe('parseIssues', () => {
  it('reads the fields the dashboard shows', () => {
    const raw = {
      issues: [
        rawIssue('PROJ-142', {
          summary: 'Refactor lobby socket handlers',
          status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
          priority: { name: 'High' },
          issuetype: { name: 'Sub-task', subtask: true },
          parent: { key: 'PROJ-140' },
          duedate: '2026-11-20',
          resolutiondate: null,
          customfield_10020: [
            { name: 'Sprint 22', state: 'closed' },
            { name: 'Sprint 23', state: 'active' },
          ],
        }),
      ],
    };
    expect(parseIssues(raw, SITE, true)).toEqual([
      {
        key: 'PROJ-142',
        title: 'Refactor lobby socket handlers',
        type: 'Sub-task',
        priority: 'Cao',
        status: 'In Progress',
        statusCategory: 'doing',
        due: '2026-11-20',
        parentKey: 'PROJ-140',
        resolvedAt: null,
        sprint: 'Sprint 23',
        url: 'https://acme.atlassian.net/browse/PROJ-142',
        mine: true,
      },
    ]);
  });

  it('finds issues inside other envelopes and fills gaps with defaults', () => {
    const wrapped = { data: { result: [rawIssue('AB-1', {})] } };
    expect(parseIssues(wrapped, SITE, false)).toEqual([
      expect.objectContaining({
        key: 'AB-1',
        title: 'AB-1',
        type: 'Task',
        priority: 'TB',
        statusCategory: 'todo',
        due: null,
        parentKey: null,
        sprint: null,
        mine: false,
      }),
    ]);
  });

  it('reads the trimmed fields of Atlassian MCP v2', () => {
    // Status, priority and type as observed from mcp.atlassian.com/v2/mcp on 22/11/2026: the status
    // category has a name but no key, the issue type has no subtask flag, custom fields are nested.
    // The sprint value inside customFields was not observed (no ticket was in a sprint).
    const raw = {
      data: {
        isLast: true,
        issues: [
          rawIssue('KAN-1', {
            summary: 'Review',
            status: { name: 'In Review', statusCategory: { name: 'In Progress' } },
            priority: { name: 'High' },
            issuetype: { name: 'Subtask' },
            parent: { key: 'KAN-9' },
            customFields: {
              customfield_10020: {
                id: 'customfield_10020',
                value: [{ name: 'Sprint 5', state: 'active' }],
              },
            },
          }),
          rawIssue('KAN-2', { status: { name: 'To Do', statusCategory: { name: 'To Do' } } }),
          rawIssue('KAN-3', { status: { name: 'Closed', statusCategory: { name: 'Done' } } }),
        ],
      },
    };
    expect(
      parseIssues(raw, SITE, true).map((issue) => [
        issue.key,
        issue.statusCategory,
        issue.type,
        issue.sprint,
      ]),
    ).toEqual([
      ['KAN-1', 'doing', 'Sub-task', 'Sprint 5'],
      ['KAN-2', 'todo', 'Task', null],
      ['KAN-3', 'done', 'Task', null],
    ]);
  });

  it('drops entries without a well-formed key and tolerates junk', () => {
    const raw = {
      issues: [rawIssue('PROJ-1) OR project = SECRET', {}), rawIssue('ok-1', {}), { key: 'X-1' }, null],
    };
    expect(parseIssues(raw, SITE, true)).toEqual([]);
    expect(parseIssues('text', SITE, true)).toEqual([]);
    expect(parseIssues(null, SITE, true)).toEqual([]);
  });

  it('maps Jira priorities and status categories', () => {
    expect(['Highest', 'High', 'Blocker', 'Medium', 'Low', 'Lowest', undefined].map(toPriority)).toEqual([
      'Cao',
      'Cao',
      'Cao',
      'TB',
      'Thấp',
      'Thấp',
      'TB',
    ]);
    expect(['new', 'indeterminate', 'done', undefined].map((key) => toStatusCategory(key))).toEqual([
      'todo',
      'doing',
      'done',
      'todo',
    ]);
  });
});

describe('AtlassianMcpJiraSource', () => {
  function fakeSession(properties: Record<string, unknown>, calls: [string, Record<string, unknown>][]) {
    const session: McpSession = {
      listTools: async () => [
        { name: 'getAccessibleAtlassianResources', inputSchema: {} },
        { name: 'searchJiraIssuesUsingJql', inputSchema: { properties } },
      ],
      callTool: async (name, args) => {
        calls.push([name, args]);
        if (name === 'getAccessibleAtlassianResources') {
          return JSON.stringify([
            { id: 'cloud-other', url: 'https://other.atlassian.net' },
            { id: 'cloud-acme', url: 'https://acme.atlassian.net' },
          ]);
        }
        const jql = String(args.jql);
        if (jql.startsWith('parent in')) {
          return JSON.stringify({
            issues: [
              rawIssue('PROJ-142', {
                summary: 'Sub của người khác',
                issuetype: { subtask: true },
                parent: { key: 'PROJ-140' },
              }),
              rawIssue('PROJ-144', {
                summary: 'Sub của tôi',
                issuetype: { subtask: true },
                parent: { key: 'PROJ-140' },
              }),
            ],
          });
        }
        return JSON.stringify({
          issues: [
            rawIssue('PROJ-140', { summary: 'Lobby realtime v2', issuetype: { name: 'Story' } }),
            rawIssue('PROJ-144', {
              summary: 'Sub của tôi',
              issuetype: { subtask: true },
              parent: { key: 'PROJ-140' },
            }),
          ],
        });
      },
      close: vi.fn(async () => undefined),
    };
    return session;
  }

  it('lists my tickets plus the sub-tasks of my tickets, on the preferred site', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const session = fakeSession({ cloudId: {}, jql: {}, fields: {}, maxResults: {} }, calls);
    const issues = await new AtlassianMcpJiraSource(async () => session, 'acme').listMyIssues({
      interactive: false,
    });

    expect(issues.map((issue) => [issue.key, issue.mine])).toEqual([
      ['PROJ-140', true],
      ['PROJ-144', true],
      ['PROJ-142', false],
    ]);
    expect(issues[0]?.url).toBe('https://acme.atlassian.net/browse/PROJ-140');
    const searches = calls.filter(([name]) => name === 'searchJiraIssuesUsingJql').map(([, args]) => args);
    expect(searches[0]).toMatchObject({ cloudId: 'cloud-acme', maxResults: 100 });
    expect(String(searches[0]?.jql)).toContain('assignee = currentUser()');
    expect(searches[1]?.jql).toBe('parent in (PROJ-140) ORDER BY key ASC');
    expect(session.close).toHaveBeenCalled();
  });

  it('reads the site list in the envelope Atlassian MCP v2 returns', async () => {
    // Shape observed from mcp.atlassian.com/v2/mcp on 22/11/2026.
    const calls: [string, Record<string, unknown>][] = [];
    const base = fakeSession({ cloudId: {}, jql: {}, fields: {}, maxResults: {} }, calls);
    const session: McpSession = {
      ...base,
      callTool: async (name, args) =>
        name === 'getAccessibleAtlassianResources'
          ? JSON.stringify({
              data: {
                resources: [{ cloudId: 'cloud-acme', url: 'https://acme.atlassian.net', products: ['jira'] }],
              },
            })
          : base.callTool(name, args),
    };
    const issues = await new AtlassianMcpJiraSource(async () => session).listMyIssues({ interactive: false });

    expect(issues[0]?.url).toBe('https://acme.atlassian.net/browse/PROJ-140');
    const search = calls.find(([name]) => name === 'searchJiraIssuesUsingJql')?.[1];
    expect(search).toMatchObject({ cloudId: 'cloud-acme' });
  });

  it('sends only the arguments the server advertises', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const session = fakeSession({ jql: {}, limit: {} }, calls);
    await new AtlassianMcpJiraSource(async () => session).listMyIssues({ interactive: false });
    const search = calls.find(([name]) => name === 'searchJiraIssuesUsingJql')?.[1];
    expect(Object.keys(search ?? {}).sort()).toEqual(['jql', 'limit']);
  });

  it('explains when the search tool is missing, and still closes the connection', async () => {
    const close = vi.fn(async () => undefined);
    const session: McpSession = { listTools: async () => [], callTool: async () => '', close };
    await expect(
      new AtlassianMcpJiraSource(async () => session).listMyIssues({ interactive: false }),
    ).rejects.toThrow('searchJiraIssuesUsingJql');
    expect(close).toHaveBeenCalled();
  });
});

const issue: JiraIssue = {
  key: 'PROJ-150',
  title: 'Thêm rate limit',
  type: 'Task',
  priority: 'Cao',
  status: 'To Do',
  statusCategory: 'todo',
  due: null,
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: 'https://acme.atlassian.net/browse/PROJ-150',
  mine: true,
};

describe('JiraService', () => {
  it('caches the tickets, reports the sync time and survives a restart', async () => {
    const home = temp.create();
    const first = await start({ home, jiraSource: { listMyIssues: async () => [issue] } });
    const events: string[] = [];
    first.bus.subscribe((event) => events.push(event.type));

    expect((await first.server.inject({ method: 'POST', url: '/api/jira/refresh' })).json()).toEqual([issue]);
    expect(events).toEqual(expect.arrayContaining(['jira.changed', 'sync.changed']));
    expect(first.sync.list().find((source) => source.id === 'jira')?.lastSyncAt).not.toBeNull();
    expect(first.integrations.list()).toContainEqual({ id: 'jira', state: 'ok' });
    await first.server.close();
    apps.length = 0;

    const second = await start({ home, jiraSource: { listMyIssues: async () => [] } });
    expect((await second.server.inject({ method: 'GET', url: '/api/jira' })).json()).toEqual([issue]);
  });

  it('keeps the last list and says why when the user is not signed in', async () => {
    const app = await start({
      jiraSource: {
        listMyIssues: async () => {
          throw new JiraSourceError('unconfigured', 'Chưa đăng nhập Atlassian');
        },
      },
    });
    expect(await app.jira.refresh()).toEqual([]);
    expect(app.integrations.list()).toContainEqual({
      id: 'jira',
      state: 'unconfigured',
      detail: 'Chưa đăng nhập Atlassian',
    });
  });

  it('opens the sign-in page only on the first refresh ever and when Jira is switched on again', async () => {
    const listMyIssues = vi.fn(async () => [issue]);
    const app = await start({ jiraSource: { listMyIssues } });

    expect(app.jira.takeFirstSignInOffer()).toBe(true);
    expect(app.jira.takeFirstSignInOffer()).toBe(false);

    await app.jira.refresh();
    expect(listMyIssues).toHaveBeenLastCalledWith({ interactive: false });

    app.settings.update({ on: { jira: false } });
    await app.jira.refresh();
    expect(listMyIssues).toHaveBeenCalledTimes(1);

    app.settings.update({ on: { jira: true } });
    await vi.waitFor(() => expect(listMyIssues).toHaveBeenCalledTimes(2));
    expect(listMyIssues).toHaveBeenLastCalledWith({ interactive: true });
  });

  it('"Đồng bộ ngay" reads at once, may open the sign-in page, and joins a read already running', async () => {
    let release: (issues: JiraIssue[]) => void = () => undefined;
    const listMyIssues = vi.fn(() => new Promise<JiraIssue[]>((resolve) => (release = resolve)));
    const app = await start({ jiraSource: { listMyIssues } });

    const clicks = [
      app.server.inject({ method: 'POST', url: '/api/jira/refresh' }),
      app.server.inject({ method: 'POST', url: '/api/jira/refresh' }),
    ];
    await vi.waitFor(() => expect(listMyIssues).toHaveBeenCalledTimes(1));
    expect(listMyIssues).toHaveBeenLastCalledWith({ interactive: true });
    release([issue]);
    for (const response of await Promise.all(clicks)) expect(response.json()).toEqual([issue]);
    expect(listMyIssues).toHaveBeenCalledTimes(1);
  });

  it('rejects a sign-in callback that it did not start', async () => {
    const app = await start();
    const bad = await app.server.inject({
      method: 'GET',
      url: '/api/jira/oauth/callback?code=abc&state=forged',
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.headers['content-type']).toContain('text/html');
    expect((await app.server.inject({ method: 'GET', url: '/api/jira/oauth/callback' })).statusCode).toBe(
      400,
    );
  });

  it('demo mode shows the tickets of the design, synced two minutes ago', async () => {
    const app = await start({ demo: true });
    const issues = app.jira.list();
    expect(issues.filter((entry) => entry.type !== 'Sub-task')).toHaveLength(7);
    expect(issues.filter((entry) => entry.type === 'Sub-task')).toHaveLength(7);
    expect(issues.filter((entry) => entry.due === '2026-11-20')).toHaveLength(2);
    const synced = app.sync.list().find((source) => source.id === 'jira');
    expect(app.clock.now().getTime() - new Date(synced?.lastSyncAt ?? 0).getTime()).toBe(120_000);
    expect(await app.jira.refresh()).toEqual(issues);
  });
});

import type { JiraIssue } from '@dev-cockpit/shared';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];
const clients: Client[] = [];

async function start(): Promise<{ app: App; url: URL }> {
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
    openUrl: async () => undefined,
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    desktop: { show: async () => undefined, playSound: async () => undefined },
  });
  apps.push(app);
  await app.server.listen({ host: '127.0.0.1', port: 0 });
  const address = app.server.server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  return { app, url: new URL(`http://127.0.0.1:${address.port}/mcp`) };
}

async function connect(url: URL): Promise<Client> {
  const client = new Client({ name: 'test-session', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(url));
  clients.push(client);
  return client;
}

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close().catch(() => undefined);
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const textOf = (result: unknown): string =>
  ((result as { content: { type: string; text: string }[] }).content[0]?.text ?? '') as string;

const issue: JiraIssue = {
  key: 'PROJ-150',
  title: 'Thêm rate limit',
  type: 'Task',
  priority: 'Cao',
  status: 'To Do',
  statusCategory: 'todo',
  due: '2026-11-20',
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: 'https://acme.atlassian.net/browse/PROJ-150',
  mine: true,
};

describe('dashboard MCP server', () => {
  it('offers the three read-only tools of the design', async () => {
    const { url } = await start();
    const { tools } = await (await connect(url)).listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(['get_plan', 'list_tasks', 'search_logs']);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
  });

  it('list_tasks returns the Jira tickets and can be narrowed to one source', async () => {
    const { app, url } = await start();
    app.jira.replace([issue], new Date());
    const client = await connect(url);

    const all = JSON.parse(textOf(await client.callTool({ name: 'list_tasks', arguments: {} })));
    expect(all.jira).toEqual([
      {
        key: 'PROJ-150',
        title: 'Thêm rate limit',
        type: 'Task',
        status: 'To Do',
        priority: 'Cao',
        due: '2026-11-20',
        parent: null,
        url: 'https://acme.atlassian.net/browse/PROJ-150',
      },
    ]);
    expect(all.personal).toEqual([]);

    const personal = JSON.parse(
      textOf(await client.callTool({ name: 'list_tasks', arguments: { source: 'personal' } })),
    );
    expect(personal.jira).toBeUndefined();
  });

  it('search_logs finds lines regardless of case and accents', async () => {
    const { app, url } = await start();
    app.logs.write({
      category: 'meeting',
      stem: 'tech-sync',
      date: '2026-11-12',
      content: 'Chốt dùng Redis để cache leaderboard',
    });
    const client = await connect(url);

    const hits = JSON.parse(
      textOf(await client.callTool({ name: 'search_logs', arguments: { query: 'chot dung redis' } })),
    );
    expect(hits).toEqual([
      {
        category: 'meeting',
        name: 'meeting_tech-sync_20261112.md',
        line: 1,
        text: 'Chốt dùng Redis để cache leaderboard',
      },
    ]);
    const none = JSON.parse(
      textOf(await client.callTool({ name: 'search_logs', arguments: { query: 'redis', category: 'note' } })),
    );
    expect(none).toEqual([]);
  });

  it('get_plan falls back to the newest approved plan in the logs folder', async () => {
    const { app, url } = await start();
    app.logs.write({
      category: 'plan',
      stem: 'giam-thoi-gian-vao-lobby',
      date: '2026-11-18',
      content: '# v13',
    });
    app.logs.write({
      category: 'plan',
      stem: 'giam-thoi-gian-vao-lobby',
      date: '2026-11-19',
      content: '# v14',
    });
    const client = await connect(url);

    const plan = await client.callTool({ name: 'get_plan', arguments: { task: 'Giảm thời gian vào lobby' } });
    expect(textOf(plan)).toBe('# v14');
    const missing = await client.callTool({ name: 'get_plan', arguments: { task: 'Không có' } });
    expect(textOf(missing)).toBe('Không tìm thấy plan cho "Không có".');
  });

  it('rejects invalid tool arguments', async () => {
    const { url } = await start();
    const client = await connect(url);
    const result = await client.callTool({ name: 'search_logs', arguments: { query: '' } });
    expect(result.isError).toBe(true);
  });

  it('answers 503 while the MCP server is switched off, and 405 for other methods', async () => {
    const { app } = await start();
    expect((await app.server.inject({ method: 'GET', url: '/mcp' })).statusCode).toBe(405);
    app.settings.update({ on: { mcp: false } });
    const off = await app.server.inject({ method: 'POST', url: '/mcp', payload: {} });
    expect(off.statusCode).toBe(503);
    expect(off.json().error.code).toBe('mcp_off');
  });
});

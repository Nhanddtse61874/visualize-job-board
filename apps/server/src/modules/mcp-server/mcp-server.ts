import { LOG_CATEGORY_IDS, slugify, type JiraIssue } from '@dev-cockpit/shared';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { APP_VERSION } from '../../version.js';
import type { JiraService } from '../jira/jira.service.js';
import type { LogsService } from '../logs/logs.service.js';
import type { SettingsService } from '../settings/settings.service.js';

export interface McpPersonalTask {
  title: string;
  group: string;
  /** e.g. `Đang làm`, `Xong` */
  status: string;
  /** ISO `yyyy-mm-dd`, or null. */
  due: string | null;
  hasPlan: boolean;
}

/** What the personal-tasks module provides to the MCP tools. Empty until that module is wired in. */
export interface McpSources {
  personalTasks(): McpPersonalTask[];
  /** The current plan of a task as markdown; null when the task has no plan or is unknown. */
  planMarkdown(taskTitle: string): string | null;
}

export const EMPTY_MCP_SOURCES: McpSources = { personalTasks: () => [], planMarkdown: () => null };

const MAX_HITS = 30;
const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const json = (value: unknown) => text(JSON.stringify(value, null, 1));

function jiraTask(issue: JiraIssue) {
  return {
    key: issue.key,
    title: issue.title,
    type: issue.type,
    status: issue.status,
    priority: issue.priority,
    due: issue.due,
    parent: issue.parentKey,
    url: issue.url,
  };
}

/**
 * The dashboard's MCP server: read-only tools that let a Claude Code session look up the user's
 * tasks, plans and logs. Stateless: every request gets a fresh server, so nothing is kept between calls.
 */
function buildServer(deps: { sources: McpSources; jira: JiraService; logs: LogsService }): McpServer {
  const server = new McpServer({ name: 'dev-cockpit', version: APP_VERSION });

  server.registerTool(
    'list_tasks',
    {
      title: 'Danh sách task',
      description:
        'Liệt kê task của người dùng: việc cá nhân trong dashboard và ticket Jira được giao. Chỉ đọc.',
      inputSchema: {
        source: z.enum(['all', 'personal', 'jira']).default('all').describe('Nguồn task cần lấy'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ source }) =>
      json({
        personal: source === 'jira' ? undefined : deps.sources.personalTasks(),
        jira: source === 'personal' ? undefined : deps.jira.list().map(jiraTask),
      }),
  );

  server.registerTool(
    'get_plan',
    {
      title: 'Plan của một task',
      description:
        'Trả về plan (Purpose/Problem-driven + PDCA) của một việc cá nhân dưới dạng markdown. Chỉ đọc.',
      inputSchema: { task: z.string().min(1).max(200).describe('Tên task, đúng như trong list_tasks') },
      annotations: { readOnlyHint: true },
    },
    async ({ task }) => {
      const current = deps.sources.planMarkdown(task);
      if (current) return text(current);
      // Fall back to the newest approved version kept in the logs folder.
      const slug = slugify(task);
      const file = slug ? deps.logs.list('plan').find((entry) => entry.name.includes(slug)) : undefined;
      return file ? text(deps.logs.read('plan', file.name)) : text(`Không tìm thấy plan cho "${task}".`);
    },
  );

  server.registerTool(
    'search_logs',
    {
      title: 'Tìm trong logs',
      description:
        'Tìm trong thư mục logs của dashboard (log họp, sharing, 1on1, plan, ghi chú, lần chạy agent, đánh giá grade). Không phân biệt hoa thường và dấu. Chỉ đọc.',
      inputSchema: {
        query: z.string().min(1).max(200).describe('Từ khóa cần tìm'),
        category: z.enum(LOG_CATEGORY_IDS).optional().describe('Chỉ tìm trong một mục log'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ query, category }) => json(deps.logs.search(query, { category, limit: MAX_HITS })),
  );

  return server;
}

/** Serves the MCP server at `/mcp` (Streamable HTTP), for `claude mcp add --transport http`. */
export function registerMcpServer(
  app: FastifyInstance,
  deps: { sources: McpSources; jira: JiraService; logs: LogsService; settings: SettingsService },
): void {
  app.post('/mcp', async (request, reply) => {
    if (!deps.settings.getAll().on.mcp) {
      return reply
        .status(503)
        .send({ error: { code: 'mcp_off', message: 'MCP server của dashboard đang tắt' } });
    }
    const server = buildServer(deps);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    reply.raw.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    reply.hijack();
    await transport.handleRequest(request.raw, reply.raw, request.body);
  });

  // Stateless: there is no session stream to open or to delete.
  const notAllowed = { error: { code: 'method_not_allowed', message: 'Chỉ hỗ trợ POST' } };
  app.get('/mcp', async (_request, reply) => reply.status(405).send(notAllowed));
  app.delete('/mcp', async (_request, reply) => reply.status(405).send(notAllowed));
}

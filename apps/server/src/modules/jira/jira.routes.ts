import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AtlassianMcpConnector } from './atlassian-mcp.js';
import { ISSUE_KEY } from './jira-source.js';
import type { JiraService } from './jira.service.js';

const keySchema = z.object({ key: z.string().regex(ISSUE_KEY) });
const callbackSchema = z.object({ code: z.string().min(1).max(4096), state: z.string().min(1).max(512) });

const page = (message: string): string =>
  `<!doctype html><html lang="vi"><meta charset="utf-8"><title>Dev Cockpit</title>` +
  `<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;` +
  `background:#0E1014;color:#E7E9EE;font-family:Inter,system-ui,sans-serif;font-size:15px">${message}</body></html>`;

export function registerJiraRoutes(
  app: FastifyInstance,
  jira: JiraService,
  atlassian: AtlassianMcpConnector,
): void {
  app.get('/api/jira', async () => jira.list());

  /** Description of one ticket for the detail panel of the Jira screen. */
  app.get('/api/jira/issues/:key/description', async (request) => {
    const { key } = keySchema.parse(request.params);
    return { key, description: await jira.description(key) };
  });

  /** "Đồng bộ ngay": reads the tickets now; opens the Atlassian sign-in page when none is stored. */
  app.post('/api/jira/refresh', async () => jira.refresh({ interactive: true }));

  /** Where Atlassian sends the browser back after sign-in. */
  app.get('/api/jira/oauth/callback', async (request, reply) => {
    const parsed = callbackSchema.safeParse(request.query);
    reply.type('text/html; charset=utf-8');
    if (!parsed.success) return reply.status(400).send(page('Đăng nhập Atlassian không thành công.'));
    try {
      await atlassian.finishAuth(parsed.data.code, parsed.data.state);
    } catch {
      return reply
        .status(400)
        .send(page('Đăng nhập Atlassian không thành công. Tắt rồi bật lại Jira để thử lại.'));
    }
    void jira.refresh();
    return page('Đã đăng nhập Atlassian. Bạn có thể đóng tab này.');
  });
}

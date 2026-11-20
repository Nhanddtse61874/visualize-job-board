import { LOG_CATEGORY_IDS } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ExportsService } from './exports.service.js';
import type { LogsService } from './logs.service.js';

const categorySchema = z.enum(LOG_CATEGORY_IDS);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const listQuerySchema = z.object({ from: isoDate.optional(), to: isoDate.optional() });
const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  category: categorySchema.optional(),
});
const MAX_UPLOAD_CHARS = 14_000_000; // ~10 MB of base64
const inboxSchema = z.strictObject({
  name: z.string().min(1).max(200),
  content: z.string().max(MAX_UPLOAD_CHARS),
  encoding: z.enum(['utf8', 'base64']).default('utf8'),
});
const exportSchema = z.strictObject({
  name: z.string().min(1).max(200),
  content: z.string().max(MAX_UPLOAD_CHARS),
});

export function registerLogsRoutes(
  app: FastifyInstance,
  logs: LogsService,
  exportsService: ExportsService,
): void {
  app.get('/api/logs', async () => logs.overview());

  app.get('/api/logs/search', async (request) => {
    const { q, category } = searchQuerySchema.parse(request.query);
    return logs.search(q, { category });
  });

  app.post('/api/logs/inbox', { bodyLimit: MAX_UPLOAD_CHARS + 1024 }, async (request) => {
    const { name, content, encoding } = inboxSchema.parse(request.body);
    return { name: logs.addToInbox(name, encoding === 'base64' ? Buffer.from(content, 'base64') : content) };
  });

  app.get('/api/logs/:category', async (request) => {
    const { category } = z.object({ category: categorySchema }).parse(request.params);
    return logs.list(category, listQuerySchema.parse(request.query));
  });

  app.get('/api/logs/:category/:name', async (request) => {
    const { category, name } = z.object({ category: categorySchema, name: z.string() }).parse(request.params);
    return { name, content: logs.read(category, name) };
  });

  app.post('/api/exports', { bodyLimit: MAX_UPLOAD_CHARS + 1024 }, async (request) => {
    const { name, content } = exportSchema.parse(request.body);
    return { path: exportsService.save(name, content) };
  });
}

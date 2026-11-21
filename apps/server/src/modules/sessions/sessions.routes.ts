import { SESSION_MESSAGE_MAX_LENGTH } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { hookEventSchema } from './hook-events.js';
import type { SessionsService } from './sessions.service.js';

/** A hook event is small; anything larger is not one. */
const HOOK_BODY_LIMIT = 256 * 1024;

export const sessionIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i),
});
export const sessionMessageSchema = z.object({
  text: z.string().trim().min(1).max(SESSION_MESSAGE_MAX_LENGTH),
});

export function registerSessionsRoutes(app: FastifyInstance, sessions: SessionsService): void {
  // Claude Code hooks post here. The event is validated and stored; nothing in it is ever run.
  app.post('/hooks/claude', { bodyLimit: HOOK_BODY_LIMIT }, async (request) => {
    const event = hookEventSchema.parse(request.body);
    return { ok: true, stored: sessions.handleHook(event) };
  });

  app.get('/api/sessions', async () => sessions.list());

  app.get('/api/sessions/:id/chat', async (request) => {
    const { id } = sessionIdParamsSchema.parse(request.params);
    return sessions.chat(id);
  });

  app.post('/api/sessions/:id/open', async (request) => {
    const { id } = sessionIdParamsSchema.parse(request.params);
    await sessions.open(id);
    return { ok: true };
  });

  app.post('/api/sessions/:id/messages', async (request) => {
    const { id } = sessionIdParamsSchema.parse(request.params);
    const { text } = sessionMessageSchema.parse(request.body);
    return sessions.send(id, text);
  });
}

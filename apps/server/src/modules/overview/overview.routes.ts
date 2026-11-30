import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AssistantService } from './assistant.service.js';
import type { OverviewService } from './overview.service.js';

const textSchema = z.strictObject({ text: z.string().trim().min(1).max(4000) });
const idSchema = z.object({ id: z.uuid() });
const attentionSchema = z.strictObject({ id: z.string().min(1).max(600) });

export function registerOverviewRoutes(
  app: FastifyInstance,
  overview: OverviewService,
  assistant: AssistantService,
): void {
  app.get('/api/overview', async () => overview.get());

  app.post('/api/overview/todos', async (request) => {
    overview.addTodo(textSchema.parse(request.body).text);
    return overview.get();
  });

  app.post('/api/overview/attention/dismiss', async (request) => {
    overview.dismissAttention(attentionSchema.parse(request.body).id);
    return overview.get();
  });

  /** Returns at once; the answer arrives later and is announced with `overview.changed`. */
  app.post('/api/assistant/ask', async (request) => {
    assistant.ask(textSchema.parse(request.body).text);
    return { ok: true };
  });

  app.post('/api/assistant/show', async (request) => {
    assistant.say('assistant', textSchema.parse(request.body).text);
    return { ok: true };
  });

  app.post('/api/assistant/dispatch/:id/confirm', async (request) => {
    await assistant.confirmDispatch(idSchema.parse(request.params).id);
    return { ok: true };
  });

  app.post('/api/assistant/dispatch/:id/cancel', async (request) => {
    assistant.cancelDispatch(idSchema.parse(request.params).id);
    return { ok: true };
  });
}

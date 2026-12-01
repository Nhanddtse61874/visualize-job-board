import { SESSION_MESSAGE_MAX_LENGTH } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AgentRunsService } from './agent-runs.service.js';

const phaseParamsSchema = z.object({
  runId: z.string().min(1).max(200),
  phase: z.coerce.number().int().min(0).max(50),
});
const messageSchema = z.object({ text: z.string().trim().min(1).max(SESSION_MESSAGE_MAX_LENGTH) });

export function registerAgentRunsRoutes(app: FastifyInstance, runs: AgentRunsService): void {
  app.get('/api/agent-runs', async () => runs.overview());

  app.get('/api/agent-runs/:runId/phases/:phase/chat', async (request) => {
    const { runId, phase } = phaseParamsSchema.parse(request.params);
    return runs.chat(runId, phase);
  });

  app.post('/api/agent-runs/:runId/phases/:phase/messages', async (request) => {
    const { runId, phase } = phaseParamsSchema.parse(request.params);
    const { text } = messageSchema.parse(request.body);
    return runs.send(runId, phase, text);
  });

  app.post('/api/agent-runs/:runId/phases/:phase/approve', async (request) => {
    const { runId, phase } = phaseParamsSchema.parse(request.params);
    return runs.approve(runId, phase);
  });

  app.post('/api/agent-runs/:runId/phases/:phase/open-session', async (request) => {
    const { runId, phase } = phaseParamsSchema.parse(request.params);
    await runs.openSession(runId, phase);
    return { ok: true };
  });
}

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { JiraBoardService } from './jira-board.service.js';

const querySchema = z.object({ scope: z.enum(['mine', 'project']).default('mine') });

export function registerJiraBoardRoutes(app: FastifyInstance, board: JiraBoardService): void {
  app.get('/api/jira-board', async (request) => board.get(querySchema.parse(request.query).scope));
}

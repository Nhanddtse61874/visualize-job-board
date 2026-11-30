import { ASSIGN_SOURCES, assignRequestSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AssignService } from './assign.service.js';

const draftQuery = z.object({ source: z.enum(ASSIGN_SOURCES), ref: z.string().trim().min(1).max(100) });

export function registerAssignRoutes(app: FastifyInstance, assign: AssignService): void {
  /** What the "Giao cho agent" dialog shows for one ticket or PR. */
  app.get('/api/assign/draft', async (request) => {
    const query = draftQuery.parse(request.query);
    return assign.draft(query.source, query.ref);
  });

  app.post('/api/assign', async (request) => assign.assign(assignRequestSchema.parse(request.body)));
}

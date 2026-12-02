import { folderPathSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Clock } from '../../clock.js';
import type { TeamsService } from './teams.service.js';

const addSchema = z.strictObject({ folder: folderPathSchema });
const paramsSchema = z.object({ id: z.string().min(1) });

export function registerTeamsRoutes(
  app: FastifyInstance,
  teams: TeamsService,
  options: { clock: Clock; demo: boolean },
): void {
  app.get('/api/teams', async () => teams.list());

  app.post('/api/teams', async (request) => {
    const { folder } = addSchema.parse(request.body);
    return options.demo ? teams.list() : teams.add(folder);
  });

  app.post('/api/teams/:id/rescan', async (request) => {
    const { id } = paramsSchema.parse(request.params);
    // Demo plugin folders do not exist on disk, so only the scan time moves.
    return options.demo ? teams.touch(id, options.clock.now()) : teams.rescan(id, options.clock.now());
  });

  app.post('/api/teams/:id/open-session', async (request) => {
    const { id } = paramsSchema.parse(request.params);
    if (!options.demo) await teams.openSession(id);
    return { ok: true };
  });
}

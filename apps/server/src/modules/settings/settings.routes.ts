import { settingsPatchSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import type { SettingsService } from './settings.service.js';

export function registerSettingsRoutes(app: FastifyInstance, settings: SettingsService): void {
  app.get('/api/settings', async () => settings.getAll());

  app.patch('/api/settings', async (request) => {
    const patch = settingsPatchSchema.parse(request.body);
    return settings.update(patch);
  });
}

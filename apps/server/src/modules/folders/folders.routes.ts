import { createFolderSchema, folderPathSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { FolderBrowser } from './folders.service.js';

const listQuerySchema = z.strictObject({ path: folderPathSchema.optional() });

export function registerFoldersRoutes(app: FastifyInstance, folders: FolderBrowser): void {
  app.get('/api/folders/roots', async () => folders.roots());
  app.get('/api/folders', async (request) => folders.list(listQuerySchema.parse(request.query).path));
  app.post('/api/folders', async (request) => {
    const { parent, name } = createFolderSchema.parse(request.body);
    return folders.create(parent, name);
  });
}

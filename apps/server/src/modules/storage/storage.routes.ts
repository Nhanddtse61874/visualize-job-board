import { folderPathSchema, LOG_CATEGORY_IDS, type StorageTarget } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { StorageService } from './storage.service.js';

const targetSchema = z.enum([
  'database',
  'logs',
  'exports',
  'workspace',
  ...LOG_CATEGORY_IDS.map((id) => `log:${id}` as const),
]);
const changeFolderSchema = z.strictObject({ target: targetSchema, folder: folderPathSchema });

export function registerStorageRoutes(app: FastifyInstance, storage: StorageService): void {
  app.get('/api/storage', async () => storage.info());

  app.post('/api/storage/change-folder', async (request) => {
    const { target, folder } = changeFolderSchema.parse(request.body);
    return storage.changeFolder(target as StorageTarget, folder);
  });
}

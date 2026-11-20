import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { ApiErrorBody, HealthResponse } from '@dev-cockpit/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { AppConfig } from './config/env.js';
import { migrate, openDatabase, type Db } from './db/database.js';
import { registerSettingsRoutes } from './modules/settings/settings.routes.js';
import { SettingsRepo, settingsMigrations } from './modules/settings/settings.repo.js';
import { SettingsService } from './modules/settings/settings.service.js';
import { EventBus } from './realtime/event-bus.js';
import { SyncStatusRegistry } from './realtime/sync-status.js';
import { ensureHome, type HomePaths } from './storage/home.js';
import { APP_VERSION } from './version.js';

export interface AppOptions {
  config: AppConfig;
  /** Folder with the built web app. When missing, only the API is served. */
  webDir?: string;
  logger?: boolean;
}

export interface App {
  server: FastifyInstance;
  db: Db;
  bus: EventBus;
  sync: SyncStatusRegistry;
  settings: SettingsService;
  paths: HomePaths;
}

/** Paths owned by the server; anything else falls back to the web app. */
const SERVER_PREFIXES = ['/api', '/ws', '/hooks'];

function errorBody(code: string, message: string): ApiErrorBody {
  return { error: { code, message } };
}

export async function createApp(options: AppOptions): Promise<App> {
  const { config } = options;
  const paths = ensureHome(config.home);
  const db = openDatabase(paths.database);
  migrate(db, [...settingsMigrations]);

  const bus = new EventBus();
  const sync = new SyncStatusRegistry(bus);
  const settings = new SettingsService(new SettingsRepo(db), bus);

  const server = Fastify({ logger: options.logger ?? false });
  server.addHook('onClose', async () => {
    db.close();
  });

  server.setErrorHandler((error: unknown, _request, reply) => {
    if (error instanceof ZodError) {
      const detail = error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      return reply.status(400).send(errorBody('invalid_request', detail));
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) {
      server.log.error(error);
      return reply.status(500).send(errorBody('internal_error', 'Lỗi máy chủ'));
    }
    return reply.status(status).send(errorBody('bad_request', (error as Error).message));
  });

  await server.register(fastifyWebsocket);
  server.get('/ws', { websocket: true }, (socket) => {
    const unsubscribe = bus.subscribe((event) => socket.send(JSON.stringify(event)));
    socket.on('close', unsubscribe);
  });

  server.get('/api/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    version: APP_VERSION,
    demo: config.demo,
  }));
  server.get('/api/sync-status', async () => sync.list());
  registerSettingsRoutes(server, settings);

  const webDir =
    options.webDir && existsSync(path.join(options.webDir, 'index.html')) ? options.webDir : null;
  if (webDir) await server.register(fastifyStatic, { root: webDir, wildcard: false });

  server.setNotFoundHandler((request, reply) => {
    const pathname = request.url.split('?')[0] ?? '/';
    const isServerPath = SERVER_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
    if (webDir && request.method === 'GET' && !isServerPath) return reply.sendFile('index.html');
    return reply.status(404).send(errorBody('not_found', 'Không tìm thấy'));
  });

  return { server, db, bus, sync, settings, paths };
}

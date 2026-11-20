import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { ApiErrorBody, HealthResponse } from '@dev-cockpit/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { DEMO_NOW, fixedClock, systemClock, type Clock } from './clock.js';
import type { AppConfig } from './config/env.js';
import { DbHandle, migrate } from './db/database.js';
import { KvRepo, kvMigrations } from './db/kv.repo.js';
import { IntegrationRegistry } from './integrations/registry.js';
import { registerSettingsRoutes } from './modules/settings/settings.routes.js';
import { SettingsService } from './modules/settings/settings.service.js';
import { DEMO_STORAGE_INFO } from './modules/storage/storage.demo.js';
import { registerStorageRoutes } from './modules/storage/storage.routes.js';
import { StorageService } from './modules/storage/storage.service.js';
import { seedDemoTeams } from './modules/teams/teams.demo.js';
import { registerTeamsRoutes } from './modules/teams/teams.routes.js';
import { TeamsService, teamsMigrations } from './modules/teams/teams.service.js';
import { EventBus } from './realtime/event-bus.js';
import { SyncStatusRegistry } from './realtime/sync-status.js';
import { registerLocalOnlyGuard } from './security/local-only.js';
import { demoHome, ensureHome, type HomePaths } from './storage/home.js';
import { WindowsSystemBridge, type SystemBridge } from './system/system.js';
import { APP_VERSION } from './version.js';

export interface AppOptions {
  config: AppConfig;
  /** Folder with the built web app. When missing, only the API is served. */
  webDir?: string;
  logger?: boolean;
  /** Replaces native dialogs and terminals; tests pass a fake. */
  system?: SystemBridge;
}

export interface App {
  server: FastifyInstance;
  db: DbHandle;
  bus: EventBus;
  clock: Clock;
  sync: SyncStatusRegistry;
  integrations: IntegrationRegistry;
  settings: SettingsService;
  storage: StorageService;
  teams: TeamsService;
  paths: HomePaths;
}

/** Paths owned by the server; anything else falls back to the web app. */
const SERVER_PREFIXES = ['/api', '/ws', '/hooks'];
const HOST = '127.0.0.1';

function errorBody(code: string, message: string): ApiErrorBody {
  return { error: { code, message } };
}

/** The composition root: builds every service and registers every route. */
export async function createApp(options: AppOptions): Promise<App> {
  const { config } = options;
  const paths = config.demo ? demoHome(config.home) : ensureHome(config.home);
  const db = new DbHandle(paths.database);
  migrate(db.get(), [...kvMigrations, ...teamsMigrations]);

  const clock = config.demo ? fixedClock(DEMO_NOW) : systemClock;
  const system = options.system ?? new WindowsSystemBridge();
  const bus = new EventBus();
  const kv = new KvRepo(db);
  const sync = new SyncStatusRegistry(bus);
  const integrations = new IntegrationRegistry(bus);
  const settings = new SettingsService(kv, bus);
  const storage = new StorageService(paths, db, kv, bus, system);
  const teams = new TeamsService(db, bus, system);

  if (config.demo) {
    storage.useDemoInfo(DEMO_STORAGE_INFO);
    seedDemoTeams(teams);
  }

  const server = Fastify({ logger: options.logger ?? false });
  server.addHook('onClose', async () => {
    db.close();
  });
  registerLocalOnlyGuard(server);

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
    const code = status === 404 ? 'not_found' : 'bad_request';
    return reply.status(status).send(errorBody(code, (error as Error).message));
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
    address: `${HOST}:${config.port}`,
    now: config.demo ? clock.now().toISOString() : null,
  }));
  server.get('/api/sync-status', async () => sync.list());
  server.get('/api/integrations', async () => integrations.list());
  registerSettingsRoutes(server, settings);
  registerStorageRoutes(server, storage);
  registerTeamsRoutes(server, teams, { clock, demo: config.demo });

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

  return { server, db, bus, clock, sync, integrations, settings, storage, teams, paths };
}

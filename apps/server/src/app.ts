import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { ApiErrorBody, HealthResponse, LogCategoryId } from '@dev-cockpit/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { DEMO_NOW, fixedClock, systemClock, type Clock } from './clock.js';
import type { AppConfig } from './config/env.js';
import { DbHandle, migrate } from './db/database.js';
import { KvRepo, kvMigrations } from './db/kv.repo.js';
import { IntegrationRegistry } from './integrations/registry.js';
import { ClaudeAgentSdkClient } from './llm/claude-agent-sdk.client.js';
import { DemoLlmClient } from './llm/demo-llm.client.js';
import type { LlmClient } from './llm/llm-client.js';
import { ExportsService } from './modules/logs/exports.service.js';
import { InboxWatcher } from './modules/logs/inbox-watcher.js';
import { DiskLogStore, MemoryLogStore } from './modules/logs/log-store.js';
import { seedDemoLogs } from './modules/logs/logs.demo.js';
import { registerLogsRoutes } from './modules/logs/logs.routes.js';
import { INBOX, LogsService } from './modules/logs/logs.service.js';
import { DisabledCalendarSource, type CalendarSource } from './modules/meetings/calendar-source.js';
import { CalendarSync, createMeetingsJobs } from './modules/meetings/calendar-sync.js';
import {
  DEMO_PACE,
  DemoTranscriptSource,
  demoScribeAnswer,
  seedDemoMeetings,
} from './modules/meetings/meetings.demo.js';
import { registerMeetingsRoutes } from './modules/meetings/meetings.routes.js';
import { MeetingsService, meetingsMigrations } from './modules/meetings/meetings.service.js';
import { OutlookCalendarSource, isCalendarSwitchedOff } from './modules/meetings/outlook-calendar-source.js';
import { SCRIBE_MEETING_LOG_TASK } from './modules/meetings/scribe-log.js';
import { UnavailableTranscriptSource, type TranscriptSource } from './modules/meetings/transcript-source.js';
import { AgentRunError, AgentRunner } from './modules/own-agents/agent-runner.js';
import { seedDemoOwnRuns } from './modules/own-agents/own-runs.demo.js';
import { OwnRunsService, ownRunsMigrations } from './modules/own-agents/own-runs.service.js';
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
  /** Replaces the calls to Claude; tests pass a fake. */
  llm?: LlmClient;
  /** Replaces Outlook as the calendar; tests pass a fake. */
  calendar?: CalendarSource;
  /** Replaces the source of Teams transcripts; tests pass a fake. */
  transcripts?: TranscriptSource;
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
  logs: LogsService;
  ownRuns: OwnRunsService;
  agents: AgentRunner;
  meetings: MeetingsService;
  calendarSync: CalendarSync;
  paths: HomePaths;
  /** Starts watchers and schedules. Not started by createApp, so tests stay quiet. */
  startBackground(): void;
}

/** Paths owned by the server; anything else falls back to the web app. */
const SERVER_PREFIXES = ['/api', '/ws', '/hooks'];
const HOST = '127.0.0.1';

function errorBody(code: string, message: string): ApiErrorBody {
  return { error: { code, message } };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Work that runs without a request: the inbox watcher and the daily retention sweep. */
function createBackground(deps: {
  demo: boolean;
  bus: EventBus;
  storage: StorageService;
  logs: LogsService;
  settings: SettingsService;
  /** Background work of other modules, started and stopped together with the rest. */
  jobs: { start(): void; stop(): void }[];
}): { start(): void; stop(): void } {
  const watcher = new InboxWatcher(
    () => deps.storage.inboxDir(),
    () => deps.logs.changed(),
  );
  let timer: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;
  const sweep = (): void => {
    deps.logs.applyRetention(deps.settings.getAll().logs);
  };
  return {
    start() {
      if (deps.demo || timer) return;
      watcher.start();
      unsubscribe = deps.bus.subscribe((event) => {
        if (event.type === 'storage.changed') watcher.restart();
      });
      sweep();
      timer = setInterval(sweep, DAY_MS);
      timer.unref();
      for (const job of deps.jobs) job.start();
    },
    stop() {
      watcher.stop();
      unsubscribe?.();
      for (const job of deps.jobs) job.stop();
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

/** The composition root: builds every service and registers every route. */
export async function createApp(options: AppOptions): Promise<App> {
  const { config } = options;
  const paths = config.demo ? demoHome(config.home) : ensureHome(config.home);
  const db = new DbHandle(paths.database);
  migrate(db.get(), [...kvMigrations, ...teamsMigrations, ...ownRunsMigrations, ...meetingsMigrations]);

  const clock = config.demo ? fixedClock(DEMO_NOW) : systemClock;
  const system = options.system ?? new WindowsSystemBridge();
  const bus = new EventBus();
  const kv = new KvRepo(db);
  const sync = new SyncStatusRegistry(bus);
  const integrations = new IntegrationRegistry(bus);
  const settings = new SettingsService(kv, bus);
  const storage = new StorageService(paths, db, kv, bus, system);
  const teams = new TeamsService(db, bus, system);

  const logStore = config.demo
    ? new MemoryLogStore()
    : new DiskLogStore((folder) =>
        folder === INBOX ? storage.inboxDir() : storage.logCategoryDir(folder as LogCategoryId),
      );
  const logs = new LogsService(logStore, bus, clock);
  const exportsService = new ExportsService(config.demo ? null : () => storage.exportsDir());

  const demoLlm = new DemoLlmClient();
  const llm = options.llm ?? (config.demo ? demoLlm : new ClaudeAgentSdkClient());
  const ownRuns = new OwnRunsService(db, bus);
  const agents = new AgentRunner(settings, llm, ownRuns, clock);
  if (!config.demo) ownRuns.failInterrupted();

  // Automated tests never reach Outlook: Vitest and `CALENDAR_SOURCE=off` (the e2e servers) get no calendar.
  const calendarOff = config.demo || isCalendarSwitchedOff(process.env) || Boolean(process.env.VITEST);
  const calendar =
    options.calendar ?? (calendarOff ? new DisabledCalendarSource() : new OutlookCalendarSource());
  const transcripts =
    options.transcripts ?? (config.demo ? new DemoTranscriptSource() : new UnavailableTranscriptSource());
  const meetings = new MeetingsService({
    db,
    bus,
    clock,
    settings,
    logs,
    agents,
    ownRuns,
    transcripts,
    pace: config.demo ? DEMO_PACE : undefined,
  });
  const calendarSync = new CalendarSync({ source: calendar, meetings, settings, sync, integrations, clock });
  if (!config.demo) meetings.recoverInterrupted();

  if (config.demo) {
    seedDemoOwnRuns(ownRuns);
    storage.useDemoInfo(DEMO_STORAGE_INFO);
    seedDemoTeams(teams);
    seedDemoLogs(logs);
    seedDemoMeetings({ meetings, logs, sync, clock });
    demoLlm.register(SCRIBE_MEETING_LOG_TASK, demoScribeAnswer);
  }

  const background = createBackground({
    demo: config.demo,
    bus,
    storage,
    logs,
    settings,
    jobs: [
      createMeetingsJobs({ calendar: calendarSync, meetings, transcripts, integrations, settings, bus }),
    ],
  });

  const server = Fastify({ logger: options.logger ?? false });
  server.addHook('onClose', async () => {
    background.stop();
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
    if (error instanceof AgentRunError) {
      // An agent run failed: the message says why and is safe to show.
      return reply.status(502).send(errorBody('agent_failed', error.message));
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
  registerLogsRoutes(server, logs, exportsService);
  server.get('/api/own-runs', async () => ownRuns.list());
  registerMeetingsRoutes(server, meetings);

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

  return {
    server,
    db,
    bus,
    clock,
    sync,
    integrations,
    settings,
    storage,
    teams,
    logs,
    ownRuns,
    agents,
    meetings,
    calendarSync,
    paths,
    startBackground: background.start,
  };
}

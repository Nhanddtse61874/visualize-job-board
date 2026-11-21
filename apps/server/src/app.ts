import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { ApiErrorBody, HealthResponse, LogCategoryId } from '@dev-cockpit/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { Poller } from './background/poller.js';
import { DEMO_NOW, fixedClock, systemClock, type Clock } from './clock.js';
import { DEFAULT_ATLASSIAN_MCP_URL, type AppConfig } from './config/env.js';
import { DbHandle, migrate } from './db/database.js';
import { KvRepo, kvMigrations } from './db/kv.repo.js';
import { IntegrationRegistry } from './integrations/registry.js';
import { ClaudeAgentSdkClient } from './llm/claude-agent-sdk.client.js';
import { DemoLlmClient } from './llm/demo-llm.client.js';
import type { LlmClient } from './llm/llm-client.js';
import { registerAgentRunsRoutes } from './modules/agent-runs/agent-runs.routes.js';
import { AgentRunsService } from './modules/agent-runs/agent-runs.service.js';
import { AtlassianMcpConnector, type UrlOpener } from './modules/jira/atlassian-mcp.js';
import type { JiraSource } from './modules/jira/jira-source.js';
import { DEMO_JIRA_ISSUES } from './modules/jira/jira.demo.js';
import { registerJiraRoutes } from './modules/jira/jira.routes.js';
import { JiraService } from './modules/jira/jira.service.js';
import { AtlassianMcpJiraSource } from './modules/jira/mcp-jira-source.js';
import { ExportsService } from './modules/logs/exports.service.js';
import { InboxWatcher } from './modules/logs/inbox-watcher.js';
import { DiskLogStore, MemoryLogStore } from './modules/logs/log-store.js';
import { seedDemoLogs } from './modules/logs/logs.demo.js';
import { registerLogsRoutes } from './modules/logs/logs.routes.js';
import { INBOX, LogsService } from './modules/logs/logs.service.js';
import { AgentRunError, AgentRunner } from './modules/own-agents/agent-runner.js';
import { seedDemoOwnRuns } from './modules/own-agents/own-runs.demo.js';
import { OwnRunsService, ownRunsMigrations } from './modules/own-agents/own-runs.service.js';
import { GhPrSource, type PrSource } from './modules/pr-ci/pr-source.js';
import { DEMO_PRS } from './modules/pr-ci/prs.demo.js';
import { PrsService } from './modules/pr-ci/prs.service.js';
import { ClaudeSdkSessionMessenger, type SessionMessenger } from './modules/sessions/session-messenger.js';
import { SessionsBackground } from './modules/sessions/sessions-background.js';
import { registerSessionsRoutes } from './modules/sessions/sessions.routes.js';
import { SessionsService, sessionsMigrations } from './modules/sessions/sessions.service.js';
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
import { WindowsSystemBridge, openInBrowser, type SystemBridge } from './system/system.js';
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
  /** Replaces the GitHub CLI; tests pass a fake. */
  prSource?: PrSource;
  /** Replaces the Atlassian MCP server; tests pass a fake. */
  jiraSource?: JiraSource;
  /** Opens the browser for sign-in pages; tests pass a fake. */
  openUrl?: UrlOpener;
  /**
   * Claude Code's folder (hooks settings, session transcripts). Nothing of Claude Code is read when
   * it is omitted or null; the real entry point passes `claudeHomeFromEnv()`, tests pass a temp folder.
   */
  claudeHome?: string | null;
  /** Sends messages into Claude Code sessions (default: the Claude Agent SDK). Tests pass a fake; null switches sending off. */
  messenger?: SessionMessenger | null;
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
  prs: PrsService;
  jira: JiraService;
  sessions: SessionsService;
  agentRuns: AgentRunsService;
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

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Work that runs without a request: the inbox watcher and the daily retention sweep. */
function createBackground(deps: {
  demo: boolean;
  bus: EventBus;
  storage: StorageService;
  logs: LogsService;
  settings: SettingsService;
  /** Sources that are read on an interval. */
  pollers: Poller[];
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
      for (const poller of deps.pollers) poller.start();
      unsubscribe = deps.bus.subscribe((event) => {
        if (event.type === 'storage.changed') watcher.restart();
      });
      sweep();
      timer = setInterval(sweep, DAY_MS);
      timer.unref();
    },
    stop() {
      watcher.stop();
      for (const poller of deps.pollers) poller.stop();
      unsubscribe?.();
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
  migrate(db.get(), [...kvMigrations, ...teamsMigrations, ...ownRunsMigrations, ...sessionsMigrations]);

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

  if (config.demo) {
    seedDemoOwnRuns(ownRuns);
    storage.useDemoInfo(DEMO_STORAGE_INFO);
    seedDemoTeams(teams);
    seedDemoLogs(logs);
  }

  const prs = new PrsService(
    options.prSource ?? (config.demo ? null : new GhPrSource()),
    kv,
    bus,
    settings,
    integrations,
    clock,
  );
  if (config.demo) prs.replace(DEMO_PRS);

  const atlassian = new AtlassianMcpConnector(
    config.atlassian ?? { mcpUrl: DEFAULT_ATLASSIAN_MCP_URL },
    kv,
    `http://localhost:${config.port}/api/jira/oauth/callback`,
    options.openUrl ?? openInBrowser,
  );
  const jira = new JiraService(
    options.jiraSource ??
      (config.demo ? null : new AtlassianMcpJiraSource(atlassian.connect, config.atlassian?.site)),
    kv,
    bus,
    settings,
    integrations,
    sync,
  );
  if (config.demo) jira.replace(DEMO_JIRA_ISSUES, new Date(clock.now().getTime() - 2 * MINUTE_MS));

  // Switching Jira on is the user's cue that they are ready to sign in.
  let jiraWasOn = settings.getAll().on.jira;
  bus.subscribe((event) => {
    if (event.type !== 'settings.changed') return;
    const isOn = event.payload.on.jira;
    if (isOn && !jiraWasOn) void jira.refresh({ interactive: true });
    jiraWasOn = isOn;
  });

  const claudeHome = config.demo ? null : (options.claudeHome ?? null);
  const sessions = new SessionsService({
    db,
    bus,
    clock,
    settings,
    sync,
    integrations,
    system,
    messenger:
      options.messenger === undefined
        ? config.demo
          ? null
          : new ClaudeSdkSessionMessenger()
        : options.messenger,
    claudeHome,
    demo: config.demo,
  });
  const agentRuns = new AgentRunsService({
    bus,
    clock,
    demo: config.demo,
    sessions,
    teams,
    jira,
    prs,
    ownRuns,
    storage,
    settings,
  });
  const sessionsBackground = new SessionsBackground(sessions, settings, bus, claudeHome, () => {
    agentRuns.refresh();
  });

  const pollers = [
    new Poller(() => prs.refresh(), 5 * MINUTE_MS),
    // Only the very first refresh after installation may open the Atlassian sign-in page by itself.
    new Poller(() => jira.refresh({ interactive: jira.takeFirstSignInOffer() }), 2 * MINUTE_MS),
  ];
  const background = createBackground({ demo: config.demo, bus, storage, logs, settings, pollers });

  const server = Fastify({ logger: options.logger ?? false });
  server.addHook('onClose', async () => {
    background.stop();
    sessionsBackground.stop();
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
  server.get('/api/prs', async () => prs.list());
  server.post('/api/prs/refresh', async () => prs.refresh());
  registerJiraRoutes(server, jira, atlassian);
  registerSessionsRoutes(server, sessions);
  registerAgentRunsRoutes(server, agentRuns);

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
    prs,
    jira,
    sessions,
    agentRuns,
    paths,
    startBackground: () => {
      background.start();
      if (!config.demo) sessionsBackground.start();
    },
  };
}

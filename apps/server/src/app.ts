import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import {
  isToggleLive,
  type ApiErrorBody,
  type HealthResponse,
  type LogCategoryId,
  type ModuleId,
} from '@dev-cockpit/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { onModuleSwitchedOn, whenModuleOn } from './background/module-gate.js';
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
import { CRITERIA_FILE_NAME, loadCriteria } from './modules/grade/grade.criteria.js';
import { seedDemoGrade } from './modules/grade/grade.demo.js';
import { GradeRepo, gradeMigrations } from './modules/grade/grade.repo.js';
import { registerGradeRoutes, type CriteriaFileAccess } from './modules/grade/grade.routes.js';
import { GradeService } from './modules/grade/grade.service.js';
import { AtlassianMcpConnector, type UrlOpener } from './modules/jira/atlassian-mcp.js';
import type { JiraSource } from './modules/jira/jira-source.js';
import { DEMO_DESCRIPTIONS, DEMO_JIRA_ISSUES, DEMO_TEAM_ISSUES } from './modules/jira/jira.demo.js';
import { DEMO_BOARD_RUNS, DEMO_BOARD_WORK } from './modules/jira-board/jira-board.demo.js';
import { registerJiraBoardRoutes } from './modules/jira-board/jira-board.routes.js';
import { boardRunsByTicket, JiraBoardService } from './modules/jira-board/jira-board.service.js';
import { registerJiraRoutes } from './modules/jira/jira.routes.js';
import { JiraService } from './modules/jira/jira.service.js';
import { AtlassianMcpJiraSource } from './modules/jira/mcp-jira-source.js';
import { ExportsService } from './modules/logs/exports.service.js';
import { InboxWatcher } from './modules/logs/inbox-watcher.js';
import { DiskLogStore, MemoryLogStore } from './modules/logs/log-store.js';
import { seedDemoLogs } from './modules/logs/logs.demo.js';
import { registerLogsRoutes } from './modules/logs/logs.routes.js';
import { INBOX, LogsService } from './modules/logs/logs.service.js';
import { WindowsDesktopNotifier, type DesktopNotifier } from './modules/notifications/desktop-notifier.js';
import { NotificationRules } from './modules/notifications/notification-rules.js';
import { seedDemoNotifications } from './modules/notifications/notifications.demo.js';
import {
  NotificationsService,
  notificationsMigrations,
} from './modules/notifications/notifications.service.js';
import {
  AssistantService,
  assistantMigrations,
  type SessionLauncher,
} from './modules/overview/assistant.service.js';
import { DailyBriefService } from './modules/overview/daily-brief.service.js';
import { EMPTY_SOURCES, type OverviewSources } from './modules/overview/overview-sources.js';
import { DEMO_OVERVIEW_SOURCES, seedDemoAssistant } from './modules/overview/overview.demo.js';
import { localStamp, meetingForPrompt } from './modules/overview/prompt-time.js';
import { registerOverviewRoutes } from './modules/overview/overview.routes.js';
import { OverviewService } from './modules/overview/overview.service.js';
import { WindowsSessionLauncher } from './modules/overview/session-launcher.js';
import { registerMcpServer } from './modules/mcp-server/mcp-server.js';
import { DisabledCalendarSource, type CalendarSource } from './modules/meetings/calendar-source.js';
import { CalendarSync, createMeetingsJobs } from './modules/meetings/calendar-sync.js';
import {
  DEMO_PACE,
  DemoTranscriptSource,
  demoScribeAnswer,
  seedDemoMeetings,
} from './modules/meetings/meetings.demo.js';
import { meetingsOverviewPart } from './modules/meetings/meetings-adapters.js';
import { registerMeetingsRoutes } from './modules/meetings/meetings.routes.js';
import { MeetingsService, meetingsMigrations } from './modules/meetings/meetings.service.js';
import { OutlookCalendarSource } from './modules/meetings/outlook-calendar-source.js';
import { SCRIBE_MEETING_LOG_TASK } from './modules/meetings/scribe-log.js';
import { UnavailableTranscriptSource, type TranscriptSource } from './modules/meetings/transcript-source.js';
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
import { agentRunsOverviewPart } from './modules/agent-runs/agent-runs-adapters.js';
import { PhaseReviewsRepo, phaseReviewsMigrations } from './modules/agent-runs/phase-reviews.js';
import { tasksMcpSources, tasksOverviewPart } from './modules/tasks-plan/tasks-adapters.js';
import { seedDemoTasksPlan } from './modules/tasks-plan/tasks-plan.demo.js';
import { registerTasksPlanRoutes } from './modules/tasks-plan/tasks-plan.routes.js';
import { TasksPlanService } from './modules/tasks-plan/tasks-plan.service.js';
import { TasksPlanStore, tasksPlanMigrations } from './modules/tasks-plan/tasks-plan.store.js';
import { seedDemoTeams } from './modules/teams/teams.demo.js';
import { DemoFolderBrowser } from './modules/folders/folders.demo.js';
import { registerFoldersRoutes } from './modules/folders/folders.routes.js';
import { DiskFolderBrowser } from './modules/folders/folders.service.js';
import { registerTeamsRoutes } from './modules/teams/teams.routes.js';
import { TeamsService, teamsMigrations } from './modules/teams/teams.service.js';
import { EventBus } from './realtime/event-bus.js';
import { SyncStatusRegistry } from './realtime/sync-status.js';
import { loggerOptions } from './config/logging.js';
import { AgentSessionsRepo, agentSessionsMigrations } from './modules/own-agents/agent-sessions.js';
import { WindowsAgentSessionOpener, type AgentSessionOpener } from './modules/assign/agent-session-opener.js';
import { seedDemoAssign } from './modules/assign/assign.demo.js';
import { registerAssignRoutes } from './modules/assign/assign.routes.js';
import { AssignService, assignMigrations } from './modules/assign/assign.service.js';
import { registerLocalOnlyGuard } from './security/local-only.js';
import { toDisplayPath } from './storage/display.js';
import { demoHome, ensureHome, type HomePaths } from './storage/home.js';
import { WindowsSystemBridge, openInBrowser, type SystemBridge } from './system/system.js';
import { APP_VERSION } from './version.js';

export interface AppOptions {
  config: AppConfig;
  /** Folder with the built web app. When missing, only the API is served. */
  webDir?: string;
  logger?: boolean;
  /** Replaces terminals and opening files; tests pass a fake. */
  system?: SystemBridge;
  /** Replaces the calls to Claude; tests pass a fake. */
  llm?: LlmClient;
  /** Replaces the GitHub CLI; tests pass a fake. */
  prSource?: PrSource;
  /** Replaces the Atlassian MCP server; tests pass a fake. */
  jiraSource?: JiraSource;
  /** Opens the browser for sign-in pages; tests pass a fake. */
  openUrl?: UrlOpener;
  /** Replaces OS notifications and sound; tests pass a fake. */
  desktop?: DesktopNotifier;
  /** Replaces opening terminals for dispatched sessions; tests pass a fake. */
  launcher?: SessionLauncher;
  /** Replaces opening a Claude Code session for an agent of a team ("Giao cho agent"); tests pass a fake. */
  agentSessions?: AgentSessionOpener;
  /**
   * Claude Code's folder (hooks settings, session transcripts). Nothing of Claude Code is read when
   * it is omitted or null; the real entry point passes `claudeHomeFromEnv()`, tests pass a temp folder.
   */
  claudeHome?: string | null;
  /** Sends messages into Claude Code sessions (default: the Claude Agent SDK). Tests pass a fake; null switches sending off. */
  messenger?: SessionMessenger | null;
  /** Replaces Outlook as the calendar; tests pass a fake. */
  calendar?: CalendarSource;
  /** Replaces the source of Teams transcripts; tests pass a fake. */
  transcripts?: TranscriptSource;
}

export interface App {
  server: FastifyInstance;
  db: DbHandle;
  bus: EventBus;
  kv: KvRepo;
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
  notifications: NotificationsService;
  notificationRules: NotificationRules;
  assistant: AssistantService;
  assign: AssignService;
  dailyBrief: DailyBriefService;
  overview: OverviewService;
  tasks: TasksPlanService;
  sessions: SessionsService;
  agentRuns: AgentRunsService;
  meetings: MeetingsService;
  calendarSync: CalendarSync;
  grade: GradeService;
  paths: HomePaths;
  /** Starts watchers and schedules. Not started by createApp, so tests stay quiet. */
  startBackground(): void;
}

/** Paths owned by the server; anything else falls back to the web app. */
const SERVER_PREFIXES = ['/api', '/ws', '/hooks', '/mcp'];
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
      for (const poller of deps.pollers) poller.start();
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
      for (const poller of deps.pollers) poller.stop();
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
  /**
   * Whether the real external sources (Claude, gh, Atlassian, the desktop) are the defaults. Never
   * under the test runner: a test that forgets a fake gets nothing instead of the real thing.
   */
  const external = !config.demo && !config.offline && process.env.VITEST !== 'true';
  const paths = config.demo ? demoHome(config.home) : ensureHome(config.home);
  const db = new DbHandle(paths.database);
  migrate(db.get(), [
    ...kvMigrations,
    ...teamsMigrations,
    ...ownRunsMigrations,
    ...notificationsMigrations,
    ...assistantMigrations,
    ...tasksPlanMigrations,
    ...sessionsMigrations,
    ...meetingsMigrations,
    ...gradeMigrations,
    ...agentSessionsMigrations,
    ...assignMigrations,
    ...phaseReviewsMigrations,
  ]);

  const clock = config.demo ? fixedClock(DEMO_NOW) : systemClock;
  const system =
    options.system ?? (external ? new WindowsSystemBridge() : { openTerminal: async () => undefined });
  const bus = new EventBus();
  const kv = new KvRepo(db);
  const sync = new SyncStatusRegistry(bus);
  const integrations = new IntegrationRegistry(bus);
  const settings = new SettingsService(kv, bus);
  const storage = new StorageService(paths, db, kv, bus);
  const teams = new TeamsService(db, bus, system, clock);
  const folders = config.demo
    ? new DemoFolderBrowser()
    : new DiskFolderBrowser({ defaultDir: os.homedir(), clock });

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
  // Demo mode answers from canned data; otherwise Claude is reachable when it is the real default
  // or a test passed its own client, and never while offline.
  const claudeAvailable = config.demo || (!config.offline && (external || options.llm !== undefined));
  const agents = new AgentRunner(settings, llm, ownRuns, clock, claudeAvailable, new AgentSessionsRepo(db));
  if (!config.demo) ownRuns.failInterrupted();
  const tasksStore = new TasksPlanStore(db);
  const tasks = new TasksPlanService({ store: tasksStore, bus, clock, settings, logs, agents, ownRuns });

  const calendar =
    options.calendar ?? (external ? new OutlookCalendarSource() : new DisabledCalendarSource());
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
    seedDemoTasksPlan(tasksStore, demoLlm);
    seedDemoMeetings({ meetings, logs, sync, clock });
    demoLlm.register(SCRIBE_MEETING_LOG_TASK, demoScribeAnswer);
  }

  const prs = new PrsService(
    options.prSource ?? (external ? new GhPrSource() : null),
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
    options.openUrl ?? (external ? openInBrowser : async () => undefined),
  );
  const jira = new JiraService(
    options.jiraSource ??
      (external ? new AtlassianMcpJiraSource(atlassian.connect, config.atlassian?.site) : null),
    kv,
    bus,
    settings,
    integrations,
    sync,
    clock,
    config.jira?.projects ?? [],
  );
  if (config.demo) {
    jira.replace(DEMO_JIRA_ISSUES, new Date(clock.now().getTime() - 2 * MINUTE_MS));
    jira.seedDescriptions(DEMO_DESCRIPTIONS);
  }

  const notifications = new NotificationsService(
    db,
    bus,
    settings,
    config.demo ? null : (options.desktop ?? (external ? new WindowsDesktopNotifier() : null)),
    clock,
  );
  const notificationRules = new NotificationRules(notifications, kv, clock);
  if (config.demo) seedDemoNotifications(notifications);
  else notificationRules.listen(bus);

  // Switching Jira on (the source or its module) is the user's cue that they are ready to sign in.
  let jiraWasOn = isToggleLive(settings.getAll(), 'jira');
  bus.subscribe((event) => {
    if (event.type !== 'settings.changed') return;
    const isOn = isToggleLive(event.payload, 'jira');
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
        ? external
          ? new ClaudeSdkSessionMessenger()
          : null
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
    phaseReviews: new PhaseReviewsRepo(db, kv),
  });
  const sessionsBackground = new SessionsBackground(sessions, settings, bus, claudeHome, () => {
    if (settings.getAll().modules.agents) agentRuns.refresh();
  });

  // Demo mode shows the Overview exactly as drawn in the design; otherwise each module provides its part.
  const overviewSources: OverviewSources = config.demo
    ? DEMO_OVERVIEW_SOURCES
    : {
        ...EMPTY_SOURCES,
        ...tasksOverviewPart(tasks, clock),
        ...agentRunsOverviewPart(agentRuns, clock),
        ...meetingsOverviewPart(meetings),
      };

  // The Jira screen: the design's sample data in demo mode, otherwise Jira joined with agent runs.
  const jiraSyncedAt = (): string | null =>
    sync.list().find((source) => source.id === 'jira')?.lastSyncAt ?? null;
  const ticketWorkOf = agentRunsOverviewPart(agentRuns, clock).ticketWork;
  const jiraBoard = new JiraBoardService(
    config.demo
      ? {
          mine: () => jira.listRecent(),
          project: async () => [...jira.listRecent(), ...DEMO_TEAM_ISSUES],
          projects: () => ['PROJ'],
          work: () => DEMO_BOARD_WORK,
          runs: () => DEMO_BOARD_RUNS,
          syncedAt: jiraSyncedAt,
        }
      : {
          mine: () => jira.listRecent(),
          project: () => jira.projectIssues(),
          projects: () => jira.projects,
          work: ticketWorkOf,
          runs: () => boardRunsByTicket(agentRuns.overview().runs),
          syncedAt: jiraSyncedAt,
        },
    clock,
  );

  const assistant = new AssistantService(
    db,
    agents,
    config.demo ? null : (options.launcher ?? (external ? new WindowsSessionLauncher() : null)),
    {
      snapshot: () => ({
        now: localStamp(clock.now()),
        tickets: jira.list(),
        pullRequests: prs.list(),
        meetingsToday: overviewSources.meetingsToday().map(meetingForPrompt),
        todos: overviewSources.todos(),
        repos: storage.repos().map((dir) => path.basename(dir)),
      }),
      logsDir: () => (config.demo ? undefined : storage.logsDir()),
      repoDir: (name) => storage.repos().find((dir) => path.basename(dir) === name) ?? null,
      changed: () => bus.publish('overview.changed', { at: clock.now().toISOString() }),
    },
    clock,
  );
  const dailyBrief = new DailyBriefService(
    kv,
    agents,
    ownRuns,
    {
      snapshot: () => ({
        meetings: overviewSources.meetingsToday().map(meetingForPrompt),
        tickets: jira.list().filter((issue) => issue.mine && issue.statusCategory !== 'done'),
        todos: overviewSources.todos().filter((todo) => !todo.done),
      }),
      changed: () => bus.publish('overview.changed', { at: clock.now().toISOString() }),
    },
    clock,
  );
  const overview = new OverviewService(
    overviewSources,
    jira,
    prs,
    notifications,
    logs,
    assistant,
    dailyBrief,
    kv,
    clock,
    () => bus.publish('overview.changed', { at: clock.now().toISOString() }),
  );

  if (config.demo) seedDemoAssistant(assistant, demoLlm);
  else assistant.failInterrupted();

  const assign = new AssignService({
    db,
    clock,
    settings,
    agents,
    jiraIssues: () => jira.list(),
    prs: () => prs.list(),
    repoDirs: () => storage.repos(),
    logsDir: () => (config.demo ? undefined : storage.logsDir()),
    meetingsToday: () => meetings.today(),
    opener: config.demo
      ? null
      : (options.agentSessions ?? (external ? new WindowsAgentSessionOpener() : null)),
    demo: config.demo,
    report: (text) => assistant.say('assistant', text),
  });
  if (config.demo) seedDemoAssign(demoLlm);

  const gradeRepo = new GradeRepo(db);
  const grade = new GradeService(gradeRepo, agents, ownRuns, logs, bus, clock, {
    criteria: () => loadCriteria(paths.home, config.demo),
    logsDir: () => (config.demo ? undefined : storage.logsDir()),
    // The design shows the running state for a moment before the proposals appear.
    evaluateDelayMs: config.demo ? 1600 : 0,
  });
  if (config.demo) seedDemoGrade(grade, gradeRepo, logs, demoLlm);
  else {
    grade.ensureDefaults();
    grade.failInterrupted();
  }
  const criteriaPath = path.join(paths.home, CRITERIA_FILE_NAME);
  const criteriaFile: CriteriaFileAccess = {
    info: () => {
      const loaded = loadCriteria(paths.home, config.demo);
      return {
        // Demo mode shows the path of the design, not the temporary demo folder.
        path: config.demo ? `~/dev-cockpit/${CRITERIA_FILE_NAME}` : toDisplayPath(criteriaPath),
        levels: loaded.criteria.levels,
        isSample: loaded.isSample,
      };
    },
    open: async () => {
      if (!config.demo) await system.openPath?.(criteriaPath);
    },
  };

  // Whatever a module announces may be shown on the Overview, so the screen is told to reload.
  const NOT_ON_OVERVIEW = new Set([
    'overview.changed',
    // Followed by agent-runs.changed whenever it matters to the Overview.
    'sessions.changed',
    'agent-runs.notice',
    // Reminders; meetings.changed covers what the Overview shows.
    'meetings.starting',
    'meetings.transcript-needed',
    // Not shown on the Overview.
    'grade.changed',
    'settings.changed',
    'storage.changed',
    'teams.changed',
  ]);
  bus.subscribe((event) => {
    if (!NOT_ON_OVERVIEW.has(event.type)) bus.publish('overview.changed', { at: event.at });
  });

  // Background reads that belong to a module stop while it is off and run again as soon as it is back on.
  const modulePollers: Partial<Record<ModuleId, Poller[]>> = {
    git: [
      new Poller(
        whenModuleOn(settings, 'git', () => prs.refresh()),
        5 * MINUTE_MS,
      ),
    ],
    jira: [
      // Only the very first refresh after installation may open the Atlassian sign-in page by itself.
      new Poller(
        whenModuleOn(settings, 'jira', () => jira.refresh({ interactive: jira.takeFirstSignInOffer() })),
        2 * MINUTE_MS,
      ),
      new Poller(
        whenModuleOn(settings, 'jira', async () => notificationRules.checkDueTickets(jira.list())),
        MINUTE_MS,
      ),
    ],
  };
  let stopModuleWatch: (() => void) | null = null;
  const moduleRestarts = {
    start() {
      stopModuleWatch = onModuleSwitchedOn(bus, settings.getAll(), (id) => {
        for (const poller of modulePollers[id] ?? []) void poller.tick();
      });
    },
    stop() {
      stopModuleWatch?.();
      stopModuleWatch = null;
    },
  };
  const pollers = [
    ...Object.values(modulePollers).flat(),
    new Poller(() => assistant.launchDue(), MINUTE_MS),
    new Poller(() => assign.runDue(), MINUTE_MS),
    new Poller(() => dailyBrief.ensureToday(), 10 * MINUTE_MS),
  ];
  const background = createBackground({
    demo: config.demo,
    bus,
    storage,
    logs,
    settings,
    pollers,
    jobs: [
      createMeetingsJobs({ calendar: calendarSync, meetings, transcripts, integrations, settings, bus }),
      moduleRestarts,
    ],
  });

  const server = Fastify({ logger: loggerOptions(options.logger ?? false) });
  server.addHook('onClose', async () => {
    background.stop();
    sessionsBackground.stop();
    db.close();
  });
  registerLocalOnlyGuard(server, { devOrigin: config.devOrigin });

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
  registerFoldersRoutes(server, folders);
  registerLogsRoutes(server, logs, exportsService);
  server.get('/api/own-runs', async () => ownRuns.list());
  server.get('/api/prs', async () => prs.list());
  server.post('/api/prs/refresh', async () => prs.refresh());
  registerJiraRoutes(server, jira, atlassian);
  registerJiraBoardRoutes(server, jiraBoard);
  registerAssignRoutes(server, assign);
  registerOverviewRoutes(server, overview, assistant);
  registerMcpServer(server, { sources: tasksMcpSources(tasks), jira, logs, settings });
  registerGradeRoutes(server, grade, criteriaFile);
  server.get('/api/notifications', async () => notifications.state());
  server.post('/api/notifications/read-all', async () => notifications.markAllRead());
  registerTasksPlanRoutes(server, tasks);
  registerSessionsRoutes(server, sessions);
  registerAgentRunsRoutes(server, agentRuns);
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
    kv,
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
    notifications,
    notificationRules,
    assistant,
    assign,
    dailyBrief,
    overview,
    tasks,
    sessions,
    agentRuns,
    meetings,
    calendarSync,
    grade,
    paths,
    startBackground: () => {
      background.start();
      if (!config.demo) sessionsBackground.start();
    },
  };
}

import {
  OWN_PLUGIN,
  sessionNameOf,
  summarizeRuns,
  toIsoDate,
  type AgentPhase,
  type AgentRun,
  type AgentRunsOverview,
  type PhaseNotice,
  type SessionChatMessage,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { JiraService } from '../jira/jira.service.js';
import type { OwnRunsService } from '../own-agents/own-runs.service.js';
import type { PrsService } from '../pr-ci/prs.service.js';
import type { SessionsService } from '../sessions/sessions.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import type { StorageService } from '../storage/storage.service.js';
import type { TeamsService } from '../teams/teams.service.js';
import {
  DEMO_AIDD_RUNS,
  DEMO_SESSION_RUNS,
  DEMO_TODAY,
  demoChat,
  demoReply,
  demoReviewSubject,
  withDemoApprovals,
} from './agent-runs.demo.js';
import type { PhaseReviewsRepo } from './phase-reviews.js';
import { readPlanningFiles } from './planning.js';
import {
  activePhasesOf,
  buildAiddRuns,
  buildSessionRuns,
  buildRoster,
  orderRuns,
  ownRunToAgentRun,
  ticketStatusesOf,
} from './run-builder.js';

export class AgentRunError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 = 404,
  ) {
    super(message);
  }
}

export interface AgentRunsDeps {
  bus: EventBus;
  clock: Clock;
  demo: boolean;
  sessions: SessionsService;
  teams: TeamsService;
  jira: JiraService;
  prs: PrsService;
  ownRuns: OwnRunsService;
  storage: StorageService;
  settings: SettingsService;
  phaseReviews: PhaseReviewsRepo;
}

/** Events after which the screen may look different. */
const SOURCES = new Set([
  'sessions.changed',
  'own-runs.changed',
  'jira.changed',
  'prs.changed',
  'teams.changed',
  'settings.changed',
  'storage.changed',
  'tasks.changed',
  'grade.changed',
]);

/**
 * What "Agent & phase" shows: the runs of the teams' AIDD plugins (built from the recognised
 * sessions) and the runs of the dashboard's own agents. The dashboard only displays them.
 */
export class AgentRunsService {
  private last: AgentRunsOverview | null = null;
  private lastJson = '';
  /** Messages sent in demo mode, per `<run id>:<phase index>`. */
  private readonly demoExtras = new Map<string, SessionChatMessage[]>();
  /** Phases that stopped before this moment finished before reviews existed: they count as accepted. */
  private readonly reviewsSince: string;

  constructor(private readonly deps: AgentRunsDeps) {
    this.reviewsSince = deps.phaseReviews.since(deps.clock.now());
    deps.bus.subscribe((event) => {
      if (SOURCES.has(event.type)) this.refresh();
    });
  }

  private build(): AgentRunsOverview {
    const { deps } = this;
    const settings = deps.settings.getAll();
    const now = deps.clock.now();
    const today = toIsoDate(now);
    const teams = deps.teams.list();

    const approvals = deps.phaseReviews.approvals();
    let aidd: AgentRun[] = [];
    if (deps.demo) {
      aidd = [...DEMO_AIDD_RUNS, ...DEMO_SESSION_RUNS].map((run) => withDemoApprovals(run, approvals));
    } else if (settings.on.aidd) {
      const repos = deps.storage.repos();
      const input = {
        sessions: deps.sessions.list(),
        teams,
        issues: deps.jira.list(),
        prs: deps.prs.list(),
        planningFiles: (workKey: string) => readPlanningFiles(repos, workKey),
        today,
        reviews: { approvals, since: this.reviewsSince },
      };
      // The teams' phases, then the plain Claude Code sessions given a ticket ("Giao cho agent").
      aidd = [...buildAiddRuns(input), ...buildSessionRuns(input)];
    }
    const runs = orderRuns(aidd, deps.ownRuns.list().map(ownRunToAgentRun));

    const totals = { tokens: 0, costUsd: 0 };
    for (const run of runs) {
      for (const phase of run.phases) {
        if (!phase.startedAt || toIsoDate(new Date(phase.startedAt)) !== today) continue;
        totals.tokens += phase.tokens ?? 0;
        totals.costUsd += phase.costUsd ?? 0;
      }
    }

    return {
      runs,
      roster: buildRoster(teams, settings),
      today: deps.demo
        ? DEMO_TODAY
        : { tokens: totals.tokens, costUsd: Math.round(totals.costUsd * 100) / 100 },
      summary: summarizeRuns(runs),
      active: activePhasesOf(runs),
      tickets: ticketStatusesOf(runs),
    };
  }

  /** Builds the overview again; tells the clients (and the notification rules) when it changed. */
  refresh(): AgentRunsOverview {
    const next = this.build();
    const json = JSON.stringify(next);
    if (json === this.lastJson && this.last) return this.last;
    const previous = this.last;
    this.last = next;
    this.lastJson = json;
    if (previous) {
      this.deps.bus.publish('agent-runs.changed', next);
      if (!this.deps.demo)
        for (const notice of noticesBetween(previous, next))
          this.deps.bus.publish('agent-runs.notice', notice);
    }
    return next;
  }

  overview(): AgentRunsOverview {
    return this.refresh();
  }

  private phaseOf(runId: string, phaseIndex: number): { run: AgentRun; phase: AgentPhase; runs: AgentRun[] } {
    const runs = this.overview().runs;
    const run = runs.find((candidate) => candidate.id === runId);
    const phase = run?.phases[phaseIndex];
    if (!run || !phase) throw new AgentRunError('Không tìm thấy phase');
    return { run, phase, runs };
  }

  /** The conversation of the session of a phase. */
  chat(runId: string, phaseIndex: number): SessionChatMessage[] {
    const { phase, runs } = this.phaseOf(runId, phaseIndex);
    if (this.deps.demo) {
      return [...demoChat(runs, runId, phaseIndex), ...(this.demoExtras.get(`${runId}:${phaseIndex}`) ?? [])];
    }
    if (!phase.sessionId || !this.deps.sessions.get(phase.sessionId)) return [];
    return this.deps.sessions.chat(phase.sessionId);
  }

  /** The text box of the screen: a message for the agent of the phase, sent into its session. */
  send(runId: string, phaseIndex: number, text: string): SessionChatMessage[] {
    const { run, phase } = this.phaseOf(runId, phaseIndex);
    if (this.deps.demo) {
      const key = `${runId}:${phaseIndex}`;
      this.demoExtras.set(key, [
        ...(this.demoExtras.get(key) ?? []),
        ...demoReply(run, phaseIndex, text.trim()),
      ]);
      return this.chat(runId, phaseIndex);
    }
    if (!phase.sessionId) throw new AgentRunError('Phase này chưa có session', 400);
    return this.deps.sessions.send(phase.sessionId, text);
  }

  /** "Duyệt kết quả": the user accepts what the last phase of a run produced. Nothing is sent to AIDD. */
  approve(runId: string, phaseIndex: number): AgentRunsOverview {
    const { run, phase } = this.phaseOf(runId, phaseIndex);
    if (phase.st !== 'waiting') throw new AgentRunError('Phase này không chờ bạn duyệt', 400);
    if (run.plugin === OWN_PLUGIN)
      throw new AgentRunError('Đề xuất của agent này được duyệt ở màn Việc cá nhân hoặc Grade', 400);
    if (phaseIndex !== run.phases.length - 1 || run.handoffs[phaseIndex]?.st === 'waiting')
      throw new AgentRunError('AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận', 400);
    const subject = this.deps.demo ? demoReviewSubject(runId, phaseIndex) : phase.sessionId;
    if (!subject) throw new AgentRunError('Phase này chưa có session', 400);
    this.deps.phaseReviews.approve(subject, this.deps.clock.now().toISOString());
    return this.refresh();
  }

  /** "Mở session": a terminal with the session of the phase. Demo mode opens nothing. */
  async openSession(runId: string, phaseIndex: number): Promise<void> {
    const { phase } = this.phaseOf(runId, phaseIndex);
    if (this.deps.demo) return;
    if (!phase.sessionId) throw new AgentRunError('Phase này chưa có session', 400);
    await this.deps.sessions.open(phase.sessionId);
  }
}

/** Phase finished, AIDD waits for the user, phase failed: what changed between two overviews. */
export function noticesBetween(previous: AgentRunsOverview, next: AgentRunsOverview): PhaseNotice[] {
  const notices: PhaseNotice[] = [];
  const before = new Map(previous.runs.map((run) => [run.id, run]));
  for (const run of next.runs) {
    const old = before.get(run.id);
    if (!old) continue;
    const notice = (kind: PhaseNotice['kind'], index: number, next: string | null): PhaseNotice | null => {
      const phase = run.phases[index];
      if (!phase) return null;
      return {
        kind,
        runId: run.id,
        key: run.key,
        title: run.title,
        agent: phase.role.name,
        session: sessionNameOf(run, phase.role),
        files: phase.out,
        next,
        error: kind === 'failed' ? (phase.error ?? phase.out[0] ?? null) : null,
      };
    };
    run.phases.forEach((phase, index) => {
      if (old.phases[index]?.st !== 'running') return;
      const kind =
        phase.st === 'done'
          ? 'done'
          : phase.st === 'waiting'
            ? // A phase that hands over only waits for AIDD's confirmation, announced by its own notice.
              run.handoffs[index]?.st === 'waiting'
              ? 'done'
              : 'review'
            : phase.st === 'failed'
              ? 'failed'
              : null;
      if (!kind) return;
      const created = notice(kind, index, run.phases[index + 1]?.role.name ?? null);
      if (created) notices.push(created);
    });
    run.handoffs.forEach((handoff, index) => {
      if (handoff.st !== 'waiting' || old.handoffs[index]?.st === 'waiting') return;
      let source = index;
      while (source > 0 && run.phases[source]?.st === 'skipped') source--;
      const created = notice('waiting', source, run.phases[index + 1]?.role.name ?? null);
      if (created) notices.push(created);
    });
  }
  return notices;
}

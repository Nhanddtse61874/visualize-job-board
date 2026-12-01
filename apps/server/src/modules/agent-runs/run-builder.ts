import {
  OWN_PLUGIN,
  currentPhaseLabel,
  runStateOf,
  sessionNameOf,
  toIsoDate,
  type ActivePhase,
  type AgentHandoff,
  type AgentPhase,
  type AgentRole,
  type AgentRun,
  type JiraIssue,
  type OwnAgentId,
  type OwnRun,
  type OwnRunKind,
  type PullRequest,
  type RunState,
  type SessionInfo,
  type Settings,
  type Team,
  type TeamAgent,
  type TicketAgentStatus,
} from '@dev-cockpit/shared';
import {
  assignHandoffFiles,
  detectRounds,
  identifySession,
  isManualSubtask,
  isSameAgent,
  jiraKeyIn,
  phaseStateOf,
  phasesFor,
  roleKindOf,
  teamIndexOf,
  waitsForUser,
  type PlanningFile,
  type RunShape,
  type SessionIdentity,
} from './aidd-conventions.js';
import { toModelDisplayName } from '../teams/plugin-scan.js';
import { sessionAccepted, settledAtOf, stopOf, type Reviews } from './run-review.js';
import { aiddRole, ownRole, sessionRole } from './roles.js';

/** Team and plugin names the design gives to the dashboard's own agents. */
export const OWN_TEAM = 'Cá nhân';
const NO_PR = 'Chưa có PR';
const EMPTY = '—';
const MAX_NOTE = 60;

// ---- The dashboard's own agents ------------------------------------------------------------------

const OWN_TYPES: Record<OwnRunKind, string> = { grade: 'Grade', log: 'Log', plan: 'Plan', assist: 'Assist' };

/** A run of Supervisor, Scribe, Planner or Assistant as a one-phase run of the screen. */
export function ownRunToAgentRun(run: OwnRun): AgentRun {
  return {
    id: run.id,
    lead: false,
    manual: 0,
    team: OWN_TEAM,
    plugin: OWN_PLUGIN,
    parent: null,
    key: run.key,
    job: run.job,
    title: run.title,
    type: OWN_TYPES[run.kind],
    date: toIsoDate(new Date(run.startedAt)),
    end: run.end ?? EMPTY,
    doneAt: null,
    loops: [],
    phases: [
      {
        role: ownRole(run.agent, run.model),
        st: run.status,
        startedAt: run.startedAt,
        durationMs: run.durationMs,
        tokens: run.tokens,
        costUsd: run.costUsd,
        contextPercent: run.contextPercent,
        rounds: 1,
        out: run.outputs,
        error: run.error,
        sessionId: run.sessionId,
        settledAt: null,
      },
    ],
    handoffs: [],
  };
}

// ---- AIDD runs from sessions ---------------------------------------------------------------------

export interface AiddRunsInput {
  sessions: readonly SessionInfo[];
  teams: readonly Team[];
  issues: readonly JiraIssue[];
  prs: readonly PullRequest[];
  /** Handoff files of a ticket (see planning.ts). */
  planningFiles: (workKey: string) => PlanningFile[];
  /** Local date (ISO) for runs that have not started. */
  today: string;
  /** The user's reviews of finished phases. */
  reviews: Reviews;
}

interface PlacedSession {
  session: SessionInfo;
  identity: SessionIdentity;
  team: number;
}

/** The END node of a run that produces a pull request. */
export function prEndLabel(pr: PullRequest | undefined): string {
  if (!pr) return NO_PR;
  const name = `PR #${pr.number}`;
  if (pr.review === 'merged') return `${name} đã merge`;
  if (pr.ci === 'run') return `${name} · CI đang chạy`;
  if (pr.ci === 'fail') return `${name} · CI lỗi`;
  if (pr.review === 'draft') return `${name} · nháp`;
  if (pr.ci === 'pass') return `${name} · CI pass`;
  return name;
}

/** "4 sub-task Jira: PROJ-142, 147, 149, 152": later keys of the same project show only their number. */
function subtaskSummary(agentKeys: readonly string[], manualKeys: readonly string[]): string {
  const all = [
    ...agentKeys.map((key) => ({ key, manual: false })),
    ...manualKeys.map((key) => ({ key, manual: true })),
  ];
  const project = all[0]?.key.split('-')[0];
  const names = all.map(({ key, manual }, index) => {
    const [prefix, number] = key.split('-');
    const short = index > 0 && prefix === project && number ? number : key;
    return manual ? `${short} (bạn làm)` : short;
  });
  return `${all.length} sub-task Jira: ${names.join(', ')}`;
}

/**
 * `other` ran a turn after `session` last stopped: it works now, it started later or it stopped later. A
 * session that was only resumed to be looked at (a read-only `claude --resume`) did not.
 */
/** The first moment `other` showed it ran after `session` stopped (ISO), when it did. */
function firstRunAfter(session: SessionInfo, other: SessionInfo): string | null {
  if (other.id === session.id) return null;
  const stop = Date.parse(stopOf(session));
  if (Date.parse(other.startedAt) > stop) return other.startedAt;
  if (Date.parse(stopOf(other)) > stop) return stopOf(other);
  return other.turn === 'running' ? other.updatedAt : null;
}

function ranAfter(session: SessionInfo, other: SessionInfo): boolean {
  if (other.id === session.id) return false;
  const stop = Date.parse(stopOf(session));
  return other.turn === 'running' || Date.parse(other.startedAt) > stop || Date.parse(stopOf(other)) > stop;
}

/** The moments a session did something: its start and its last stop (the last sign of life while it works). */
function activityOf(session: SessionInfo): number[] {
  return [Date.parse(session.startedAt), Date.parse(stopOf(session))];
}

/** Index of the phase whose session stopped last: the one whose result the user has to look at. */
function latestStoppedIndex(sessions: readonly (SessionInfo | null)[]): number {
  let latest = -1;
  let latestStop = Number.NEGATIVE_INFINITY;
  sessions.forEach((session, index) => {
    if (!session || session.turn !== 'stopped') return;
    const stop = Date.parse(stopOf(session));
    if (stop >= latestStop) {
      latest = index;
      latestStop = stop;
    }
  });
  return latest;
}

/** When Jira says the ticket was done, if it does. */
function issueDoneAt(issue: JiraIssue | undefined): string | null {
  return issue?.statusCategory === 'done' ? issue.resolvedAt : null;
}

function firstLine(text: string | null): string | null {
  const line = text
    ?.split(/\r?\n/)
    .find((candidate) => candidate.trim())
    ?.trim();
  if (!line) return null;
  return line.length > MAX_NOTE ? `${line.slice(0, MAX_NOTE - 1)}…` : line;
}

/** Builds the runs of the teams' AIDD plugins out of the recognised sessions. */
export function buildAiddRuns(input: AiddRunsInput): AgentRun[] {
  const { teams, issues, prs } = input;
  const placed: PlacedSession[] = [];
  for (const session of input.sessions) {
    const identity = identifySession(session);
    if (!identity) continue;
    const team = teamIndexOf(identity, session.cwd, teams);
    if (team >= 0) placed.push({ session, identity, team });
  }

  const byWork = new Map<string, PlacedSession[]>();
  for (const entry of placed) {
    const list = byWork.get(entry.identity.work) ?? [];
    list.push(entry);
    byWork.set(entry.identity.work, list);
  }
  // When each piece of work last did something, whether through a team's agent or a plain Claude Code
  // session named after the ticket ("Giao cho agent").
  const activityOfWork = new Map<string, number[]>();
  for (const session of input.sessions) {
    const work = identifySession(session)?.work ?? namedWorkOf(session);
    if (!work) continue;
    activityOfWork.set(work, [...(activityOfWork.get(work) ?? []), ...activityOf(session)]);
  }
  const issueOf = new Map(issues.map((issue) => [issue.key, issue]));
  const childrenOf = (key: string): JiraIssue[] => issues.filter((issue) => issue.parentKey === key);
  const hasOnlyLeadSessions = (key: string): boolean =>
    (byWork.get(key) ?? []).every((entry) => roleKindOf(entry.identity.agent) === 'lead');

  // Which tickets are parents (Team Lead only), in order of first appearance.
  const parents: string[] = [];
  const singles: string[] = [];
  for (const key of byWork.keys()) {
    const parentKey = issueOf.get(key)?.parentKey;
    if (parentKey && !parents.includes(parentKey)) parents.push(parentKey);
  }
  for (const key of byWork.keys()) {
    if (parents.includes(key) || issueOf.get(key)?.parentKey) continue;
    if (childrenOf(key).length > 0 && hasOnlyLeadSessions(key)) parents.push(key);
    else singles.push(key);
  }

  const teamOf = (keys: readonly string[]): number | null => {
    for (const key of keys) {
      const first = byWork.get(key)?.[0];
      if (first) return first.team;
    }
    return null;
  };

  function buildRun(
    key: string,
    shape: RunShape,
    teamIndex: number,
    parent: string | null,
    // `activeAfter`: the first moment a sub-task of a parent ticket did something after the given moment.
    subtasks: { agents: string[]; manual: string[]; activeAfter: (stopMs: number) => string | null },
    fallbackDate: string,
  ): AgentRun {
    const team = teams[teamIndex] as Team;
    const agents: TeamAgent[] = phasesFor(team.agents, shape);
    const own = (byWork.get(key) ?? []).filter((entry) => entry.team === teamIndex);
    const sessionOf = (agent: TeamAgent): SessionInfo | null =>
      own
        .filter((entry) => isSameAgent(entry.identity.agent, agent.name))
        .map((entry) => entry.session)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] ?? null;
    const sessions = agents.map(sessionOf);
    const issue = issueOf.get(key);
    const pr = prs.find((candidate) => candidate.ticket === key);
    // The work reached its end elsewhere: the last phase has nothing left to wait for.
    const closedOut = pr?.review === 'merged' || issue?.statusCategory === 'done';
    // When the work was closed elsewhere, if known: the PR was merged or the ticket resolved.
    const closedOutAt = (pr?.review === 'merged' ? pr.mergedAt : null) ?? issueDoneAt(issue);

    const { rounds, loops } = detectRounds(
      sessions.map((session) => ({ startedAt: session?.startedAt ?? null, resumes: session?.resumes ?? [] })),
    );
    const tip = latestStoppedIndex(sessions);
    const files = assignHandoffFiles(
      key,
      input.planningFiles(key),
      sessions.map((session) => ({ startedAt: session?.startedAt ?? null, written: session?.written ?? [] })),
    );

    const phases: AgentPhase[] = agents.map((agent, index) => {
      const session = sessions[index] ?? null;
      const later = sessions.slice(index + 1);
      // A later phase counts as started only when it ran after this one stopped.
      const laterStarted = session
        ? later.some((other) => other !== null && ranAfter(session, other))
        : later.some((other) => other !== null);
      const last = index === agents.length - 1;
      let accepted = true;
      if (session && index === tip) {
        const workMovedOn = sessions.some((other) => other !== null && ranAfter(session, other));
        const reviewed = (): boolean =>
          closedOut ||
          (shape === 'parent' && subtasks.activeAfter(Date.parse(stopOf(session))) !== null) ||
          sessionAccepted(session, input.reviews);
        // The phase that stopped last has its result reviewed. A phase that hands over to one that has not
        // run yet only waits while AIDD asks the user in its session (A7); one with later phases that ran
        // before it (the work was sent back to it) waits like the last phase.
        accepted =
          workMovedOn ||
          (last || later.some((other) => other !== null) ? reviewed() : !waitsForUser(session));
      } else if (
        session &&
        !last &&
        !laterStarted &&
        later.every((other) => other === null) &&
        waitsForUser(session)
      ) {
        // Another phase stopped after this one (the user wrote to the Team Lead, say), but AIDD still waits in
        // this session for the user's confirmation of the handoff, and no later phase has a session (that is the handoff AIDD waits to make).
        accepted = false;
      }
      const st = phaseStateOf(session, laterStarted, accepted);
      const kind = roleKindOf(agent.name);
      const out = [...(files[index] ?? [])];
      if (session && kind === 'dev' && pr)
        out.push(`PR #${pr.number}${st === 'running' ? ' (đang làm)' : ''}`);
      if (session && shape === 'parent' && subtasks.agents.length + subtasks.manual.length > 0) {
        out.push(subtaskSummary(subtasks.agents, subtasks.manual));
      }
      return {
        role: aiddRole(agent),
        st,
        startedAt: session?.startedAt ?? null,
        durationMs: session
          ? (session.usage?.durationMs ?? Date.parse(session.updatedAt) - Date.parse(session.startedAt))
          : null,
        tokens: session?.usage?.tokens ?? null,
        costUsd: session?.usage?.costUsd ?? null,
        contextPercent: session?.usage?.contextPercent ?? null,
        rounds: rounds[index] ?? 1,
        out,
        error: st === 'failed' ? (session?.error ?? null) : null,
        sessionId: session?.id ?? null,
        settledAt:
          session && st === 'done'
            ? settledAtOf(session, input.reviews, [
                closedOutAt,
                ...sessions.map((other) => (other ? firstRunAfter(session, other) : null)),
                shape === 'parent' ? subtasks.activeAfter(Date.parse(stopOf(session))) : null,
              ])
            : null,
      };
    });

    const handoffs: AgentHandoff[] = [];
    for (let index = 0; index < phases.length - 1; index++) {
      const target = phases[index + 1] as AgentPhase;
      let source = index;
      while (source >= 0 && phases[source]?.st === 'skipped') source--;
      const from = source >= 0 ? (phases[source] as AgentPhase) : null;
      const fromSession = source >= 0 ? (sessions[source] ?? null) : null;
      if (target.st === 'skipped' || !from) handoffs.push({ st: 'skip', at: null, files: [] });
      else if (target.startedAt) handoffs.push({ st: 'done', at: target.startedAt, files: from.out });
      else if ((from.st === 'done' || from.st === 'waiting') && fromSession && waitsForUser(fromSession)) {
        handoffs.push({ st: 'waiting', at: null, files: from.out });
      } else handoffs.push({ st: 'pending', at: null, files: [] });
    }

    const starts = phases.flatMap((phase) => (phase.startedAt ? [phase.startedAt] : []));
    const firstStart = starts.sort()[0];
    const lead = phases[0];
    const subtaskCount = subtasks.agents.length + subtasks.manual.length;
    return {
      id: `aidd:${key}`,
      lead: shape === 'parent',
      manual: subtasks.manual.length,
      team: team.name,
      plugin: team.plugin,
      parent,
      key,
      job: null,
      // A parent that is not in the list is named by the sub-tasks Jira sent with it.
      title:
        issue?.title ??
        childrenOf(key).find((child) => child.parentTitle)?.parentTitle ??
        own.find((entry) => entry.session.aiTitle)?.session.aiTitle ??
        EMPTY,
      type: issue?.type ?? (shape === 'subtask' ? 'Sub-task' : 'Task'),
      date: firstStart ? toIsoDate(new Date(firstStart)) : fallbackDate,
      end: shape === 'parent' ? `Rã thành ${subtaskCount} sub-task` : prEndLabel(pr),
      doneAt:
        shape === 'parent' && (lead?.st === 'done' || lead?.st === 'waiting') && lead.startedAt
          ? new Date(Date.parse(lead.startedAt) + (lead.durationMs ?? 0)).toISOString()
          : null,
      loops: loops.map((loop) => ({
        from: loop.from,
        to: loop.to,
        at: loop.at,
        note: firstLine(sessions[loop.from]?.lastMessage ?? null) ?? 'xem session',
      })),
      phases,
      handoffs,
    };
  }

  const runs: AgentRun[] = [];
  for (const parentKey of parents) {
    const children = childrenOf(parentKey);
    const teamIndex = teamOf([parentKey, ...children.map((child) => child.key)]);
    if (teamIndex === null) continue;
    const agentKeys: string[] = [];
    const manualKeys: string[] = [];
    for (const child of children) {
      (isManualSubtask(child, byWork.has(child.key)) ? manualKeys : agentKeys).push(child.key);
    }
    const lead = buildRun(
      parentKey,
      'parent',
      teamIndex,
      null,
      {
        agents: agentKeys,
        manual: manualKeys,
        activeAfter: (stopMs) => {
          const moments = children
            .flatMap((child) => activityOfWork.get(child.key) ?? [])
            .filter((at) => at > stopMs);
          return moments.length ? new Date(Math.min(...moments)).toISOString() : null;
        },
      },
      input.today,
    );
    runs.push(lead);
    for (const child of agentKeys) {
      runs.push(
        buildRun(
          child,
          'subtask',
          teamIndex,
          parentKey,
          { agents: [], manual: [], activeAfter: () => null },
          lead.date,
        ),
      );
    }
  }
  for (const key of singles) {
    const teamIndex = teamOf([key]);
    if (teamIndex !== null) {
      runs.push(
        buildRun(
          key,
          'single',
          teamIndex,
          null,
          { agents: [], manual: [], activeAfter: () => null },
          input.today,
        ),
      );
    }
  }
  return runs;
}

// ---- Runs of plain Claude Code sessions ----------------------------------------------------------

export const SESSION_PLUGIN = 'claude-code';
const PR_NAME = /^PR #(\d+)$/;

/**
 * The work a session is named after: a Jira key anywhere in its name, or `PR #<number>`. Only the
 * name counts ("Giao cho agent" names its sessions so); a branch name alone does not make a run.
 */
function namedWorkOf(session: Pick<SessionInfo, 'title'>): string | null {
  const title = session.title?.trim();
  if (!title) return null;
  return jiraKeyIn(title) ?? (PR_NAME.test(title) ? title : null);
}

/**
 * Runs for the sessions that work on a ticket or a PR without being a phase of a team's plugin:
 * one run per ticket, with a single "Claude Code" phase. The newest session of a ticket is the
 * phase; earlier ones count as rounds.
 */
export function buildSessionRuns(input: AiddRunsInput): AgentRun[] {
  const byWork = new Map<string, SessionInfo[]>();
  for (const session of input.sessions) {
    const identity = identifySession(session);
    // A phase of a team's plugin is shown in that team's run.
    if (identity && teamIndexOf(identity, session.cwd, input.teams) >= 0) continue;
    const work = namedWorkOf(session);
    if (!work) continue;
    byWork.set(work, [...(byWork.get(work) ?? []), session]);
  }

  const runs: AgentRun[] = [];
  for (const [key, sessions] of byWork) {
    const session = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] as SessionInfo;
    const issue = input.issues.find((candidate) => candidate.key === key);
    const prNumber = Number(PR_NAME.exec(key)?.[1] ?? Number.NaN);
    const pr = input.prs.find((candidate) =>
      Number.isNaN(prNumber) ? candidate.ticket === key : candidate.number === prNumber,
    );
    const accepted =
      pr?.review === 'merged' || issue?.statusCategory === 'done' || sessionAccepted(session, input.reviews);
    const st = phaseStateOf(session, false, accepted);
    runs.push({
      id: `session:${key}`,
      lead: false,
      manual: 0,
      team: OWN_TEAM,
      plugin: SESSION_PLUGIN,
      parent: null,
      key,
      job: null,
      title: issue?.title ?? (pr?.title || null) ?? session.aiTitle ?? EMPTY,
      type: issue?.type ?? (Number.isNaN(prNumber) ? 'Task' : 'PR'),
      date: toIsoDate(new Date(session.startedAt)),
      end: prEndLabel(pr),
      doneAt: null,
      loops: [],
      phases: [
        {
          role: sessionRole(toModelDisplayName(session.model ?? undefined)),
          st,
          startedAt: session.startedAt,
          durationMs:
            session.usage?.durationMs ?? Date.parse(session.updatedAt) - Date.parse(session.startedAt),
          tokens: session.usage?.tokens ?? null,
          costUsd: session.usage?.costUsd ?? null,
          contextPercent: session.usage?.contextPercent ?? null,
          rounds: sessions.length,
          out: pr ? [`PR #${pr.number}${st === 'running' ? ' (đang làm)' : ''}`] : [],
          error: st === 'failed' ? (session.error ?? null) : null,
          sessionId: session.id,
          settledAt:
            st === 'done'
              ? settledAtOf(session, input.reviews, [pr?.mergedAt ?? null, issueDoneAt(issue)])
              : null,
        },
      ],
      handoffs: [],
    });
  }
  return runs;
}

// ---- Order, roster, derived views ----------------------------------------------------------------

const earliestStart = (runs: readonly AgentRun[]): string =>
  runs
    .flatMap((run) => run.phases.flatMap((phase) => (phase.startedAt ? [phase.startedAt] : [])))
    .sort()[0] ?? '';

/**
 * Order the server sends the runs in: newest day first; within a day the AIDD tickets in the order they
 * started (a parent ticket followed by its sub-tasks), then the dashboard's own runs, newest first. The
 * screen then orders its groups again by (date, earliest start on that date) for the "Sắp xếp" box
 * (`orderRunGroups`), so this order only breaks ties.
 */
export function orderRuns(aiddRuns: readonly AgentRun[], ownRuns: readonly AgentRun[]): AgentRun[] {
  interface Group {
    runs: AgentRun[];
    date: string;
    start: string;
    own: boolean;
  }
  const groups: Group[] = [];
  const byParent = new Map<string, Group>();
  for (const run of aiddRuns) {
    const parentKey = run.parent ?? (run.lead ? run.key : null);
    const existing = parentKey ? byParent.get(parentKey) : undefined;
    if (existing) {
      existing.runs.push(run);
      continue;
    }
    const group: Group = { runs: [run], date: run.date, start: '', own: false };
    groups.push(group);
    if (parentKey) byParent.set(parentKey, group);
  }
  for (const group of groups) {
    group.runs.sort((a, b) => Number(b.lead) - Number(a.lead));
    group.date = group.runs[0]?.date ?? group.date;
    group.start = earliestStart(group.runs);
  }
  for (const run of ownRuns)
    groups.push({ runs: [run], date: run.date, start: earliestStart([run]), own: true });

  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => {
      if (a.group.date !== b.group.date) return a.group.date < b.group.date ? 1 : -1;
      if (a.group.own !== b.group.own) return a.group.own ? 1 : -1;
      const byStart = a.group.start.localeCompare(b.group.start);
      return (a.group.own ? -byStart : byStart) || a.index - b.index;
    })
    .flatMap(({ group }) => group.runs);
}

/** Every agent the dashboard knows: the teams' agents (each name once, in phase order), then its own four. */
export function buildRoster(teams: readonly Team[], settings: Settings): AgentRole[] {
  const roster: AgentRole[] = [];
  for (const team of teams) {
    for (const agent of phasesFor(team.agents, 'single')) {
      if (!roster.some((role) => role.name === agent.name)) roster.push(aiddRole(agent));
    }
  }
  const order = ['supervisor', 'scribe', 'planner', 'assistant'] as const satisfies readonly OwnAgentId[];
  for (const agent of order) roster.push(ownRole(agent, settings.models[agent]));
  return roster;
}

/** The phases that are running, waiting for the user or failed: "Phase đang chạy" on Overview. */
export function activePhasesOf(runs: readonly AgentRun[]): ActivePhase[] {
  const active: ActivePhase[] = [];
  for (const run of runs) {
    const card = (index: number, status: ActivePhase['status'], next: string | null): void => {
      const phase = run.phases[index];
      if (!phase) return;
      active.push({
        runId: run.id,
        session: sessionNameOf(run, phase.role),
        key: run.key,
        title: run.title,
        parent: run.parent,
        agent: phase.role.name,
        model: phase.role.model,
        status,
        phaseIndex: index,
        phaseCount: run.phases.length,
        next,
        error: status === 'failed' ? (phase.error ?? phase.out[0] ?? null) : null,
        durationMs: phase.durationMs,
        costUsd: phase.costUsd,
        contextPercent: phase.contextPercent,
        sessionId: phase.sessionId,
      });
    };
    run.phases.forEach((phase, index) => {
      if (phase.st === 'running' || phase.st === 'failed') card(index, phase.st, null);
      else if (phase.st === 'waiting') {
        // A phase that hands over waits for AIDD's confirmation; the last one for the user's review.
        const handsOver = run.handoffs[index]?.st === 'waiting';
        card(index, 'waiting', handsOver ? (run.phases[index + 1]?.role.name ?? null) : null);
      }
    });
  }
  return active;
}

/** What the agents are doing on each Jira ticket: the agent line of the cards on Overview's board. */
export function ticketStatusesOf(runs: readonly AgentRun[]): TicketAgentStatus[] {
  return runs
    .filter((run) => jiraKeyIn(run.key) === run.key)
    .map((run) => {
      let subtasks: Record<RunState, number> | null = null;
      if (run.lead) {
        subtasks = { waiting: 0, failed: 0, running: 0, pending: 0, done: 0 };
        for (const child of runs) if (child.parent === run.key) subtasks[runStateOf(child)]++;
      }
      return {
        key: run.key,
        parent: run.parent,
        status: runStateOf(run),
        label: currentPhaseLabel(run),
        end: run.end,
        subtasks,
      };
    });
}

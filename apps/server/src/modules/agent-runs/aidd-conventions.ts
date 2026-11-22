/**
 * Everything the dashboard ASSUMES about the team's AIDD plugin lives in this file.
 *
 * The real plugin has not been provided yet. Until it is, these assumptions come from the
 * standard Claude Code plugin format and from what the design shows. When the plugin arrives,
 * replace the functions below; nothing else in the code base knows these rules.
 *
 * ASSUMPTIONS
 *  A1  Session name. A phase runs in a Claude Code session whose custom title is
 *      `<công việc> · <agent>`, e.g. `PROJ-142 · Develop` (`claude --name …` or `/rename`).
 *      `<công việc>` contains a Jira key. Fallback when the title has no agent part: the agent is
 *      the session's `agent_type` (`claude --agent aidd-game:develop`), and the Jira key is taken
 *      from the title or from the git branch (`feature/PROJ-150-rate-limit`).
 *  A2  One phase = one top-level session per (ticket, agent). When several sessions carry the same
 *      name, the most recently started one is the phase. Subagents started inside a session
 *      (SubagentStart) are not phases.
 *  A3  Agent roles. Agents are matched to the four roles of the design by name:
 *      Team Lead (lead, team-lead, tl), Design (design, designer, architect), Develop (develop,
 *      developer, dev, implement, coder), QA (qa, test, tester, quality). Any other agent is
 *      shown as a phase of its own, after the known ones.
 *  A4  Phase order: Team Lead → Design → Develop → QA, then unknown agents in the plugin's order.
 *  A5  Ticket shapes. A ticket with sub-tasks in Jira: Team Lead runs once on the parent, and each
 *      sub-task runs every other agent. A ticket without sub-tasks runs all agents. A sub-task that
 *      is assigned to the user and has no session is one the user does by hand ("bạn tự làm").
 *  A6  Phase state. No session: "chưa tới", or "bỏ qua" when a later phase of the same run already
 *      has a session. Session in a turn: "đang chạy". Turn ended with an API error (StopFailure
 *      hook): "lỗi". Turn ended normally: "hoàn tất". A test failure reported in prose by the QA
 *      agent cannot be told apart from success without the plugin.
 *  A7  Waiting for the user's confirmation. A handoff waits for the user when the phase before it is
 *      finished, the next phase has no session yet, the session is still open, and the last thing
 *      Claude Code raised in that session is a notification that asks for the user
 *      (permission_prompt, idle_prompt, elicitation_dialog, agent_needs_input).
 *  A8  A handoff is done when the next phase's session exists; its time is that session's start.
 *  A9  Handoff files live in `.planning/<ticket key>/` at the root of a workspace repository,
 *      directly in that folder. A file belongs to the phase whose session wrote it (Write/Edit tool
 *      calls in the transcript); a file no session claims belongs to the phase that was the latest
 *      to start before the file was last modified. The Develop phase also hands over the pull
 *      request of the ticket.
 *  A10 Re-run rounds. A re-run resumes the old session. A resume counts as a new round when another
 *      phase of the same run was started or resumed since this session was last started or resumed.
 *      When that other phase comes later in the order, it "sent the work back" (the loop arrow).
 *      A resume by the user through "Mở session" in that situation is counted too.
 *  A11 The team of a session is the one whose plugin name prefixes `agent_type`, else the one whose
 *      repositories contain the session's folder name, else the first team that has such an agent.
 *  A12 Starting an agent of a team ("Giao cho agent"): `claude --agent <plugin>:<agent file stem>`
 *      (`agents/team-lead.md` of `aidd-game` → `aidd-game:team-lead`) with `--name "<KEY> · <agent>"`,
 *      so the session is recognised by A1 and joins the run of that ticket.
 */
import type { SessionInfo, TeamAgent } from '@dev-cockpit/shared';

// ---- A1: session name ----------------------------------------------------------------------------

const JIRA_KEY = /\b[A-Z][A-Z0-9]{1,9}-\d{1,7}\b/;
const NAME_SEPARATOR = /\s+[·•|–—-]\s+/;

export function jiraKeyIn(text: string | null | undefined): string | null {
  return text?.match(JIRA_KEY)?.[0] ?? null;
}

// ---- A12: starting an agent of a team -----------------------------------------------------------

/** The `--agent` value that starts `agentFile` of `plugin` (A12). */
export function agentFlagOf(plugin: string, agentFile: string): string {
  const stem = agentFile.replace(/\\/g, '/').split('/').pop()?.replace(/\.md$/i, '') ?? agentFile;
  return `${plugin}:${stem}`;
}

/** The session name that A1 reads back as (work key, agent). */
export function sessionNameOf(workKey: string, agentName: string): string {
  return `${workKey} · ${agentName}`;
}

export interface SessionIdentity {
  /** Ticket key the session works on. */
  work: string;
  /** Agent name as written in the session name or in `agent_type`. */
  agent: string;
  /** Plugin named by `agent_type` (`aidd-game:develop` → `aidd-game`). */
  plugin: string | null;
}

/** `aidd-game:develop` → { plugin: 'aidd-game', agent: 'develop' }. */
export function splitAgentType(agentType: string | null): { plugin: string | null; agent: string | null } {
  if (!agentType) return { plugin: null, agent: null };
  const colon = agentType.lastIndexOf(':');
  if (colon < 0) return { plugin: null, agent: agentType };
  return { plugin: agentType.slice(0, colon) || null, agent: agentType.slice(colon + 1) || null };
}

/** Which ticket and agent a session belongs to; null when it is not an AIDD phase session. */
export function identifySession(
  session: Pick<SessionInfo, 'title' | 'agentType' | 'branch'>,
): SessionIdentity | null {
  const typed = splitAgentType(session.agentType);
  const parts = session.title?.split(NAME_SEPARATOR) ?? [];
  const named = parts.length >= 2 ? (parts[parts.length - 1]?.trim() ?? '') : '';
  const work =
    jiraKeyIn(parts.length >= 2 ? parts.slice(0, -1).join(' ') : null) ??
    jiraKeyIn(session.title) ??
    jiraKeyIn(session.branch);
  const agent = named || typed.agent;
  if (!work || !agent) return null;
  return { work, agent, plugin: typed.plugin };
}

// ---- A3, A4: roles and phase order ---------------------------------------------------------------

export type RoleKind = 'lead' | 'design' | 'dev' | 'qa';

const ROLE_WORDS: [RoleKind, RegExp][] = [
  ['lead', /^(teamlead|lead|leader|tl)$/],
  ['design', /^(design|designer|architect|architecture)$/],
  ['dev', /^(develop|developer|dev|development|implement|implementer|coder)$/],
  ['qa', /^(qa|test|tester|testing|quality)$/],
];
const ROLE_RANK: Record<RoleKind, number> = { lead: 0, design: 1, dev: 2, qa: 3 };

const normalise = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '');

export function roleKindOf(agentName: string): RoleKind | null {
  const word = normalise(agentName);
  return ROLE_WORDS.find(([, pattern]) => pattern.test(word))?.[0] ?? null;
}

/** Whether a name from a session refers to this plugin agent. */
export function isSameAgent(sessionAgent: string, pluginAgent: string): boolean {
  if (normalise(sessionAgent) === normalise(pluginAgent)) return true;
  const kind = roleKindOf(sessionAgent);
  return kind !== null && kind === roleKindOf(pluginAgent);
}

export function orderPhases<T extends Pick<TeamAgent, 'name'>>(agents: readonly T[]): T[] {
  const rank = (agent: T): number => {
    const kind = roleKindOf(agent.name);
    return kind ? ROLE_RANK[kind] : ROLE_WORDS.length;
  };
  return agents
    .map((agent, index) => ({ agent, index }))
    .sort((a, b) => rank(a.agent) - rank(b.agent) || a.index - b.index)
    .map((entry) => entry.agent);
}

// ---- A5: ticket shapes ---------------------------------------------------------------------------

export type RunShape = 'parent' | 'subtask' | 'single';

/** The agents that run for a ticket of the given shape, in phase order. */
export function phasesFor<T extends Pick<TeamAgent, 'name'>>(agents: readonly T[], shape: RunShape): T[] {
  const ordered = orderPhases(agents);
  if (shape === 'single') return ordered;
  const leads = ordered.filter((agent) => roleKindOf(agent.name) === 'lead');
  if (shape === 'parent') return leads.length > 0 ? leads : ordered.slice(0, 1);
  const rest = ordered.filter((agent) => roleKindOf(agent.name) !== 'lead');
  return rest.length > 0 ? rest : ordered;
}

/** A sub-task the user does by hand: assigned to the user and never given to an agent. */
export function isManualSubtask(issue: { mine: boolean }, hasSession: boolean): boolean {
  return issue.mine && !hasSession;
}

// ---- A6, A7: states ------------------------------------------------------------------------------

/** Notification types with which Claude Code says "this session needs the user". */
const NEEDS_USER = new Set(['permission_prompt', 'idle_prompt', 'elicitation_dialog', 'agent_needs_input']);

type SessionState = Pick<SessionInfo, 'turn' | 'notification' | 'ended'>;

export function phaseStateOf(
  session: SessionState | null,
  laterPhaseStarted: boolean,
): 'pending' | 'skipped' | 'running' | 'failed' | 'done' {
  if (!session) return laterPhaseStarted ? 'skipped' : 'pending';
  if (session.turn === 'failed') return 'failed';
  return session.turn === 'running' ? 'running' : 'done';
}

/** Whether the plugin stopped in this (finished) session to wait for the user's confirmation. */
export function waitsForUser(session: SessionState): boolean {
  return (
    session.turn === 'stopped' &&
    !session.ended &&
    session.notification !== null &&
    NEEDS_USER.has(session.notification.type)
  );
}

// ---- A9: handoff files ---------------------------------------------------------------------------

export const PLANNING_FOLDER = '.planning';

/** Folder of a ticket's handoff files, relative to the repository root. */
export function planningFolderOf(workKey: string): string {
  return `${PLANNING_FOLDER}/${workKey}`;
}

export interface PlanningFile {
  name: string;
  /** Last modification, epoch milliseconds. */
  modifiedMs: number;
}

/**
 * The name of a file inside the ticket's planning folder when `writtenPath` (a path recorded in a
 * transcript) points directly into it; null otherwise.
 */
export function planningFileNameOf(writtenPath: string, workKey: string): string | null {
  const parts = writtenPath.replaceAll('\\', '/').split('/').filter(Boolean);
  const name = parts[parts.length - 1];
  const folder = parts[parts.length - 2];
  const root = parts[parts.length - 3];
  return name && folder === workKey && root === PLANNING_FOLDER ? name : null;
}

export interface PhaseFilesInput {
  /** ISO start of the phase's session; null when the phase has none. */
  startedAt: string | null;
  /** Paths the session wrote, from its transcript. */
  written: readonly string[];
}

/** Which handoff files each phase produced (A9). Returns one list per phase, in folder order. */
export function assignHandoffFiles(
  workKey: string,
  files: readonly PlanningFile[],
  phases: readonly PhaseFilesInput[],
): string[][] {
  const result: string[][] = phases.map(() => []);
  for (const file of files) {
    let owner = phases.findIndex((phase) =>
      phase.written.some((written) => planningFileNameOf(written, workKey) === file.name),
    );
    if (owner < 0) {
      let latest = -Infinity;
      phases.forEach((phase, index) => {
        const started = phase.startedAt ? Date.parse(phase.startedAt) : NaN;
        if (!Number.isNaN(started) && started <= file.modifiedMs && started > latest) {
          latest = started;
          owner = index;
        }
      });
    }
    if (owner >= 0) result[owner]?.push(file.name);
  }
  return result;
}

// ---- A10: re-run rounds --------------------------------------------------------------------------

export interface PhaseActivity {
  /** ISO start of the phase's session; null when the phase has none. */
  startedAt: string | null;
  /** ISO times at which the session was resumed. */
  resumes: readonly string[];
}

export interface DetectedLoop {
  from: number;
  to: number;
  at: string;
}

/** Counts the rounds of every phase and finds the loop-backs between them. */
export function detectRounds(phases: readonly PhaseActivity[]): { rounds: number[]; loops: DetectedLoop[] } {
  const activations = phases
    .flatMap((phase, index) => [
      ...(phase.startedAt ? [{ index, at: phase.startedAt, resume: false }] : []),
      ...phase.resumes.map((at) => ({ index, at, resume: true })),
    ])
    .sort((a, b) => a.at.localeCompare(b.at));

  const rounds = phases.map(() => 1);
  const loops: DetectedLoop[] = [];
  const lastOwn = new Map<number, number>();
  activations.forEach((activation, position) => {
    const previousOwn = lastOwn.get(activation.index);
    lastOwn.set(activation.index, position);
    if (!activation.resume || previousOwn === undefined) return;
    // Another phase was active since this one last started: the work came back to it.
    const between = activations
      .slice(previousOwn + 1, position)
      .filter((other) => other.index !== activation.index);
    const sender = between[between.length - 1];
    if (!sender) return;
    rounds[activation.index] = (rounds[activation.index] ?? 1) + 1;
    if (sender.index > activation.index) {
      loops.push({ from: sender.index, to: activation.index, at: activation.at });
    }
  });
  return { rounds, loops };
}

// ---- A11: team of a session ----------------------------------------------------------------------

export interface TeamCandidate {
  plugin: string;
  repos: readonly string[];
  agents: readonly Pick<TeamAgent, 'name'>[];
}

/** Index of the team a session belongs to; -1 when no team has such an agent. */
export function teamIndexOf(
  identity: SessionIdentity,
  cwd: string | null,
  teams: readonly TeamCandidate[],
): number {
  const having = teams
    .map((team, index) => ({ team, index }))
    .filter(({ team }) => team.agents.some((agent) => isSameAgent(identity.agent, agent.name)));
  if (having.length === 0) return -1;
  const byPlugin = having.find(({ team }) => identity.plugin !== null && team.plugin === identity.plugin);
  if (byPlugin) return byPlugin.index;
  const folder = cwd?.replaceAll('\\', '/').split('/').filter(Boolean).pop()?.toLowerCase();
  const byRepo = having.find(({ team }) => team.repos.some((repo) => repo.toLowerCase() === folder));
  return (byRepo ?? having[0])?.index ?? -1;
}

import type { PhaseState } from '@dev-cockpit/shared';
import type { SceneActivity } from './ChibiScene';
import type { ChibiMood, ChibiRole } from './chibi-parts';

/*
 * How an agent phase looks in the Chibi theme (spec/SPEC-chibi-theme.md): which character, which
 * mood, which scene while it runs, and whether it is tired.
 */

const KNOWN: readonly ChibiRole[] = [
  'supervisor',
  'scribe',
  'planner',
  'assistant',
  'lead',
  'design',
  'dev',
  'qa',
];

/** A run is tired after this long. */
export const TIRED_AFTER_MS = 90 * 60_000;

const MOOD: Record<PhaseState, ChibiMood> = {
  running: 'working',
  waiting: 'waiting',
  failed: 'error',
  done: 'done',
  pending: 'idle',
  skipped: 'sleep',
};

/** What each character does while it works (design/prototype/Effects.dc.html). */
export const SCENE_OF: Record<ChibiRole, SceneActivity> = {
  dev: 'code',
  planner: 'plan',
  scribe: 'write',
  qa: 'test',
  supervisor: 'grade',
  assistant: 'sort',
  lead: 'breakdown',
  design: 'design',
};

/** The character of an agent role id; agents the dashboard does not know (Claude Code…) code. */
export function chibiRoleOf(roleId: string): ChibiRole {
  return (KNOWN as readonly string[]).includes(roleId) ? (roleId as ChibiRole) : 'dev';
}

const BY_NAME: Record<string, ChibiRole> = {
  'team lead': 'lead',
  lead: 'lead',
  design: 'design',
  develop: 'dev',
  dev: 'dev',
  qa: 'qa',
  supervisor: 'supervisor',
  scribe: 'scribe',
  planner: 'planner',
  assistant: 'assistant',
};

/** The character of an agent named on screen, e.g. "PROJ-142 · Develop" or "Team Lead". */
export function chibiRoleOfName(name: string): ChibiRole {
  const agent = name.split('·').at(-1)?.trim().toLowerCase() ?? '';
  return BY_NAME[agent] ?? 'dev';
}

/** "1 giờ 42 phút", "45 phút", "2 giờ". */
export function formatElapsed(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} phút`;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}

export interface PhaseLook {
  role: ChibiRole;
  mood: ChibiMood;
  /** The scene to act out; only while running. */
  scene: SceneActivity | null;
  tired: boolean;
  /** How long it has been running, shown with the coffee when tired. */
  elapsed: string;
}

export function chibiOfPhase(
  phase: {
    roleId: string;
    st: PhaseState;
    startedAt: string | null;
    /** The work handed to this phase waits for the user's approval. */
    waitingForYou?: boolean;
  },
  now: Date,
): PhaseLook {
  const role = chibiRoleOf(phase.roleId);
  const running = phase.st === 'running';
  const ran = running && phase.startedAt ? now.getTime() - new Date(phase.startedAt).getTime() : 0;
  const tired = ran > TIRED_AFTER_MS;
  return {
    role,
    mood: phase.waitingForYou ? 'waiting' : MOOD[phase.st],
    scene: running ? SCENE_OF[role] : null,
    tired,
    elapsed: tired ? formatElapsed(ran) : '',
  };
}

import { z } from 'zod';
import {
  EFFORT_LEVELS,
  MODEL_NAMES,
  OWN_AGENT_IDS,
  type EffortLevel,
  type ModelName,
  type OwnAgentId,
} from './settings.js';

/** Where a piece of work handed to an agent comes from ("Giao cho agent" on the Overview). */
export const ASSIGN_SOURCES = ['jira', 'pr'] as const;
export type AssignSource = (typeof ASSIGN_SOURCES)[number];

/** "Việc cần làm" in design/prototype/Assign.dc.html. */
export const ASSIGN_KINDS = ['Làm ticket', 'Review PR', 'Sửa CI lỗi', 'Đọc và tóm tắt'] as const;
export type AssignKind = (typeof ASSIGN_KINDS)[number];

/** An agent of an AIDD team (reads and writes the repository) or one of the dashboard's read-only agents. */
export type AssignAgentRef =
  { kind: 'team'; teamId: string; agent: string } | { kind: 'own'; agent: OwnAgentId };

export interface AssignAgentOption {
  ref: AssignAgentRef;
  name: string;
  /** Default model: from the team's plugin, or from Settings for a dashboard agent. */
  model: ModelName;
  effort: EffortLevel;
  does: string;
  /** `--agent` value of an agent of a team, e.g. `aidd-game:team-lead`; absent for dashboard agents. */
  flag?: string;
  /** True when the team's plugin names no model for the agent, so `model` is only a starting point. */
  modelUnset?: boolean;
}

export interface AssignTeamOption {
  id: string;
  name: string;
  plugin: string;
  /** Repositories of the team found in the workspace; the first is the default. */
  repos: string[];
  agents: AssignAgentOption[];
}

/** Everything the "Giao cho agent" dialog shows, filled in for one piece of work. */
export interface AssignDraft {
  source: AssignSource;
  ref: string;
  task: { chip: string; key: string; title: string; meta: string };
  /** First part of the session name (`<workKey> · <agent>`): the Jira key when there is one. */
  workKey: string;
  kind: AssignKind;
  teams: AssignTeamOption[];
  own: AssignAgentOption[];
  /** The agent the dialog selects first; null when no team is set up and the work needs one. */
  suggested: AssignAgentRef | null;
  branch: string;
  steps: string;
  /** "Sau <cuộc họp> · HH:mm": the end of the meeting that is on or comes next today. */
  after: { label: string; at: string } | null;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const assignRequestSchema = z.strictObject({
  source: z.enum(ASSIGN_SOURCES),
  ref: z.string().trim().min(1).max(100),
  kind: z.enum(ASSIGN_KINDS),
  agent: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('team'),
      teamId: z.string().min(1).max(100),
      agent: z.string().min(1).max(100),
    }),
    z.strictObject({ kind: z.literal('own'), agent: z.enum(OWN_AGENT_IDS) }),
  ]),
  model: z.enum(MODEL_NAMES),
  effort: z.enum(EFFORT_LEVELS),
  repo: z.string().trim().min(1).max(200).nullable(),
  branch: z
    .string()
    .regex(/^[A-Za-z0-9._/-]{1,120}$/)
    .nullable(),
  instructions: z.string().trim().min(1).max(4000),
  /** Local time today; null starts at once. */
  startAt: z.string().regex(TIME).nullable(),
});
export type AssignRequest = z.infer<typeof assignRequestSchema>;

export interface AssignResult {
  state: 'started' | 'running' | 'scheduled';
  /** e.g. `Đã mở session PROJ-150 · Team Lead` */
  title: string;
  /** e.g. `Opus 5.5 · high · gameboard-api · feature/PROJ-150-rate-limit` */
  meta: string;
}

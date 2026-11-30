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

/**
 * Who gets the work:
 * - `session`: a Claude Code session opened in a repository. It reads and writes the repository,
 *   and the plugins and skills installed in Claude Code decide how the work is done.
 * - `own`: one of the dashboard's read-only agents.
 */
export type AssignAgentRef = { kind: 'session' } | { kind: 'own'; agent: OwnAgentId };

export interface AssignAgentOption {
  ref: AssignAgentRef;
  name: string;
  /** Default model and effort; the dialog may change them for one hand-over. */
  model: ModelName;
  effort: EffortLevel;
  does: string;
}

/** Everything the "Giao cho agent" dialog shows, filled in for one piece of work. */
export interface AssignDraft {
  source: AssignSource;
  ref: string;
  task: { chip: string; key: string; title: string; meta: string };
  kind: AssignKind;
  /** The Claude Code session option. */
  session: AssignAgentOption;
  /** Name the Claude Code session gets, e.g. `PROJ-150`. */
  sessionName: string;
  /** Repositories of the workspace the session may be opened in; the work's own repository first. */
  repos: string[];
  own: AssignAgentOption[];
  /** The option the dialog selects first; null when nothing can take the work. */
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
    z.strictObject({ kind: z.literal('session') }),
    z.strictObject({ kind: z.literal('own'), agent: z.enum(OWN_AGENT_IDS) }),
  ]),
  model: z.enum(MODEL_NAMES),
  effort: z.enum(EFFORT_LEVELS),
  /** Repository of the workspace to open the session in; null for a dashboard agent. */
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
  /** e.g. `Đã mở session PROJ-150` */
  title: string;
  /** e.g. `Opus 5.5 · high · gameboard-api · feature/PROJ-150-rate-limit` */
  meta: string;
}

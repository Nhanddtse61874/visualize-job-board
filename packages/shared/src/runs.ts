import type { EffortLevel, ModelName, OwnAgentId } from './settings.js';

/** Claude model id behind each model name offered on the Settings screen. */
export const MODEL_IDS: Record<ModelName, string> = {
  'Fable 5.2': 'claude-fable-5-2',
  'Opus 5.5': 'claude-opus-5-5',
  'Sonnet 5.5': 'claude-sonnet-5-5',
  'Haiku 5.5': 'claude-haiku-5-5',
};

/** What a dashboard agent ran for; shown as the run type on "Agent & phase". */
export type OwnRunKind = 'grade' | 'log' | 'plan' | 'assist';

export const OWN_RUN_KEYS: Record<OwnRunKind, string> = {
  grade: 'GRADE',
  log: 'LOG',
  plan: 'PLAN',
  assist: 'ASSIST',
};

/** `waiting`: the agent finished and its proposal waits for the user (a Planner plan update, a Supervisor score). */
export type OwnRunStatus = 'running' | 'waiting' | 'done' | 'failed';

/** One run of a dashboard agent. Each run is one Claude session. */
export interface OwnRun {
  id: string;
  agent: OwnAgentId;
  kind: OwnRunKind;
  /** `GRADE`, `LOG`, `PLAN` or `ASSIST`. */
  key: string;
  title: string;
  /** The piece of work the run belongs to (e.g. the task a plan proposal is for); null when the title says it all. */
  job: string | null;
  status: OwnRunStatus;
  model: ModelName;
  effort: EffortLevel;
  /** ISO timestamp. */
  startedAt: string;
  durationMs: number | null;
  tokens: number | null;
  costUsd: number | null;
  /** Share of the model's context window in use at the end of the run, 0–100. */
  contextPercent: number | null;
  sessionId: string | null;
  /** What the run produced, e.g. log file names. */
  outputs: string[];
  /** Short outcome shown at the END of the run, e.g. "Log đầy đủ + tóm tắt". */
  end: string | null;
  error: string | null;
}

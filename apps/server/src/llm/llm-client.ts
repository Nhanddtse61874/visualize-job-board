import type { EffortLevel } from '@dev-cockpit/shared';

/** One request to Claude that must answer with JSON matching `schema`. */
export interface LlmRequest {
  /** Stable name of the job, e.g. `scribe.meeting-log`. Demo mode answers by this name. */
  task: string;
  /** Claude model id, e.g. `claude-haiku-5-5`. */
  model: string;
  effort: EffortLevel;
  system: string;
  prompt: string;
  /** JSON Schema of the expected answer. */
  schema: Record<string, unknown>;
  /** Title of the Claude session created for this request. */
  title: string;
  /** Folder the agent may read from, together with `tools`. */
  cwd?: string;
  /** Built-in tools the agent may use; none when omitted. Only read-only tools are ever passed. */
  tools?: readonly string[];
  /** Session to continue: its conversation is loaded before `prompt`. A new session when omitted. */
  resume?: string;
}

export interface LlmResult {
  /** The answer, not yet validated against the caller's schema. */
  output: unknown;
  sessionId: string | null;
  costUsd: number;
  /** Input, output and cache tokens of every model call of the request. */
  tokens: number;
  durationMs: number;
  /** Share of the context window in use at the end, 0–100. */
  contextPercent: number;
  /** Tokens in the context window at the end; unknown when omitted. */
  contextTokens?: number;
  /** Size of the model's context window; unknown when omitted. */
  contextWindow?: number;
}

export class LlmError extends Error {}

/** The agent was given up on: it went silent for too long, or ran past the hard cap. It is not retried. */
export class LlmTimeoutError extends LlmError {}

/** The one place the server talks to Claude. Tests and demo mode pass their own implementation. */
export interface LlmClient {
  complete(request: LlmRequest): Promise<LlmResult>;
}

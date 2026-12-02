import {
  MODEL_IDS,
  type EffortLevel,
  type ModelName,
  type OwnAgentId,
  type OwnRun,
  type OwnRunKind,
} from '@dev-cockpit/shared';
import { z } from 'zod';
import type { Clock } from '../../clock.js';
import { LlmTimeoutError, type LlmClient, type LlmResult } from '../../llm/llm-client.js';
import type { SettingsService } from '../settings/settings.service.js';
import { contextLimit, type AgentSession, type AgentSessionsRepo } from './agent-sessions.js';
import type { OwnRunsService } from './own-runs.service.js';

const AGENT_NAMES: Record<OwnAgentId, string> = {
  supervisor: 'Supervisor',
  scribe: 'Scribe',
  planner: 'Planner',
  assistant: 'Assistant',
};

/** Tools an agent may be given. All are read-only. */
export const READ_ONLY_TOOLS = ['Read', 'Glob', 'Grep'] as const;

export class AgentDisabledError extends Error {
  readonly statusCode = 400;
  constructor(agent: OwnAgentId) {
    super(`Agent ${AGENT_NAMES[agent]} đang tắt. Bật lại ở Module & cài đặt.`);
  }
}

export class ClaudeOffError extends Error {
  readonly statusCode = 400;
  constructor() {
    super('Claude đang tắt trên máy này (DEV_COCKPIT_OFFLINE=1).');
  }
}

export class AgentRunError extends Error {
  readonly statusCode = 502;
  constructor(
    message: string,
    readonly run: OwnRun,
    /** Claude answered, but not in the expected shape. */
    readonly invalidOutput = false,
    /** The agent was given up on (silent too long, or past the hard cap): trying again would only wait again. */
    readonly timedOut = false,
  ) {
    super(message);
  }
}

export interface AgentJob<T> {
  agent: OwnAgentId;
  kind: OwnRunKind;
  /** Stable name of the job, e.g. `scribe.meeting-log`. */
  task: string;
  title: string;
  job?: string | null;
  system: string;
  prompt: string;
  /** Shape of the answer; also sent to Claude as the required output format. */
  schema: z.ZodType<T>;
  /** Folder the agent may read (with the read-only tools) while it works. */
  readFrom?: string;
  /** Model and effort for this job only ("Giao cho agent"); the Settings choice when omitted. */
  model?: ModelName;
  effort?: EffortLevel;
  /**
   * Continue the Claude session of an earlier job with the same key instead of starting a new one,
   * until its context nears the limit (`contextLimit`), the model changes, or, with `newEachDay`,
   * the local day changes. With `sameRun`, every answer of one session is added to one run, so the
   * session is one row on "Agent & phase"; otherwise each job is its own run.
   */
  session?: { key: string; newEachDay?: boolean; sameRun?: boolean };
  /**
   * Whether the answer leaves a proposal for the user to accept. The run then waits ("Chờ bạn", END
   * "Chờ bạn duyệt") until its owner settles it with `OwnRunsService.settle`.
   */
  awaitsUser?: (output: T) => boolean;
}

/** END text of a run whose proposal waits for the user. */
export const AWAITING_END = 'Chờ bạn duyệt';

export interface AgentOutcome<T> {
  output: T;
  run: OwnRun;
}

/**
 * The answer format as JSON Schema. The `$schema` dialect marker is left out: Claude Code validates
 * the schema it is given and rejects a dialect it has not loaded.
 */
export function outputSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

/**
 * Runs one job on one of the dashboard's agents: applies the model and effort chosen on the
 * Settings screen, records the run, calls Claude and validates the answer.
 */
export class AgentRunner {
  constructor(
    private readonly settings: SettingsService,
    private readonly llm: LlmClient,
    private readonly runs: OwnRunsService,
    private readonly clock: Clock,
    /** False when Claude must not be called at all: every agent then counts as switched off. */
    private readonly claudeAvailable = true,
    /** Where continued sessions are remembered; without it every job starts a new session. */
    private readonly sessions: AgentSessionsRepo | null = null,
  ) {}

  isEnabled(agent: OwnAgentId): boolean {
    return this.claudeAvailable && this.settings.getAll().on[agent];
  }

  async run<T>(job: AgentJob<T>): Promise<AgentOutcome<T>> {
    const settings = this.settings.getAll();
    if (!this.claudeAvailable) throw new ClaudeOffError();
    if (!settings.on[job.agent]) throw new AgentDisabledError(job.agent);

    const model = job.model ?? settings.models[job.agent];
    const effort = job.effort ?? settings.efforts[job.agent];
    const continued = this.continuable(job, model);
    const previous = continued && job.session?.sameRun ? this.runs.get(continued.runId) : null;
    try {
      return await this.attempt(job, model, effort, continued, previous);
    } catch (error) {
      // A session that cannot be continued (its file was removed, the logs folder moved) must not
      // block the agent: forget it and answer once more in a new session.
      if (!continued || !(error instanceof AgentRunError) || error.invalidOutput || error.timedOut)
        throw error;
      this.sessions?.forget(continued.key);
      if (previous) this.restore(previous);
      return this.attempt(job, model, effort, null, null);
    }
  }

  /** Puts a reopened run back as it was before the failed attempt. */
  private restore(run: OwnRun): void {
    this.runs.reopen(run.id);
    this.runs.finish(
      run.id,
      {
        durationMs: run.durationMs ?? 0,
        tokens: run.tokens ?? 0,
        costUsd: run.costUsd ?? 0,
        contextPercent: run.contextPercent ?? 0,
        sessionId: run.sessionId,
        outputs: run.outputs,
        end: run.end,
      },
      run.status === 'waiting' ? 'waiting' : 'done',
    );
  }

  /** The session the job may continue, if any. */
  private continuable<T>(job: AgentJob<T>, model: ModelName): AgentSession | null {
    if (!job.session || !this.sessions) return null;
    const session = this.sessions.get(job.session.key);
    if (!session || session.model !== model) return null;
    if (job.session.newEachDay && session.day !== localDay(this.clock.now())) return null;
    if (session.contextTokens >= contextLimit(session.contextWindow)) return null;
    return session;
  }

  private async attempt<T>(
    job: AgentJob<T>,
    model: ModelName,
    effort: EffortLevel,
    continued: AgentSession | null,
    previous: OwnRun | null,
  ): Promise<AgentOutcome<T>> {
    const startedAt = this.clock.now();
    const run = previous
      ? this.runs.reopen(previous.id)
      : this.runs.start({
          agent: job.agent,
          kind: job.kind,
          title: job.title,
          job: job.job,
          model,
          effort,
          startedAt,
        });

    let result: LlmResult;
    let output: T;
    try {
      result = await this.llm.complete({
        task: job.task,
        model: MODEL_IDS[model],
        effort,
        system: job.system,
        prompt: job.prompt,
        schema: outputSchemaOf(job.schema),
        title: `${run.key} · ${AGENT_NAMES[job.agent]}`,
        cwd: job.readFrom,
        tools: job.readFrom ? READ_ONLY_TOOLS : undefined,
        resume: continued?.sessionId,
      });
      output = job.schema.parse(result.output);
    } catch (error) {
      const invalidOutput = error instanceof z.ZodError;
      const message = invalidOutput
        ? 'Kết quả của agent không đúng định dạng'
        : error instanceof Error
          ? error.message
          : String(error);
      const elapsed = this.clock.now().getTime() - startedAt.getTime();
      const failed = this.runs.fail(run.id, message, (previous?.durationMs ?? 0) + elapsed);
      throw new AgentRunError(message, failed, invalidOutput, error instanceof LlmTimeoutError);
    }

    const awaiting = job.awaitsUser?.(output) ?? false;
    const finished = this.runs.finish(
      run.id,
      {
        durationMs: (previous?.durationMs ?? 0) + result.durationMs,
        tokens: (previous?.tokens ?? 0) + result.tokens,
        costUsd: (previous?.costUsd ?? 0) + result.costUsd,
        contextPercent: result.contextPercent,
        sessionId: result.sessionId,
        outputs: previous?.outputs,
        end: awaiting ? AWAITING_END : previous?.end,
      },
      awaiting ? 'waiting' : 'done',
    );
    if (job.session && this.sessions && result.sessionId) {
      this.sessions.save(
        {
          key: job.session.key,
          sessionId: result.sessionId,
          runId: finished.id,
          day: localDay(this.clock.now()),
          model,
          contextTokens: result.contextTokens ?? 0,
          contextWindow: result.contextWindow ?? 0,
        },
        this.clock.now(),
      );
    }
    return { output, run: finished };
  }
}

const two = (value: number): string => String(value).padStart(2, '0');

/** Local calendar day, YYYY-MM-DD. */
function localDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

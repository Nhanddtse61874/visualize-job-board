import { MODEL_IDS, type OwnAgentId, type OwnRun, type OwnRunKind } from '@dev-cockpit/shared';
import { z } from 'zod';
import type { Clock } from '../../clock.js';
import type { LlmClient } from '../../llm/llm-client.js';
import type { SettingsService } from '../settings/settings.service.js';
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
    super('Claude đang tắt trên máy này (DEV_COCKPIT_CLAUDE=off).');
  }
}

export class AgentRunError extends Error {
  readonly statusCode = 502;
  constructor(
    message: string,
    readonly run: OwnRun,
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
}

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
  ) {}

  isEnabled(agent: OwnAgentId): boolean {
    return this.claudeAvailable && this.settings.getAll().on[agent];
  }

  async run<T>(job: AgentJob<T>): Promise<AgentOutcome<T>> {
    const settings = this.settings.getAll();
    if (!this.claudeAvailable) throw new ClaudeOffError();
    if (!settings.on[job.agent]) throw new AgentDisabledError(job.agent);

    const model = settings.models[job.agent];
    const effort = settings.efforts[job.agent];
    const startedAt = this.clock.now();
    const run = this.runs.start({
      agent: job.agent,
      kind: job.kind,
      title: job.title,
      job: job.job,
      model,
      effort,
      startedAt,
    });

    try {
      const result = await this.llm.complete({
        task: job.task,
        model: MODEL_IDS[model],
        effort,
        system: job.system,
        prompt: job.prompt,
        schema: outputSchemaOf(job.schema),
        title: `${run.key} · ${AGENT_NAMES[job.agent]}`,
        cwd: job.readFrom,
        tools: job.readFrom ? READ_ONLY_TOOLS : undefined,
      });
      const output = job.schema.parse(result.output);
      const finished = this.runs.finish(run.id, {
        durationMs: result.durationMs,
        tokens: result.tokens,
        costUsd: result.costUsd,
        contextPercent: result.contextPercent,
        sessionId: result.sessionId,
      });
      return { output, run: finished };
    } catch (error) {
      const message =
        error instanceof z.ZodError
          ? 'Kết quả của agent không đúng định dạng'
          : error instanceof Error
            ? error.message
            : String(error);
      const failed = this.runs.fail(run.id, message, this.clock.now().getTime() - startedAt.getTime());
      throw new AgentRunError(message, failed);
    }
  }
}

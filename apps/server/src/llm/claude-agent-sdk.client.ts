import { query, type Options } from '@anthropic-ai/claude-agent-sdk';
import { APP_VERSION } from '../version.js';
import { LlmError, type LlmClient, type LlmRequest, type LlmResult } from './llm-client.js';

/** Turns allowed for one request: a plain answer needs a few, reading files needs more. */
const MAX_TURNS_PLAIN = 6;
const MAX_TURNS_WITH_TOOLS = 60;

/** A request that has not answered after this long is given up: the run fails and nothing stays marked as running. */
export const REQUEST_TIMEOUT_MS = 20 * 60_000;

export interface ClaudeAgentSdkOptions {
  /** How long one request may take; tests shorten it. */
  timeoutMs?: number;
  /** The SDK's `query`; tests pass a fake. */
  query?: typeof query;
}

/**
 * Calls Claude through the Claude Agent SDK, which runs Claude Code under the user's existing
 * sign-in. No API key is read or stored by the dashboard.
 */
export class ClaudeAgentSdkClient implements LlmClient {
  private readonly timeoutMs: number;
  private readonly query: typeof query;

  constructor(options: ClaudeAgentSdkOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
    this.query = options.query ?? query;
  }

  /** Asks Claude; gives up after the timeout, stopping the agent so it does not go on in the background. */
  async complete(request: LlmRequest): Promise<LlmResult> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new LlmError(`Agent không trả lời sau ${Math.round(this.timeoutMs / 60_000)} phút`));
      }, this.timeoutMs);
    });
    const answer = this.ask(request, controller);
    // After a timeout the aborted request may still fail; nobody is waiting for it any more.
    answer.catch(() => undefined);
    try {
      return await Promise.race([answer, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async ask(request: LlmRequest, controller: AbortController): Promise<LlmResult> {
    const tools = [...(request.tools ?? [])];
    const options: Options = {
      abortController: controller,
      model: request.model,
      effort: request.effort,
      systemPrompt: request.system,
      title: request.title,
      cwd: request.cwd,
      // Only the listed (read-only) tools exist for the agent, and nothing else is ever approved.
      tools,
      allowedTools: tools,
      permissionMode: 'dontAsk',
      // Isolation: the user's own Claude Code settings, hooks, plugins and MCP servers do not apply.
      settingSources: [],
      mcpServers: {},
      strictMcpConfig: true,
      outputFormat: { type: 'json_schema', schema: request.schema },
      maxTurns: tools.length ? MAX_TURNS_WITH_TOOLS : MAX_TURNS_PLAIN,
      ...(request.resume ? { resume: request.resume } : {}),
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: `dev-cockpit/${APP_VERSION}` },
    };

    let contextTokens = 0;
    for await (const message of this.query({ prompt: request.prompt, options })) {
      if (message.type === 'assistant' && message.parent_tool_use_id === null) {
        const usage = message.message.usage;
        contextTokens =
          usage.input_tokens +
          (usage.cache_read_input_tokens ?? 0) +
          (usage.cache_creation_input_tokens ?? 0) +
          usage.output_tokens;
        continue;
      }
      if (message.type !== 'result') continue;

      if (message.subtype !== 'success') {
        throw new LlmError(message.errors.join('; ') || `Claude dừng: ${message.subtype}`);
      }
      if (message.is_error) throw new LlmError(message.result || 'Claude trả về lỗi');

      const usages = Object.values(message.modelUsage);
      const tokens = usages.reduce(
        (sum, usage) =>
          sum +
          usage.inputTokens +
          usage.outputTokens +
          usage.cacheReadInputTokens +
          usage.cacheCreationInputTokens,
        0,
      );
      const contextWindow = Math.max(0, ...usages.map((usage) => usage.contextWindow));
      return {
        output: message.structured_output ?? parseJson(message.result),
        sessionId: message.session_id,
        costUsd: message.total_cost_usd,
        tokens,
        durationMs: message.duration_ms,
        contextPercent: contextWindow ? Math.min(100, Math.round((contextTokens / contextWindow) * 100)) : 0,
        contextTokens,
        contextWindow,
      };
    }
    throw new LlmError('Claude kết thúc mà không trả kết quả');
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new LlmError('Claude không trả về JSON hợp lệ');
  }
}

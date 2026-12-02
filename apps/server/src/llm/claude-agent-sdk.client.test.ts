import type { query } from '@anthropic-ai/claude-agent-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaudeAgentSdkClient, INACTIVITY_TIMEOUT_MS, MAX_REQUEST_MS } from './claude-agent-sdk.client.js';
import { LlmError, LlmTimeoutError, type LlmRequest } from './llm-client.js';

afterEach(() => {
  vi.useRealTimers();
});

const MINUTE = 60_000;
const REQUEST: LlmRequest = {
  task: 'test.job',
  model: 'claude-haiku-5-5',
  effort: 'low',
  system: 'system',
  prompt: 'prompt',
  schema: { type: 'object' },
  title: 'TEST · Agent',
};

type Query = typeof query;
type Given = Parameters<Query>[0];

/** A `query` that says nothing; it ends only when the controller it was given is aborted. */
function silentQuery(seen: { options?: Given['options'] }): Query {
  return ((given: Given) => {
    seen.options = given.options;
    return {
      [Symbol.asyncIterator]: () => ({
        next: () =>
          new Promise<IteratorResult<never>>((resolve) => {
            given.options?.abortController?.signal.addEventListener('abort', () =>
              resolve({ done: true, value: undefined }),
            );
          }),
      }),
    };
  }) as unknown as Query;
}

const ASSISTANT = {
  type: 'assistant',
  parent_tool_use_id: null,
  message: { usage: { input_tokens: 10, output_tokens: 5 } },
};

const SUCCESS = {
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: '{"reply":"xin chào"}',
  structured_output: { reply: 'xin chào' },
  session_id: 'session-1',
  total_cost_usd: 0.01,
  duration_ms: 1200,
  modelUsage: {
    'claude-haiku-5-5': {
      inputTokens: 100,
      outputTokens: 20,
      cacheReadInputTokens: 0,
      cacheCreationInputTokens: 0,
      contextWindow: 200_000,
    },
  },
};

/** A `query` that sends a message every `everyMs`, `count` times (or for ever), then the result. */
function busyQuery(everyMs: number, count: number): Query {
  return ((given: Given) =>
    (async function* () {
      for (let sent = 0; sent < count && !given.options?.abortController?.signal.aborted; sent++) {
        await new Promise((resolve) => setTimeout(resolve, everyMs));
        yield ASSISTANT;
      }
      yield SUCCESS;
    })()) as unknown as Query;
}

const outcomeOf = (promise: Promise<unknown>) =>
  promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );

describe('ClaudeAgentSdkClient', () => {
  it('gives up after 10 minutes of silence, or 2 hours in all, by default', () => {
    expect(INACTIVITY_TIMEOUT_MS).toBe(10 * MINUTE);
    expect(MAX_REQUEST_MS).toBe(120 * MINUTE);
  });

  it('gives up on an agent that goes silent, and stops it', async () => {
    vi.useFakeTimers();
    const seen: { options?: Given['options'] } = {};
    const client = new ClaudeAgentSdkClient({ query: silentQuery(seen) });

    const outcome = outcomeOf(client.complete(REQUEST));
    await vi.advanceTimersByTimeAsync(INACTIVITY_TIMEOUT_MS - 1);
    expect(seen.options?.abortController?.signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const { error } = (await outcome) as { error: LlmError };
    expect(error).toBeInstanceOf(LlmTimeoutError);
    expect(error.message).toBe('Agent không phản hồi trong 10 phút');
    expect(seen.options?.abortController?.signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up even when the SDK ignores the abort and never ends', async () => {
    vi.useFakeTimers();
    const stuck = (() => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    })) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: stuck, inactivityMs: 5 * MINUTE });
    const outcome = outcomeOf(client.complete(REQUEST));
    await vi.advanceTimersByTimeAsync(5 * MINUTE);
    expect(((await outcome) as { error: LlmError }).error.message).toBe('Agent không phản hồi trong 5 phút');
  });

  it('keeps waiting while the agent is working: every message restarts the silence clock', async () => {
    vi.useFakeTimers();
    // 6 messages, 6 minutes apart: 36 minutes in all, never 10 minutes of silence.
    const client = new ClaudeAgentSdkClient({ query: busyQuery(6 * MINUTE, 6) });
    const outcome = outcomeOf(client.complete(REQUEST));
    await vi.advanceTimersByTimeAsync(36 * MINUTE);
    expect(await outcome).toMatchObject({ value: { output: { reply: 'xin chào' }, tokens: 120 } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks for streaming events, and one of them restarts the silence clock during a long generation', async () => {
    vi.useFakeTimers();
    const seen: { options?: Given['options'] } = {};
    // One long answer: no complete message for 24 minutes, only stream events every 8 minutes.
    const streaming = ((given: Given) => {
      seen.options = given.options;
      return (async function* () {
        for (let sent = 0; sent < 3; sent++) {
          await new Promise((resolve) => setTimeout(resolve, 8 * MINUTE));
          yield { type: 'stream_event', event: { type: 'content_block_delta' }, parent_tool_use_id: null };
        }
        yield SUCCESS;
      })();
    }) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: streaming });
    const outcome = outcomeOf(client.complete(REQUEST));
    await vi.advanceTimersByTimeAsync(24 * MINUTE);
    // Stream events are not messages with usage; they only count as a sign of life.
    expect(await outcome).toMatchObject({ value: { output: { reply: 'xin chào' }, tokens: 120 } });
    expect(seen.options?.includePartialMessages).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops an agent that is busy for ever at the hard cap, and says which limit fired', async () => {
    vi.useFakeTimers();
    const client = new ClaudeAgentSdkClient({ query: busyQuery(5 * MINUTE, Number.POSITIVE_INFINITY) });
    const outcome = outcomeOf(client.complete(REQUEST));
    await vi.advanceTimersByTimeAsync(MAX_REQUEST_MS);
    const { error } = (await outcome) as { error: LlmError };
    expect(error).toBeInstanceOf(LlmTimeoutError);
    expect(error.message).toBe('Agent chạy quá 2 giờ nên bị dừng');
    // The fake agent is still sleeping between two messages; it notices the abort and ends.
    await vi.runOnlyPendingTimersAsync();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns the answer and clears the timers when the agent answers in time', async () => {
    vi.useFakeTimers();
    const answering = (() =>
      (async function* () {
        yield SUCCESS;
      })()) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: answering });
    const result = await client.complete(REQUEST);
    expect(result).toMatchObject({ output: { reply: 'xin chào' }, sessionId: 'session-1', tokens: 120 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears the timers when the agent fails, and does not call that a timeout', async () => {
    vi.useFakeTimers();
    const failing = (() =>
      (async function* () {
        yield { ...SUCCESS, subtype: 'error_during_execution', errors: ['hết hạn mức'] };
      })()) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: failing });
    const error = await client.complete(REQUEST).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LlmError);
    expect(error).not.toBeInstanceOf(LlmTimeoutError);
    expect(vi.getTimerCount()).toBe(0);
  });
});

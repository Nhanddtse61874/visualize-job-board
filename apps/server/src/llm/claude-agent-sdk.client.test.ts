import type { query } from '@anthropic-ai/claude-agent-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaudeAgentSdkClient, REQUEST_TIMEOUT_MS } from './claude-agent-sdk.client.js';
import { LlmError, type LlmRequest } from './llm-client.js';

afterEach(() => {
  vi.useRealTimers();
});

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

/** A `query` that never answers; it ends only when the controller it was given is aborted. */
function hangingQuery(seen: { options?: Given['options'] }): Query {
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

describe('ClaudeAgentSdkClient', () => {
  it('waits 20 minutes by default', () => {
    expect(REQUEST_TIMEOUT_MS).toBe(20 * 60_000);
  });

  it('gives up on an agent that does not answer, and stops it', async () => {
    vi.useFakeTimers();
    const seen: { options?: Given['options'] } = {};
    const client = new ClaudeAgentSdkClient({ query: hangingQuery(seen) });

    const outcome = client.complete(REQUEST).then(
      () => null,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    expect(seen.options?.abortController?.signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    const error = await outcome;
    expect(error).toBeInstanceOf(LlmError);
    expect((error as LlmError).message).toBe('Agent không trả lời sau 20 phút');
    expect(seen.options?.abortController?.signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up even when the SDK ignores the abort and never ends', async () => {
    vi.useFakeTimers();
    const stuck = (() => ({
      [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }),
    })) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: stuck, timeoutMs: 5 * 60_000 });
    const outcome = client.complete(REQUEST).then(
      () => null,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(((await outcome) as LlmError).message).toBe('Agent không trả lời sau 5 phút');
  });

  it('returns the answer and clears the timer when the agent answers in time', async () => {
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

  it('clears the timer when the agent fails', async () => {
    vi.useFakeTimers();
    const failing = (() =>
      (async function* () {
        yield { ...SUCCESS, subtype: 'error_during_execution', errors: ['hết hạn mức'] };
      })()) as unknown as Query;
    const client = new ClaudeAgentSdkClient({ query: failing });
    await expect(client.complete(REQUEST)).rejects.toThrow('hết hạn mức');
    expect(vi.getTimerCount()).toBe(0);
  });
});

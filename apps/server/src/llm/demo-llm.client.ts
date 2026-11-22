import { LlmError, type LlmClient, type LlmRequest, type LlmResult } from './llm-client.js';

export type DemoAnswer = (request: LlmRequest) => {
  output: unknown;
  costUsd?: number;
  tokens?: number;
  durationMs?: number;
  contextPercent?: number;
  sessionId?: string;
  contextTokens?: number;
  contextWindow?: number;
};

/**
 * Answers from canned responses instead of calling Claude. Used in demo mode, where modules
 * register the answer the design shows for each task, and in tests.
 */
export class DemoLlmClient implements LlmClient {
  private readonly answers = new Map<string, DemoAnswer>();
  readonly requests: LlmRequest[] = [];

  register(task: string, answer: DemoAnswer): void {
    this.answers.set(task, answer);
  }

  async complete(request: LlmRequest): Promise<LlmResult> {
    this.requests.push(request);
    const answer = this.answers.get(request.task);
    if (!answer) throw new LlmError(`Không có dữ liệu mẫu cho ${request.task}`);
    const result = answer(request);
    return {
      output: result.output,
      sessionId: result.sessionId ?? null,
      costUsd: result.costUsd ?? 0,
      tokens: result.tokens ?? 0,
      durationMs: result.durationMs ?? 0,
      contextPercent: result.contextPercent ?? 0,
      contextTokens: result.contextTokens,
      contextWindow: result.contextWindow,
    };
  }
}

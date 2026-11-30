import type { DemoLlmClient } from '../../llm/demo-llm.client.js';

/**
 * Demo mode: a read-only agent given work from "Giao cho agent" answers with a sample, and agents
 * of a team pretend to open their session (no terminal is opened).
 */
export function seedDemoAssign(llm: DemoLlmClient): void {
  llm.register('assign.run', () => ({
    output: {
      reply:
        'Đã đọc việc được giao. Đây là câu trả lời mẫu của chế độ demo; với dữ liệu thật, agent đọc thư mục logs và trả kết quả ở đây.',
    },
    durationMs: 9_000,
    tokens: 6_200,
    costUsd: 0.01,
    contextPercent: 3,
  }));
}

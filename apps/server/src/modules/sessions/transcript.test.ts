import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTempHome } from '../../test/temp-home.js';
import { estimateCostUsd } from './pricing.js';
import { parseTranscript, readTranscript } from './transcript.js';

const temp = makeTempHome();
afterEach(() => temp.cleanup());

const SESSION = '11111111-2222-4333-8444-555555555555';
const base = {
  sessionId: SESSION,
  cwd: 'E:/work/gameboard-api',
  gitBranch: 'feature/PROJ-142',
  isSidechain: false,
};
const usage = (input: number, output: number, cacheRead = 0, cacheWrite = 0) => ({
  input_tokens: input,
  output_tokens: output,
  cache_read_input_tokens: cacheRead,
  cache_creation_input_tokens: cacheWrite,
});

const user = (minute: number, content: unknown, extra: object = {}) => ({
  ...base,
  type: 'user',
  timestamp: new Date(Date.UTC(2026, 10, 20, 3, minute)).toISOString(),
  message: { role: 'user', content },
  ...extra,
});
const assistant = (
  minute: number,
  id: string,
  content: unknown[],
  stop: string | null,
  tokens: object,
  extra = {},
) => ({
  ...base,
  type: 'assistant',
  timestamp: new Date(Date.UTC(2026, 10, 20, 3, minute)).toISOString(),
  message: { id, role: 'assistant', model: 'claude-sonnet-5-5', content, stop_reason: stop, usage: tokens },
  ...extra,
});

const toJsonl = (lines: unknown[]): string => lines.map((line) => JSON.stringify(line)).join('\n') + '\n';

/** A finished turn: prompt → tool call → answer. One API answer spans two lines with the same id. */
const finished = [
  { type: 'session-owner', sessionId: SESSION },
  { type: 'custom-title', customTitle: 'PROJ-142 · Develop', sessionId: SESSION },
  { type: 'ai-title', aiTitle: 'Refactor lobby handlers', sessionId: SESSION },
  user(0, [{ type: 'text', text: 'Nhận bàn giao: design.md' }]),
  user(0, 'Caveat: meta line', { isMeta: true }),
  user(0, '<command-name>/model</command-name>'),
  assistant(
    1,
    'msg_1',
    [{ type: 'thinking', thinking: 'hidden' }],
    'tool_use',
    usage(1000, 50, 20_000, 4000),
  ),
  assistant(
    1,
    'msg_1',
    [
      {
        type: 'tool_use',
        id: 'toolu_1',
        name: 'Write',
        input: { file_path: 'E:\\work\\gameboard-api\\.planning\\PROJ-142\\notes.md', content: 'x' },
      },
    ],
    'tool_use',
    usage(1000, 50, 20_000, 4000),
  ),
  user(2, [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'ok' }]),
  assistant(2, 'msg_side', [{ type: 'text', text: 'subagent chatter' }], 'end_turn', usage(9, 9), {
    isSidechain: true,
  }),
  assistant(
    3,
    'msg_2',
    [
      {
        type: 'tool_use',
        id: 'toolu_2',
        name: 'Bash',
        input: { command: 'npm   test', description: 'Run tests' },
      },
    ],
    'tool_use',
    usage(2000, 100, 30_000, 0),
  ),
  user(4, [{ type: 'tool_result', tool_use_id: 'toolu_2', content: 'pass' }]),
  assistant(
    5,
    'msg_3',
    [{ type: 'text', text: 'Đã xong, mở PR #221.' }],
    'end_turn',
    usage(3000, 200, 40_000, 0),
  ),
  'this line is not JSON',
];

describe('parseTranscript', () => {
  it('reads title, model, folder, branch and the time span', () => {
    const summary = parseTranscript(toJsonl(finished));
    expect(summary).toMatchObject({
      title: 'PROJ-142 · Develop',
      aiTitle: 'Refactor lobby handlers',
      model: 'claude-sonnet-5-5',
      cwd: 'E:/work/gameboard-api',
      branch: 'feature/PROJ-142',
      open: false,
    });
    expect(summary.usage.durationMs).toBe(5 * 60_000);
    expect(summary.written).toEqual(['E:\\work\\gameboard-api\\.planning\\PROJ-142\\notes.md']);
  });

  it('turns the conversation into chat bubbles: input, tools, and the outcome of a finished turn', () => {
    expect(parseTranscript(toJsonl(finished)).messages).toEqual([
      { kind: 'from', text: 'Nhận bàn giao: design.md' },
      { kind: 'tool', text: 'Write E:\\work\\gameboard-api\\.planning\\PROJ-142\\notes.md' },
      { kind: 'tool', text: 'Bash npm test' },
      { kind: 'result', text: 'Đã xong, mở PR #221.' },
    ]);
  });

  it('counts each API answer once and estimates the cost from the price table', () => {
    const { usage: total } = parseTranscript(toJsonl(finished));
    // msg_1 (twice in the file) + msg_2 + msg_3; the sidechain line is not part of the session.
    expect(total.tokens).toBe(25_050 + 32_100 + 43_200);
    const expected =
      estimateCostUsd('sonnet', { input: 1000, output: 50, cacheRead: 20_000, cacheWrite: 4000 }) +
      estimateCostUsd('sonnet', { input: 2000, output: 100, cacheRead: 30_000, cacheWrite: 0 }) +
      estimateCostUsd('sonnet', { input: 3000, output: 200, cacheRead: 40_000, cacheWrite: 0 });
    expect(total.costUsd).toBeCloseTo(expected, 4);
    // Last request: 3000 + 40000 input-side tokens of a 1M window.
    expect(total.contextPercent).toBe(4);
  });

  it('uses the context window the transcript states', () => {
    const lines = [
      ...finished,
      {
        type: 'cost-state',
        sessionId: SESSION,
        modelUsage: { 'claude-sonnet-5-5': { contextWindow: 200_000 } },
      },
    ];
    expect(parseTranscript(toJsonl(lines)).usage.contextPercent).toBe(22);
  });

  it('knows a turn that has not ended and shows API errors as errors', () => {
    const running = parseTranscript(toJsonl(finished.slice(0, 9)));
    expect(running.open).toBe(true);
    expect(running.messages.some((message) => message.kind === 'result')).toBe(false);

    const failed = parseTranscript(
      toJsonl([
        user(0, 'làm tiếp'),
        assistant(
          1,
          'err',
          [{ type: 'text', text: 'API Error: Rate limit reached' }],
          'stop_sequence',
          usage(0, 0),
          {
            isApiErrorMessage: true,
          },
        ),
      ]),
    );
    expect(failed.messages).toEqual([
      { kind: 'from', text: 'làm tiếp' },
      { kind: 'error', text: 'API Error: Rate limit reached' },
    ]);
  });

  it('bounds what it keeps: long texts are cut and only the latest messages stay', () => {
    const lines: unknown[] = [user(0, 'x'.repeat(10_000))];
    for (let index = 0; index < 300; index++) {
      lines.push(
        assistant(1, `m${index}`, [{ type: 'text', text: `answer ${index}` }], 'end_turn', usage(1, 1)),
      );
    }
    const { messages } = parseTranscript(toJsonl(lines));
    expect(messages).toHaveLength(201);
    expect(messages[0]?.kind).toBe('from');
    expect(messages[0]?.text).toHaveLength(4000);
    expect(messages.at(-1)).toEqual({ kind: 'result', text: 'answer 299' });
  });

  it('survives a file that is not a transcript', () => {
    const summary = parseTranscript('{"type":"user"}\n[1,2]\nnull\n{{{\n');
    expect(summary.messages).toEqual([]);
    expect(summary.startedAt).toBeNull();
    expect(summary.usage).toEqual({ tokens: 0, costUsd: 0, contextPercent: 0, durationMs: 0 });
  });
});

describe('readTranscript', () => {
  it('reads a file from disk', () => {
    const dir = path.join(temp.create(), 'projects', 'p');
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${SESSION}.jsonl`);
    writeFileSync(file, toJsonl(finished));
    expect(readTranscript(file).title).toBe('PROJ-142 · Develop');
  });
});

describe('estimateCostUsd', () => {
  it('prices per million tokens by model family, cache reads at 10% and cache writes at 125% of input', () => {
    const million = { input: 1_000_000, output: 1_000_000, cacheRead: 1_000_000, cacheWrite: 1_000_000 };
    expect(estimateCostUsd('claude-fable-5-2', million)).toBeCloseTo(8 + 40 + 0.8 + 10);
    expect(estimateCostUsd('claude-opus-5-5', million)).toBeCloseTo(4 + 20 + 0.4 + 5);
    expect(estimateCostUsd('claude-sonnet-5-5', million)).toBeCloseTo(2 + 10 + 0.2 + 2.5);
    expect(estimateCostUsd('claude-haiku-5-5', million)).toBeCloseTo(0.1 + 0.5 + 0.01 + 0.125);
    expect(estimateCostUsd('something-else', million)).toBe(0);
    expect(estimateCostUsd(null, million)).toBe(0);
  });
});

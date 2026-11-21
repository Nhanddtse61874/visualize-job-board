import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import type { SessionChatMessage, SessionUsage } from '@dev-cockpit/shared';
import { estimateCostUsd } from './pricing.js';

/**
 * Reader for Claude Code session transcripts (`~/.claude/projects/<project>/<session id>.jsonl`).
 * One JSON object per line. The lines this reader uses:
 * - `{ type: 'user' | 'assistant', message: { role, content, model, id, usage, stop_reason }, timestamp, cwd,
 *   gitBranch, isSidechain, isMeta, isApiErrorMessage }` — `content` is a string or a list of blocks
 *   (`text`, `thinking`, `tool_use`, `tool_result`, …). One API answer is written as several lines that
 *   share `message.id` and its `usage`, so usage is counted once per id.
 * - `{ type: 'custom-title', customTitle }` and `{ type: 'ai-title', aiTitle }`.
 * - `{ type: 'cost-state', modelUsage: { <model>: { contextWindow? } } }`.
 * Every other line type is ignored. A transcript is untrusted input: nothing in it is executed,
 * sizes are bounded, and text is only ever shown as text.
 */

/** Context window assumed when the transcript does not state one. */
export const DEFAULT_CONTEXT_WINDOW = 1_000_000;
/** Only the last part of a very large transcript is read. */
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_MESSAGES = 200;
const MAX_TEXT = 4000;
const MAX_TOOL_TEXT = 240;
const MAX_TITLE = 200;
const MAX_WRITTEN = 200;

export interface TranscriptSummary {
  /** Custom title of the session (`--name`, `/rename`). */
  title: string | null;
  /** Title Claude Code generated on its own. */
  aiTitle: string | null;
  model: string | null;
  cwd: string | null;
  branch: string | null;
  /** ISO timestamps of the first and last message. */
  startedAt: string | null;
  lastAt: string | null;
  usage: SessionUsage;
  /** The last turn has not ended: the session is still working (or was interrupted). */
  open: boolean;
  /** Chat view: the first prompt, then the most recent messages. */
  messages: SessionChatMessage[];
  /** Paths of files written with the Write / Edit tools. */
  written: string[];
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
const TOOL_ARGUMENTS = [
  'file_path',
  'notebook_path',
  'path',
  'command',
  'pattern',
  'url',
  'query',
  'skill',
  'description',
];
/** Text Claude Code injects into the conversation on the user's behalf; not something the user typed. */
const INJECTED = /^\s*<(command-|local-command-|system-reminder|task-notification)/;

function describeTool(name: string, input: unknown): string {
  if (!isObject(input)) return name;
  for (const key of TOOL_ARGUMENTS) {
    const value = text(input[key]);
    if (value) return clip(`${name} ${value.replace(/\s+/g, ' ')}`, MAX_TOOL_TEXT);
  }
  return name;
}

/** Reads the file, or only its tail when it is larger than the cap (the cut first line is dropped). */
function readText(file: string): string {
  const handle = openSync(file, 'r');
  try {
    const size = fstatSync(handle).size;
    const length = Math.min(size, MAX_BYTES);
    const buffer = Buffer.alloc(length);
    readSync(handle, buffer, 0, length, size - length);
    const content = buffer.toString('utf8');
    return size > length ? content.slice(content.indexOf('\n') + 1) : content;
  } finally {
    closeSync(handle);
  }
}

interface MessageUsage {
  model: string | null;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export function parseTranscript(content: string): TranscriptSummary {
  let title: string | null = null;
  let aiTitle: string | null = null;
  let model: string | null = null;
  let cwd: string | null = null;
  let branch: string | null = null;
  let startedAt: string | null = null;
  let lastAt: string | null = null;
  let open = false;
  let contextWindow = DEFAULT_CONTEXT_WINDOW;
  let lastRequestTokens = 0;
  let first: SessionChatMessage | null = null;
  const recent: SessionChatMessage[] = [];
  const usageById = new Map<string, MessageUsage>();
  const windows = new Map<string, number>();
  const written = new Set<string>();
  let anonymous = 0;

  const push = (message: SessionChatMessage): void => {
    const bounded = { kind: message.kind, text: clip(message.text, MAX_TEXT) };
    if (!first && bounded.kind === 'user') {
      first = { kind: 'from', text: bounded.text };
      return;
    }
    recent.push(bounded);
    if (recent.length > MAX_MESSAGES) recent.shift();
  };

  for (const line of content.split('\n')) {
    if (!line.trim()) continue;
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isObject(entry)) continue;

    if (entry.type === 'custom-title') {
      const value = text(entry.customTitle);
      if (value) title = clip(value, MAX_TITLE);
      continue;
    }
    if (entry.type === 'ai-title') {
      const value = text(entry.aiTitle);
      if (value) aiTitle = clip(value, MAX_TITLE);
      continue;
    }
    if (entry.type === 'cost-state' && isObject(entry.modelUsage)) {
      for (const [name, usage] of Object.entries(entry.modelUsage)) {
        const size = isObject(usage) ? count(usage.contextWindow) : 0;
        if (size) windows.set(name, size);
      }
      continue;
    }
    if ((entry.type !== 'user' && entry.type !== 'assistant') || entry.isSidechain === true) continue;
    const message = entry.message;
    if (!isObject(message)) continue;

    const timestamp = text(entry.timestamp);
    if (timestamp && !Number.isNaN(Date.parse(timestamp))) {
      startedAt ??= timestamp;
      lastAt = timestamp;
    }
    cwd ??= text(entry.cwd);
    branch = text(entry.gitBranch) ?? branch;
    const blocks = Array.isArray(message.content) ? message.content.filter(isObject) : [];

    if (entry.type === 'user') {
      if (blocks.some((block) => block.type === 'tool_result')) open = true;
      if (entry.isMeta === true) continue;
      const typed =
        typeof message.content === 'string'
          ? message.content
          : blocks
              .filter((block) => block.type === 'text')
              .map((block) => text(block.text) ?? '')
              .join('\n');
      if (!typed.trim() || INJECTED.test(typed)) continue;
      open = true;
      push({ kind: 'user', text: typed.trim() });
      continue;
    }

    const messageModel = text(message.model);
    if (messageModel && messageModel !== '<synthetic>') model = messageModel;
    if (isObject(message.usage)) {
      const usage = message.usage;
      const entryUsage: MessageUsage = {
        model: messageModel,
        input: count(usage.input_tokens),
        output: count(usage.output_tokens),
        cacheRead: count(usage.cache_read_input_tokens),
        cacheWrite: count(usage.cache_creation_input_tokens),
      };
      usageById.set(text(message.id) ?? `#${anonymous++}`, entryUsage);
      const request = entryUsage.input + entryUsage.cacheRead + entryUsage.cacheWrite;
      if (request > 0) lastRequestTokens = request;
    }
    if (message.stop_reason === 'tool_use') open = true;
    else if (typeof message.stop_reason === 'string') open = false;

    const isError = entry.isApiErrorMessage === true;
    for (const block of blocks) {
      if (block.type === 'text') {
        const value = text(block.text)?.trim();
        if (value) push({ kind: isError ? 'error' : 'assistant', text: value });
      } else if (block.type === 'tool_use') {
        const name = text(block.name) ?? 'tool';
        push({ kind: 'tool', text: describeTool(name, block.input) });
        const target = isObject(block.input)
          ? (text(block.input.file_path) ?? text(block.input.notebook_path))
          : null;
        if (target && WRITE_TOOLS.has(name) && written.size < MAX_WRITTEN) written.add(clip(target, 1024));
      }
    }
  }

  let tokens = 0;
  let costUsd = 0;
  for (const usage of usageById.values()) {
    tokens += usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
    costUsd += estimateCostUsd(usage.model, usage);
  }
  if (model && windows.has(model)) contextWindow = windows.get(model) ?? contextWindow;

  // The last answer of a finished turn is the outcome of the session so far.
  if (!open) {
    for (let index = recent.length - 1; index >= 0; index--) {
      const candidate = recent[index];
      if (candidate?.kind === 'assistant') {
        recent[index] = { kind: 'result', text: candidate.text };
        break;
      }
      if (candidate?.kind === 'user' || candidate?.kind === 'error') break;
    }
  }

  return {
    title,
    aiTitle,
    model,
    cwd,
    branch,
    startedAt,
    lastAt,
    usage: {
      tokens,
      costUsd: Math.round(costUsd * 10_000) / 10_000,
      contextPercent: Math.min(100, Math.round((lastRequestTokens / contextWindow) * 100)),
      durationMs: startedAt && lastAt ? Math.max(0, Date.parse(lastAt) - Date.parse(startedAt)) : 0,
    },
    open,
    messages: first ? [first, ...recent] : recent,
    written: [...written],
  };
}

/** Reads and summarises a transcript file. Throws when the file cannot be read. */
export function readTranscript(file: string): TranscriptSummary {
  return parseTranscript(readText(file));
}

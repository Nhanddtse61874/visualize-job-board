import path from 'node:path';
import {
  LOG_CATEGORY_IDS,
  LOG_FOLDER_NAMES,
  type GradePhase,
  type GradeSource,
  type GradeSourceType,
  type GradeSources,
  type LogCategoryId,
  type Period,
} from '@dev-cockpit/shared';
import type { LogsService } from '../logs/logs.service.js';
import type { StepInput } from './grade.repo.js';

/** Log categories behind each tab of "+ Thêm từ nguồn". */
export const SOURCE_CATEGORIES: Record<GradeSourceType, LogCategoryId[]> = {
  plan: ['plan'],
  log: ['meeting', 'sharing', 'oneonone'],
  note: ['note'],
};

const TEXT_EXTENSIONS = new Set(['.md', '.txt', '.vtt']);
const MAX_STEPS = 40;
const MAX_STEP_CHARS = 300;

const PHASES: [RegExp, GradePhase, string][] = [
  [/^plan\b/i, 'P', 'Plan'],
  [/^do\b/i, 'D', 'Do'],
  [/^check\b/i, 'C', 'Check'],
  [/^act\b/i, 'A', 'Act'],
];

const HEADING = /^#{1,6}\s+(.+?)\s*#*\s*$/;
const TOP_LEVEL_ITEM = /^(?:[-*+]|\d+[.)])\s+(.*)$/;

export interface ParsedPlan {
  /** The first-level heading of the file. */
  name: string | null;
  steps: StepInput[];
}

/** "- [x] Viết checklist _(đang làm)_" → "Viết checklist" */
function itemText(raw: string): string {
  return raw
    .replace(/^\[[ xX]\]\s*/, '')
    .replace(/\s*_\((?:đang làm)\)_\s*$/, '')
    .trim()
    .slice(0, MAX_STEP_CHARS);
}

export function titleOf(markdown: string): string | null {
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^#\s+(.+?)\s*$/);
    if (match?.[1]) return match[1].slice(0, 200);
  }
  return null;
}

/**
 * Takes the steps of an action from a plan file: the items under the Plan / Do / Check / Act
 * headings, each cited as `<file> › <phase> › mục <n>`. A file without those headings gives its
 * list items as plain steps under the heading they stand in.
 */
export function parsePlan(fileName: string, markdown: string): ParsedPlan {
  const pdca: StepInput[] = [];
  const plain: StepInput[] = [];
  let heading: string | null = null;
  let phase: [GradePhase, string] | null = null;
  let count = 0;

  for (const line of markdown.split(/\r?\n/)) {
    const head = line.match(HEADING);
    if (head?.[1]) {
      heading = head[1].trim();
      const found = PHASES.find(([pattern]) => pattern.test(heading ?? ''));
      phase = found ? [found[1], found[2]] : null;
      count = 0;
      continue;
    }
    const item = line.match(TOP_LEVEL_ITEM);
    const text = item?.[1] ? itemText(item[1]) : '';
    if (!text || /^_.*_$/.test(text)) continue;
    count++;
    if (phase) {
      pdca.push({ phase: phase[0], text, cite: `${fileName} › ${phase[1]} › mục ${count}` });
    } else {
      const where = heading ? `${heading.slice(0, 80)} › mục ${count}` : `mục ${count}`;
      plain.push({ phase: '•', text, cite: `${fileName} › ${where}` });
    }
  }
  return { name: titleOf(markdown), steps: (pdca.length ? pdca : plain).slice(0, MAX_STEPS) };
}

/** "meeting_lookback-sprint-22_20261106.md" → "Lookback sprint 22" */
export function describeFile(name: string): string {
  const base = path.basename(name, path.extname(name));
  const prefixes = Object.values(LOG_FOLDER_NAMES).map((prefix) => `${prefix}_`);
  const prefix = prefixes.find((candidate) => base.startsWith(candidate)) ?? '';
  const text = base
    .slice(prefix.length)
    .replace(/_\d{8}$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : name;
}

export const isTextFile = (name: string): boolean => TEXT_EXTENSIONS.has(path.extname(name).toLowerCase());

/** Finds the real files of the logs folder that can become actions, and reads them. */
export class GradeSourceReader {
  constructor(private readonly logs: LogsService) {}

  /** Category of a log file by its name; null when no such file exists. */
  locate(name: string): LogCategoryId | null {
    for (const category of LOG_CATEGORY_IDS) {
      if (this.logs.list(category).some((file) => file.name === name)) return category;
    }
    return null;
  }

  /** Names of every file in the logs folder. */
  known(): Set<string> {
    return new Set(LOG_CATEGORY_IDS.flatMap((category) => this.logs.list(category).map((file) => file.name)));
  }

  /** Category of `src` when it is a source of the given type. */
  categoryOf(type: GradeSourceType, src: string): LogCategoryId | null {
    const category = this.locate(src);
    return category && SOURCE_CATEGORIES[type].includes(category) && isTextFile(src) ? category : null;
  }

  /** Text files of the period, by type; files without a date in their name belong to every period. */
  list(period: Period): GradeSources {
    const out: GradeSources = { plan: [], log: [], note: [] };
    for (const type of Object.keys(SOURCE_CATEGORIES) as GradeSourceType[]) {
      for (const category of SOURCE_CATEGORIES[type]) {
        for (const file of this.logs.list(category)) {
          if (file.summary || !isTextFile(file.name)) continue;
          if (file.date && (file.date < period.from || file.date > period.to)) continue;
          out[type].push(this.describe(type, category, file.name));
        }
      }
    }
    return out;
  }

  private describe(type: GradeSourceType, category: LogCategoryId, name: string): GradeSource {
    const isMarkdown = path.extname(name).toLowerCase() === '.md';
    if (type === 'plan') {
      const plan = parsePlan(name, this.logs.read(category, name));
      return { src: name, name: plan.name ?? describeFile(name), steps: plan.steps.length };
    }
    const title = isMarkdown ? titleOf(this.logs.read(category, name)) : null;
    return { src: name, name: title ?? describeFile(name), steps: null };
  }
}

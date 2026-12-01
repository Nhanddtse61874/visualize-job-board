import { randomUUID } from 'node:crypto';
import {
  FRAME_EMPTY_TEXT,
  FRAME_SECTIONS,
  PDCA_PHASES,
  PHASE_NAMES,
  PLAN_ITEM_MAX_CHARS,
  PLAN_TEMPLATES,
  frameLines,
  planLines,
  shortText,
  slugify,
  type Pdca,
  type PdcaPhase,
  type PlanFields,
  type PlanTemplate,
  type TaskStatus,
} from '@dev-cockpit/shared';
import type { PlanSnapshot } from './tasks-plan.store.js';

/** Why "Nhập .md" refuses a file. */
export const IMPORT_EMPTY =
  'File không có nội dung plan: cần ít nhất một mục khung (vd. “## Vấn đề”) hoặc một dòng việc (vd. “- [ ] …”).';
export const IMPORT_SAME = 'Plan trong file giống plan hiện tại, không có gì để nhập';

/**
 * Bounds on what one file can bring in. They are what the app itself lets a plan hold (a proposal row is
 * up to 3.000 characters, a frame section up to 5.000), so whatever "Xuất .md" writes can be read back.
 * A file over them is refused, never cut.
 */
export const MAX_ITEMS_PER_PHASE = 1000;
export const MAX_ITEM_CHARS = PLAN_ITEM_MAX_CHARS;
export const MAX_FRAME_CHARS = 5000;
const MAX_CYCLE = 999;

export interface ImportedItem {
  text: string;
  st: TaskStatus;
}

export interface ImportedSection {
  template: PlanTemplate;
  key: string;
  /** One idea per entry; empty when the file says the section has no content yet. */
  lines: string[];
  /**
   * The same lines as the file has them (trimmed, markers kept). That is what is stored: the screen strips
   * a marker once when it reads them, so an idea that itself starts with one ("- + 20%") keeps it.
   */
  raw: string[];
}

/** What a markdown file says about a plan; whatever it does not say is null. */
export interface ImportedPlan {
  template: PlanTemplate | null;
  cycle: number | null;
  phase: PdcaPhase | null;
  sections: ImportedSection[];
  /** null when the file has neither a Plan/Do/Check/Act heading nor a task line. */
  pdca: Record<PdcaPhase, ImportedItem[]> | null;
}

/** `Mục đích (Why)` → `muc dich why`: accents, case and punctuation do not matter. */
const fold = (text: string): string => slugify(text).replaceAll('-', ' ');

/** A frame section by its label, its label without the part in brackets, or its key. */
const FRAME_BY_NAME = new Map<string, { template: PlanTemplate; key: string }>();
for (const template of PLAN_TEMPLATES) {
  for (const section of FRAME_SECTIONS[template]) {
    const target = { template, key: section.key };
    for (const name of [section.label, section.label.replace(/\s*\(.*\)\s*$/, ''), section.key]) {
      FRAME_BY_NAME.set(fold(name), target);
    }
  }
}
/** "Plan", "Lập kế hoạch", "Plan (Lập kế hoạch)", … */
const PHASE_BY_NAME = new Map<string, PdcaPhase>();
for (const phase of PDCA_PHASES) {
  const { name, vn } = PHASE_NAMES[phase];
  for (const text of [name, vn, `${name} (${vn})`]) PHASE_BY_NAME.set(fold(text), phase);
}
const PHASE_WORD: Record<string, PdcaPhase> = { plan: 'P', do: 'D', check: 'C', act: 'A' };
const SKIPPED = /^(nhat ky|lich su phien ban)$/;
/** Only a heading at the very start of a line counts; an indented one belongs to a list item. */
const HEADING = /^(#{1,6})\s+(.+)$/;
/** The start of a fenced code block: everything up to the closing fence is ignored. */
const FENCE = /^\s*(`{3,}|~{3,})/;
/** A task line, matched on the trimmed line: "- [x] text", "* text", "1. text". */
const ITEM = /^(?:[-*+•]|\d{1,3}[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/;
/** The mark "Xuất .md" puts after the text of an item in progress, and nothing else counts as one. */
const ACTIVE_MARK = ' _(đang làm)_';
/** The header line "Xuất .md" writes, matched from its end so a group name cannot pose as a field. */
const HEADER =
  /^>.*· Template: (Purpose|Problem)-driven \+ PDCA · Chu kỳ (\d+) · Pha: (Plan|Do|Check|Act) · Hạn: [^·]*· Phiên bản v\d+$/;

type Place =
  | { kind: 'loose' }
  | { kind: 'skip'; level: number }
  | { kind: 'frame'; id: string; level: number }
  | { kind: 'phase'; phase: PdcaPhase; level: number };

/**
 * Reads a plan written as markdown: what "Xuất .md" writes, or any file with frame headings and task
 * lines. Task lines outside a Plan/Do/Check/Act heading go to Plan; a level-1 heading is the title;
 * a heading deeper than the section it sits in stays in that section; fenced code is ignored;
 * "Nhật ký" and "Lịch sử phiên bản" are records of the app and are not read. Nothing is cut: see
 * `importLimitError` for what a file may hold.
 */
export function parsePlanMarkdown(markdown: string): ImportedPlan {
  const result: ImportedPlan = { template: null, cycle: null, phase: null, sections: [], pdca: null };
  const sections = new Map<string, ImportedSection>();
  const phases: Record<PdcaPhase, ImportedItem[]> = { P: [], D: [], C: [], A: [] };
  const loose: ImportedItem[] = [];
  let sawPhase = false;
  let place: Place = { kind: 'loose' };
  /** The header is the first `>` line before any `##` heading; every other `>` line is content. */
  let headerOpen = true;
  let fence: string | null = null;
  const setCycle = (value: number): void => {
    result.cycle = Math.min(MAX_CYCLE, Math.max(1, value));
  };
  const readCycle = (folded: string): void => {
    const found = folded.match(/\bchu ky (\d+)\b/);
    if (found) setCycle(Number(found[1]));
  };
  const readHeader = (line: string): void => {
    const exact = line.match(HEADER);
    if (exact) {
      result.template = exact[1] === 'Purpose' ? 'purpose' : 'problem';
      setCycle(Number(exact[2]));
      result.phase = PHASE_WORD[(exact[3] ?? '').toLowerCase()] ?? null;
      return;
    }
    // A header written by hand: its fields are separated by "·", each one read whole.
    for (const field of line.split('·')) {
      const folded = fold(field);
      const template = folded.match(/^template (purpose|problem) driven\b/)?.[1];
      if (template === 'purpose' || template === 'problem') result.template = template;
      const cycle = folded.match(/^chu ky (\d+)$/)?.[1];
      if (cycle) setCycle(Number(cycle));
      const phase = folded.match(/^pha (plan|do|check|act)$/)?.[1];
      if (phase) result.phase = PHASE_WORD[phase] ?? null;
    }
  };

  for (const raw of markdown
    .replace(/^\uFEFF/, '')
    .normalize('NFC')
    .split(/\r?\n/)) {
    let line = raw.trimEnd();
    const mark = line.match(FENCE)?.[1];
    if (fence) {
      if (mark && mark[0] === fence[0] && mark.length >= fence.length) fence = null;
      continue;
    }
    if (mark) {
      fence = mark;
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      const level = (heading[1] ?? '#').length;
      const name = fold(heading[2] ?? '');
      if (level >= 2) headerOpen = false;
      if (/^pdca\b/.test(name)) readCycle(name);
      const frame = FRAME_BY_NAME.get(name);
      const phase = PHASE_BY_NAME.get(name);
      if (level === 1) place = { kind: 'loose' };
      else if (frame) {
        const id = `${frame.template}:${frame.key}`;
        if (!sections.has(id)) sections.set(id, { ...frame, lines: [], raw: [] });
        place = { kind: 'frame', id, level };
      } else if (phase) {
        sawPhase = true;
        place = { kind: 'phase', phase, level };
      } else if (SKIPPED.test(name)) place = { kind: 'skip', level };
      else if (place.kind === 'loose' || level <= place.level) place = { kind: 'loose' };
      // else: a heading inside a section (deeper than the section's own) belongs to that section.
      continue;
    }
    if (line.startsWith('>')) {
      if (headerOpen) {
        headerOpen = false;
        readHeader(line);
        continue;
      }
      // A quotation is content like any other line.
      line = line.replace(/^>\s?/, '');
    }
    if (place.kind === 'skip') continue;
    const text = line.trim();
    if (place.kind === 'frame') {
      if (text && text !== FRAME_EMPTY_TEXT) sections.get(place.id)?.raw.push(text);
      continue;
    }
    const item = text.match(ITEM);
    if (!item) continue;
    let content = item[2] ?? '';
    let st: TaskStatus = item[1] && item[1] !== ' ' ? 'done' : 'todo';
    // A finished item keeps its text whatever it ends with.
    if (st !== 'done' && content.endsWith(ACTIVE_MARK)) {
      content = content.slice(0, -ACTIVE_MARK.length);
      st = 'active';
    }
    content = content.trim();
    if (!content) continue;
    (place.kind === 'phase' ? phases[place.phase] : loose).push({ text: content, st });
  }

  for (const section of sections.values()) {
    const lines = planLines(section.raw.join('\n'));
    result.sections.push({ ...section, lines, raw: lines.length ? section.raw : [] });
  }
  if (sawPhase || loose.length) {
    result.pdca = { P: [...phases.P, ...loose], D: phases.D, C: phases.C, A: phases.A };
  }
  if (!result.template) {
    const templates = new Set(result.sections.map((section) => section.template));
    if (templates.size === 1) result.template = [...templates][0] ?? null;
  }
  return result;
}

/** Why a file is too big to bring in, or null: the app holds no more than this, so it never cuts. */
export function importLimitError(imported: ImportedPlan): string | null {
  for (const section of imported.sections) {
    const chars = section.lines.join('\n').length;
    if (chars > MAX_FRAME_CHARS) {
      const label = FRAME_SECTIONS[section.template].find(
        (candidate) => candidate.key === section.key,
      )?.label;
      return `Mục khung “${label ?? section.key}” dài hơn ${MAX_FRAME_CHARS.toLocaleString('vi-VN')} ký tự nên file không được nhập. Rút gọn mục này rồi thử lại.`;
    }
  }
  if (!imported.pdca) return null;
  for (const phase of PDCA_PHASES) {
    const items = imported.pdca[phase];
    if (items.length > MAX_ITEMS_PER_PHASE) {
      return `Pha ${PHASE_NAMES[phase].name} có hơn ${MAX_ITEMS_PER_PHASE.toLocaleString('vi-VN')} mục nên file không được nhập. Chia bớt mục rồi thử lại.`;
    }
    const long = items.find((item) => item.text.length > MAX_ITEM_CHARS);
    if (long) {
      return `Có mục dài hơn ${MAX_ITEM_CHARS.toLocaleString('vi-VN')} ký tự (“${shortText(long.text, 40)}”) nên file không được nhập. Rút gọn mục này rồi thử lại.`;
    }
  }
  return null;
}

/** The frame after an import: the sections the file names are replaced (or cleared), the others kept. */
export function importedFields(imported: ImportedPlan, template: PlanTemplate, base: PlanFields): PlanFields {
  const fields: PlanFields = { ...base };
  for (const section of FRAME_SECTIONS[template]) {
    const found = imported.sections.find(
      (candidate) => candidate.template === template && candidate.key === section.key,
    );
    if (!found) continue;
    if (!found.lines.length) delete fields[section.key];
    else fields[section.key] = section.list ? [...found.raw] : found.raw.join('\n');
  }
  return fields;
}

/** The PDCA of a file. An item whose text is unchanged in its phase keeps its id; nothing is "MỚI". */
export function importedPdca(imported: Record<PdcaPhase, ImportedItem[]>, existing: Pdca | null): Pdca {
  const pdca: Pdca = { P: [], D: [], C: [], A: [] };
  for (const phase of PDCA_PHASES) {
    const unused = [...(existing?.[phase] ?? [])];
    pdca[phase] = imported[phase].map((item) => {
      const index = unused.findIndex((old) => old.text === item.text);
      const id = index >= 0 ? (unused.splice(index, 1)[0]?.id ?? randomUUID()) : randomUUID();
      return { id, text: item.text, st: item.st, isNew: false };
    });
  }
  return pdca;
}

/** Whether two plans say the same: frame ideas, item texts and states, phase, cycle. Ids and "MỚI" do not count. */
export function sameContent(template: PlanTemplate, a: PlanSnapshot, b: PlanSnapshot): boolean {
  const key = (plan: PlanSnapshot): string =>
    JSON.stringify([
      plan.phase,
      plan.cycle,
      FRAME_SECTIONS[template].map((section) => frameLines(plan.fields[section.key])),
      PDCA_PHASES.map((phase) => plan.pdca[phase].map((item) => [item.text, item.st])),
    ]);
  return key(a) === key(b);
}

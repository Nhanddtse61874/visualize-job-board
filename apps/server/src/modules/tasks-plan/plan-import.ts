import { randomUUID } from 'node:crypto';
import {
  FRAME_EMPTY_TEXT,
  FRAME_SECTIONS,
  PDCA_PHASES,
  PHASE_NAMES,
  PLAN_TEMPLATES,
  frameLines,
  planLines,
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

/** Bounds on what one file can bring in, as for one Planner answer. */
const MAX_ITEMS_PER_PHASE = 100;
const MAX_ITEM_CHARS = 500;
const MAX_FRAME_CHARS = 2000;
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
/** A task line, matched on the trimmed line: "- [x] text", "* text", "1. text". */
const ITEM = /^(?:[-*+•]|\d{1,3}[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/;
const ACTIVE = /\s*_?\(đang làm\)_?$/i;

type Place =
  { kind: 'loose' } | { kind: 'skip' } | { kind: 'frame'; id: string } | { kind: 'phase'; phase: PdcaPhase };

/**
 * Reads a plan written as markdown: what "Xuất .md" writes, or any file with frame headings and task
 * lines. Task lines outside a Plan/Do/Check/Act heading go to Plan; a level-1 heading is the title;
 * "Nhật ký" and "Lịch sử phiên bản" are records of the app and are not read.
 */
export function parsePlanMarkdown(markdown: string): ImportedPlan {
  const result: ImportedPlan = { template: null, cycle: null, phase: null, sections: [], pdca: null };
  const sections = new Map<string, ImportedSection>();
  const phases: Record<PdcaPhase, ImportedItem[]> = { P: [], D: [], C: [], A: [] };
  const loose: ImportedItem[] = [];
  let sawPhase = false;
  let place: Place = { kind: 'loose' };
  const readCycle = (folded: string): void => {
    const found = folded.match(/\bchu ky (\d+)\b/);
    if (found) result.cycle = Math.min(MAX_CYCLE, Math.max(1, Number(found[1])));
  };

  for (const raw of markdown
    .replace(/^\uFEFF/, '')
    .normalize('NFC')
    .split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = line.match(HEADING);
    if (heading) {
      const name = fold(heading[2] ?? '');
      if (/^pdca\b/.test(name)) readCycle(name);
      const frame = FRAME_BY_NAME.get(name);
      const phase = PHASE_BY_NAME.get(name);
      if ((heading[1] ?? '#').length === 1) place = { kind: 'loose' };
      else if (frame) {
        const id = `${frame.template}:${frame.key}`;
        if (!sections.has(id)) sections.set(id, { ...frame, lines: [] });
        place = { kind: 'frame', id };
      } else if (phase) {
        sawPhase = true;
        place = { kind: 'phase', phase };
      } else place = SKIPPED.test(name) ? { kind: 'skip' } : { kind: 'loose' };
      continue;
    }
    if (line.startsWith('>')) {
      const folded = fold(line);
      const template = folded.match(/\btemplate (purpose|problem) driven\b/)?.[1];
      if (template === 'purpose' || template === 'problem') result.template = template;
      readCycle(folded);
      const phase = folded.match(/\bpha (plan|do|check|act)\b/)?.[1];
      if (phase) result.phase = PHASE_WORD[phase] ?? null;
      continue;
    }
    if (place.kind === 'skip') continue;
    const text = line.trim();
    if (place.kind === 'frame') {
      if (text && text !== FRAME_EMPTY_TEXT) sections.get(place.id)?.lines.push(text);
      continue;
    }
    const item = text.match(ITEM);
    if (!item) continue;
    // Cut first: the room left over is for the " _(đang làm)_" mark of the longest item.
    let content = (item[2] ?? '').slice(0, MAX_ITEM_CHARS + 20);
    let st: TaskStatus = item[1] && item[1] !== ' ' ? 'done' : 'todo';
    if (ACTIVE.test(content)) {
      content = content.replace(ACTIVE, '');
      if (st !== 'done') st = 'active';
    }
    content = content.trim().slice(0, MAX_ITEM_CHARS);
    if (!content) continue;
    (place.kind === 'phase' ? phases[place.phase] : loose).push({ text: content, st });
  }

  for (const section of sections.values()) {
    result.sections.push({
      ...section,
      lines: planLines(section.lines.join('\n').slice(0, MAX_FRAME_CHARS)),
    });
  }
  if (sawPhase || loose.length) {
    result.pdca = {
      P: [...phases.P, ...loose].slice(0, MAX_ITEMS_PER_PHASE),
      D: phases.D.slice(0, MAX_ITEMS_PER_PHASE),
      C: phases.C.slice(0, MAX_ITEMS_PER_PHASE),
      A: phases.A.slice(0, MAX_ITEMS_PER_PHASE),
    };
  }
  if (!result.template) {
    const templates = new Set(result.sections.map((section) => section.template));
    if (templates.size === 1) result.template = [...templates][0] ?? null;
  }
  return result;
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
    else fields[section.key] = section.list ? [...found.lines] : found.lines.join('\n');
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

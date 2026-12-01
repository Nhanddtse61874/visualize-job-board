import { z } from 'zod';
import {
  GRADE_TAB_IDS,
  gradeCriteriaSchema,
  gradeReqKey,
  type GradeCriteria,
  type GradeCriteriaUsage,
  type GradeTabId,
} from './grade.js';

/**
 * What the criteria editor of the Grade roles settings sends. Rows that already exist carry the name they
 * had when the editor loaded (`from`), topics carry their id, and requirements carry the key they had
 * (`origKey`), so a rename, a reorder or a rewording keeps the scores, notes, results and discussions
 * that hang on them. Only the shape is checked here; `criteriaEditProblems` checks the meaning.
 */
const HARD_TEXT = 20_000;
const HARD_ITEMS = 200;
const editRow = z.strictObject({
  from: z.string().max(HARD_TEXT).nullable(),
  name: z.string().max(HARD_TEXT),
});
const editReq = z.strictObject({ text: z.string().max(HARD_TEXT), origKey: z.string().max(300).nullable() });
const editTopic = z.strictObject({
  id: z.string().max(40).nullable(),
  name: z.string().max(HARD_TEXT),
  desc: z.string().max(HARD_TEXT),
  req: z.record(z.string().max(HARD_TEXT), z.array(editReq).max(HARD_ITEMS)),
});
const editTab = z.strictObject({
  name: z.string().max(HARD_TEXT),
  levels: z.array(z.string().max(HARD_TEXT)).max(HARD_ITEMS),
  principle: z.string().max(HARD_TEXT),
  topics: z.array(editTopic).max(HARD_ITEMS),
});

export const gradeCriteriaEditSchema = z.strictObject({
  /** `criteriaRev` of the state the draft was made from; a save on top of newer criteria is refused. */
  revision: z.number().int().min(0),
  /** What the user was shown as lost (and accepted): a save that would lose anything else is refused. */
  accepted: z.strictObject({
    requirements: z.array(z.string().max(300)).max(5000),
    topics: z.array(z.string().max(40)).max(500),
  }),
  levels: z.array(editRow).max(HARD_ITEMS),
  tracks: z.array(editRow).max(HARD_ITEMS),
  tabs: z.strictObject({ org: editTab, prod: editTab }),
});
export type GradeCriteriaEdit = z.infer<typeof gradeCriteriaEditSchema>;
export type GradeCriteriaEditRow = z.infer<typeof editRow>;
export type GradeCriteriaEditReq = z.infer<typeof editReq>;
export type GradeCriteriaEditTopic = z.infer<typeof editTopic>;

export class CriteriaEditError extends Error {}

export const DEFAULT_TAB_NAMES: Record<GradeTabId, string> = { org: 'Organization', prod: 'Production' };
const MAX_ROWS = 12;
const MAX_TOPICS = 40;
const MAX_REQUIREMENTS = 12;
const MAX_NAME = 200;
const MAX_DESC = 600;
const MAX_REQ_TEXT = 600;
const MAX_PRINCIPLE = 4000;
const multiLine = (text: string): boolean => /[\r\n]/.test(text);

/** Every requirement key of the criteria, whatever level of its topic. */
export function criteriaKeys(criteria: GradeCriteria): Set<string> {
  const keys = new Set<string>();
  for (const tab of GRADE_TAB_IDS)
    for (const topic of criteria.tabs[tab].topics)
      for (const [level, texts] of Object.entries(topic.req))
        texts.forEach((_, index) => keys.add(gradeReqKey(topic.id, level, index)));
  return keys;
}

function rowProblems(rows: GradeCriteriaEditRow[], noun: 'bậc' | 'track'): string[] {
  const out: string[] = [];
  if (rows.length === 0) out.push(`Cần ít nhất một ${noun}`);
  if (rows.length > MAX_ROWS) out.push(`Tối đa ${MAX_ROWS} ${noun}`);
  const names = rows.map((row) => row.name.trim());
  if (names.some((name) => name === '')) out.push(`Tên ${noun} không được để trống`);
  if (names.some(multiLine)) out.push(`Tên ${noun} không được xuống dòng`);
  if (names.some((name) => name.length > MAX_NAME))
    out.push(`Tên ${noun} quá dài (tối đa ${MAX_NAME} ký tự)`);
  if (noun === 'bậc' && names.some((name) => name.includes('|'))) out.push('Tên bậc không được chứa dấu |');
  const seen = new Set<string>();
  for (const name of names) {
    if (name === '') continue;
    if (seen.has(name) && !out.includes(`Hai ${noun} trùng tên: ${name}`))
      out.push(`Hai ${noun} trùng tên: ${name}`);
    seen.add(name);
  }
  return out;
}

/**
 * What stops the criteria from being saved, in the order the editor shows it (the first one is shown).
 * `members` are the people whose level and track must stay valid.
 */
export function criteriaEditProblems(
  input: GradeCriteriaEdit,
  members: { name: string; level: string; track: string }[],
  /** The saved criteria: only a level or track that exists there can be refused for a member who uses it. */
  saved: GradeCriteria,
): string[] {
  const out = [...rowProblems(input.levels, 'bậc'), ...rowProblems(input.tracks, 'track')];
  const levelFrom = new Set(input.levels.map((row) => row.from));
  const trackFrom = new Set(input.tracks.map((row) => row.from));
  for (const member of members) {
    if (saved.levels.includes(member.level) && !levelFrom.has(member.level))
      out.push(`Không bỏ được bậc ${member.level}: ${member.name} đang ở bậc này`);
    if (saved.tracks.includes(member.track) && !trackFrom.has(member.track))
      out.push(`Không bỏ được track ${member.track}: ${member.name} đang thuộc track này`);
  }
  const levelNames = new Set(input.levels.map((row) => row.name.trim()));
  for (const tab of GRADE_TAB_IDS) {
    const data = input.tabs[tab];
    const label = data.name.trim() || DEFAULT_TAB_NAMES[tab];
    if (data.name.trim() === '') out.push('Tên mục không được để trống');
    if (multiLine(data.name)) out.push(`Tên mục ${label} không được xuống dòng`);
    if (data.name.trim().length > MAX_NAME) out.push(`Tên mục quá dài (tối đa ${MAX_NAME} ký tự)`);
    if (data.principle.length > MAX_PRINCIPLE)
      out.push(`Nguyên tắc chung của mục ${label} quá dài (tối đa ${MAX_PRINCIPLE} ký tự)`);
    if (data.levels.some((level) => !levelNames.has(level.trim())))
      out.push(`Mục ${label} có bậc không có trong danh sách bậc`);
    if (data.levels.length === 0) out.push(`Mục ${label} cần ít nhất một bậc có tiêu chí`);
    if (data.topics.length === 0) out.push(`Mục ${label} cần ít nhất một topic`);
    if (data.topics.length > MAX_TOPICS) out.push(`Mục ${label} có hơn ${MAX_TOPICS} topic`);
    data.topics.forEach((topic, index) => {
      const name = topic.name.trim();
      if (name === '') out.push(`Topic #${index + 1} của mục ${label} chưa có tên`);
      if (multiLine(name)) out.push(`Tên topic “${name.replace(/\s+/g, ' ')}” không được xuống dòng`);
      if (name.length > MAX_NAME)
        out.push(`Tên topic #${index + 1} của mục ${label} quá dài (tối đa ${MAX_NAME} ký tự)`);
      if (topic.desc.trim().length > MAX_DESC)
        out.push(`Mô tả topic “${name}” quá dài (tối đa ${MAX_DESC} ký tự)`);
      for (const [level, reqs] of Object.entries(topic.req)) {
        if (reqs.some((req) => req.text.trim().length > MAX_REQ_TEXT))
          out.push(`Yêu cầu của topic “${name}” ở bậc ${level} quá dài (tối đa ${MAX_REQ_TEXT} ký tự)`);
        if (reqs.filter((req) => req.text.trim() !== '').length > MAX_REQUIREMENTS)
          out.push(`Topic “${name}” có hơn ${MAX_REQUIREMENTS} yêu cầu ở bậc ${level}`);
      }
    });
  }
  return out;
}

export interface CriteriaChange {
  /** The new criteria, checked by `gradeCriteriaSchema`, every topic with its id. */
  criteria: GradeCriteria;
  /** Old name to new name, only for the names that changed. */
  levelRenames: Record<string, string>;
  trackRenames: Record<string, string>;
  /** Old requirement key to new key; null when the requirement is gone. Only keys that change. */
  keyMap: Record<string, string | null>;
  removedTopics: string[];
}

/** What a change removes that holds data, in any period. */
export interface CriteriaLoss {
  requirements: string[];
  topics: string[];
}

export function criteriaLoss(change: CriteriaChange, usage: GradeCriteriaUsage): CriteriaLoss {
  const reqs = new Set(usage.reqKeys);
  const topics = new Set(usage.topicIds);
  return {
    requirements: Object.entries(change.keyMap)
      .filter(([key, to]) => to === null && reqs.has(key))
      .map(([key]) => key),
    topics: change.removedTopics.filter((id) => topics.has(id)),
  };
}

function renamesOf(old: string[], rows: GradeCriteriaEditRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  const seen = new Set<string>();
  for (const row of rows) {
    const name = row.name.trim();
    // A name is followed once; a repeated or unknown `from` is a row that was added.
    if (row.from === null || !old.includes(row.from) || seen.has(row.from)) continue;
    seen.add(row.from);
    if (name !== row.from) out[row.from] = name;
  }
  return out;
}

/** The numbers an id of the form `o12` or `p3` already uses. */
const idNumber = (id: string): number => Number(/^[a-z]+(\d+)$/.exec(id)?.[1] ?? 0);

/**
 * Works out the new criteria and what happens to the data that hangs on the old ones. Call it once
 * `criteriaEditProblems` has nothing to report. A requirement keeps its data when it carries the key
 * it had (`origKey`) and that key still exists in the stored criteria, wherever it moved and however it
 * was reworded; every other old key is dropped, and a requirement without `origKey` starts empty.
 */
export function planCriteriaChange(old: GradeCriteria, input: GradeCriteriaEdit): CriteriaChange {
  const levelRenames = renamesOf(old.levels, input.levels);
  const trackRenames = renamesOf(old.tracks, input.tracks);

  const oldIds = new Set(GRADE_TAB_IDS.flatMap((tab) => old.tabs[tab].topics.map((topic) => topic.id)));
  const submittedIds = GRADE_TAB_IDS.flatMap((tab) =>
    input.tabs[tab].topics.flatMap((topic) => (topic.id ? [topic.id] : [])),
  );
  let next = 1 + Math.max(0, ...[...oldIds, ...submittedIds].map(idNumber));
  const usedIds = new Set<string>();
  const idFor = (given: string | null, prefix: string): string => {
    if (given !== null && oldIds.has(given) && !usedIds.has(given)) {
      usedIds.add(given);
      return given;
    }
    while (oldIds.has(`${prefix}${next}`) || usedIds.has(`${prefix}${next}`)) next++;
    const id = `${prefix}${next}`;
    usedIds.add(id);
    next++;
    return id;
  };

  const oldKeys = criteriaKeys(old);
  const kept = new Map<string, string>();
  const levels = input.levels.map((row) => row.name.trim());
  const tab = (key: GradeTabId): GradeCriteria['tabs'][GradeTabId] => {
    const data = input.tabs[key];
    const wanted = new Set(data.levels.map((level) => level.trim()));
    const tabLevels = levels.filter((level) => wanted.has(level));
    return {
      name: data.name.trim(),
      levels: tabLevels,
      principle: data.principle,
      topics: data.topics.map((topic) => {
        const id = idFor(topic.id, key === 'org' ? 'o' : 'p');
        const byLevel = new Map<string, GradeCriteriaEditReq[]>();
        for (const [level, reqs] of Object.entries(topic.req)) byLevel.set(level.trim(), reqs);
        const req: Record<string, string[]> = {};
        for (const level of tabLevels) {
          const texts: string[] = [];
          for (const item of byLevel.get(level) ?? []) {
            const text = item.text.trim();
            if (text === '') continue;
            const newKey = gradeReqKey(id, level, texts.length);
            // The data follows the key only inside the topic it came from, and only once.
            if (
              item.origKey !== null &&
              oldKeys.has(item.origKey) &&
              item.origKey.split('|')[0] === id &&
              !kept.has(item.origKey)
            )
              kept.set(item.origKey, newKey);
            texts.push(text);
          }
          if (texts.length > 0) req[level] = texts;
        }
        return { id, name: topic.name.trim(), desc: topic.desc.trim(), req };
      }),
    };
  };

  const parsed = gradeCriteriaSchema.safeParse({
    levels,
    tracks: input.tracks.map((row) => row.name.trim()),
    tabs: { org: tab('org'), prod: tab('prod') },
  });
  if (!parsed.success) throw new CriteriaEditError('Bộ tiêu chí không hợp lệ');

  const keyMap: Record<string, string | null> = {};
  for (const key of oldKeys) {
    const to = kept.get(key) ?? null;
    if (to !== key) keyMap[key] = to;
  }
  return {
    criteria: parsed.data,
    levelRenames,
    trackRenames,
    keyMap,
    removedTopics: [...oldIds].filter((id) => !usedIds.has(id)),
  };
}

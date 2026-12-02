import {
  DEFAULT_TAB_NAMES,
  GRADE_TAB_IDS,
  criteriaEditProblems,
  criteriaLoss,
  type CriteriaLoss,
  planCriteriaChange,
  type GradeCriteria,
  type GradeCriteriaEdit,
  type GradeState,
  type GradeTabId,
} from '@dev-cockpit/shared';

/**
 * The criteria editor of the Grade roles settings (the "Bộ tiêu chí" block of
 * design/prototype/Settings.dc.html). The draft is a copy of the saved criteria in which every row,
 * topic and requirement has a `rid` of its own, so React keeps its identity while it is edited, and
 * every requirement that was loaded remembers the key it had (`origKey`). That key is what keeps the
 * scores, notes, results and discussions on the right requirement when the draft is saved.
 */

export interface DraftReq {
  rid: string;
  text: string;
  /** The key the requirement had when the draft was made; null for one that was added. */
  origKey: string | null;
}

export interface DraftRow {
  rid: string;
  /** The name the row had when the draft was made; null for one that was added. */
  from: string | null;
  name: string;
}

export interface DraftTopic {
  rid: string;
  id: string | null;
  name: string;
  desc: string;
  /** Requirements by `rid` of the level. */
  req: Record<string, DraftReq[]>;
}

export interface DraftTab {
  name: string;
  /** `rid`s of the levels the tab has criteria for. */
  levels: string[];
  principle: string;
  topics: DraftTopic[];
}

export interface CriteriaDraft {
  /** The saved criteria the draft was made from (JSON); a draft whose base is out of date is dropped. */
  base: string;
  /** \`criteriaRev\` of the state it was made from; the server refuses a save on top of a newer one. */
  revision: number;
  seq: number;
  levels: DraftRow[];
  tracks: DraftRow[];
  tabs: Record<GradeTabId, DraftTab>;
}

export type EditMember = { name: string; level: string; track: string };

const NEW_TOPIC = 'Topic mới';

// ---- draft <-> criteria ---------------------------------------------------------------------

export function draftOf(criteria: GradeCriteria, revision = 0): CriteriaDraft {
  let seq = 0;
  const rid = (prefix: string): string => `${prefix}${seq++}`;
  const levels = criteria.levels.map((name) => ({ rid: rid('l'), from: name, name }));
  const levelRid = new Map(levels.map((row) => [row.name, row.rid]));
  const tab = (id: GradeTabId): DraftTab => {
    const data = criteria.tabs[id];
    return {
      name: data.name,
      levels: data.levels.flatMap((name) => levelRid.get(name) ?? []),
      principle: data.principle,
      topics: data.topics.map((topic) => ({
        rid: rid('t'),
        id: topic.id,
        name: topic.name,
        desc: topic.desc,
        req: Object.fromEntries(
          Object.entries(topic.req).flatMap(([level, texts]) => {
            const key = levelRid.get(level);
            if (key === undefined) return [];
            return [
              [
                key,
                texts.map((text, index) => ({
                  rid: rid('r'),
                  text,
                  origKey: `${topic.id}|${level}|${index}`,
                })),
              ],
            ];
          }),
        ),
      })),
    };
  };
  const tracks = criteria.tracks.map((name) => ({ rid: rid('k'), from: name, name }));
  return {
    base: JSON.stringify(criteria),
    revision,
    seq: 0,
    levels,
    tracks,
    tabs: { org: tab('org'), prod: tab('prod') },
  };
}

/** What the server is sent; rids are gone, names stand in for them. */
export function inputOf(draft: CriteriaDraft): GradeCriteriaEdit {
  const nameOf = (rid: string): string | undefined => draft.levels.find((row) => row.rid === rid)?.name;
  const tab = (id: GradeTabId): GradeCriteriaEdit['tabs'][GradeTabId] => {
    const data = draft.tabs[id];
    return {
      name: data.name,
      levels: data.levels.flatMap((rid) => nameOf(rid) ?? []),
      principle: data.principle,
      topics: data.topics.map((topic) => ({
        id: topic.id,
        name: topic.name,
        desc: topic.desc,
        req: Object.fromEntries(
          data.levels.flatMap((rid) => {
            const name = nameOf(rid);
            if (name === undefined) return [];
            return [[name, (topic.req[rid] ?? []).map((req) => ({ text: req.text, origKey: req.origKey }))]];
          }),
        ),
      })),
    };
  };
  return {
    revision: draft.revision,
    accepted: { requirements: [], topics: [] },
    levels: draft.levels.map((row) => ({ from: row.from, name: row.name })),
    tracks: draft.tracks.map((row) => ({ from: row.from, name: row.name })),
    tabs: { org: tab('org'), prod: tab('prod') },
  };
}

/** True when the draft differs from the criteria it was made from. */
export function isDirty(draft: CriteriaDraft, criteria: GradeCriteria): boolean {
  return JSON.stringify(inputOf(draft)) !== JSON.stringify(inputOf(draftOf(criteria, draft.revision)));
}

/** What holds data in any period (from the server), so a warning names only what holds something. */
export interface StoredData {
  /** Requirement keys with a result, a discussion or a note, in any period. */
  reqKeys: ReadonlySet<string>;
  /** Topic ids with a score, a proposal, a general note or a step linked to them. */
  topicIds: ReadonlySet<string>;
}

export const NO_STORED_DATA: StoredData = { reqKeys: new Set(), topicIds: new Set() };

export function storedDataOf(state: GradeState): StoredData {
  return {
    reqKeys: new Set(state.criteriaUsage.reqKeys),
    topicIds: new Set(state.criteriaUsage.topicIds),
  };
}

const SHOWN = 5;
const short = (text: string): string => (text.length > 60 ? `${text.slice(0, 57)}…` : text);
const listed = (items: string[]): string =>
  items.slice(0, SHOWN).join(', ') + (items.length > SHOWN ? `, … (+${items.length - SHOWN})` : '');

/** The requirement keys and topic ids that hold data and would go: what the user is shown and accepts. */
export function criteriaLossOf(
  criteria: GradeCriteria,
  input: GradeCriteriaEdit,
  data: StoredData,
): CriteriaLoss {
  try {
    return criteriaLoss(planCriteriaChange(criteria, input), {
      reqKeys: [...data.reqKeys],
      topicIds: [...data.topicIds],
    });
  } catch {
    return { requirements: [], topics: [] };
  }
}

/**
 * What saving would remove for good, listing only what holds data (a score, a note, a result, a
 * discussion, a proposal); null when nothing of that is lost.
 */
export function criteriaLossText(
  criteria: GradeCriteria,
  input: GradeCriteriaEdit,
  data: StoredData,
): string | null {
  let change;
  try {
    change = planCriteriaChange(criteria, input);
  } catch {
    return null;
  }
  const topicName = new Map(
    GRADE_TAB_IDS.flatMap((tab) => criteria.tabs[tab].topics.map((topic) => [topic.id, topic] as const)),
  );
  const topics = change.removedTopics
    .filter((id) => data.topicIds.has(id))
    .map((id) => `“${short(topicName.get(id)?.name ?? id)}”`);
  const requirements = Object.entries(change.keyMap)
    .filter(([key, to]) => to === null && data.reqKeys.has(key))
    .map(([key]) => {
      const [id = '', level = '', index = ''] = key.split('|');
      const topic = topicName.get(id);
      const text = topic?.req[level]?.[Number(index)] ?? key;
      return `“${short(text)}” (${topic?.name ?? id} · ${level})`;
    });
  const parts = [
    topics.length ? `${topics.length} topic có điểm, note, đề xuất hoặc bước đã gắn: ${listed(topics)}` : '',
    requirements.length
      ? `${requirements.length} yêu cầu có kết quả, trao đổi hoặc note: ${listed(requirements)}`
      : '',
  ].filter(Boolean);
  return parts.length ? `Lưu sẽ bỏ ${parts.join(' · ')}.` : null;
}

// ---- edits (each returns a new draft) ------------------------------------------------------------

const copy = (draft: CriteriaDraft): CriteriaDraft => structuredClone(draft);

function fresh(draft: CriteriaDraft, prefix: string): [CriteriaDraft, string] {
  const next = copy(draft);
  next.seq += 1;
  return [next, `${prefix}n${next.seq}`];
}

function uniqueName(rows: DraftRow[], base: string): string {
  const names = new Set(rows.map((row) => row.name.trim()));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export function renameLevel(draft: CriteriaDraft, rid: string, name: string): CriteriaDraft {
  const next = copy(draft);
  const row = next.levels.find((item) => item.rid === rid);
  if (row) row.name = name;
  return next;
}

export function moveLevel(draft: CriteriaDraft, rid: string, direction: -1 | 1): CriteriaDraft {
  const next = copy(draft);
  const index = next.levels.findIndex((item) => item.rid === rid);
  const to = index + direction;
  if (index < 0 || to < 0 || to >= next.levels.length) return draft;
  const [row] = next.levels.splice(index, 1);
  if (row) next.levels.splice(to, 0, row);
  return next;
}

/** Drops the level from the list, from every tab and with its requirements. */
export function removeLevel(draft: CriteriaDraft, rid: string): CriteriaDraft {
  const next = copy(draft);
  next.levels = next.levels.filter((item) => item.rid !== rid);
  for (const id of GRADE_TAB_IDS) {
    next.tabs[id].levels = next.tabs[id].levels.filter((item) => item !== rid);
    for (const topic of next.tabs[id].topics) delete topic.req[rid];
  }
  return next;
}

export function addLevel(draft: CriteriaDraft): CriteriaDraft {
  const [next, rid] = fresh(draft, 'l');
  next.levels.push({ rid, from: null, name: uniqueName(next.levels, 'Bậc mới') });
  return next;
}

export function renameTrack(draft: CriteriaDraft, rid: string, name: string): CriteriaDraft {
  const next = copy(draft);
  const row = next.tracks.find((item) => item.rid === rid);
  if (row) row.name = name;
  return next;
}

export function removeTrack(draft: CriteriaDraft, rid: string): CriteriaDraft {
  const next = copy(draft);
  next.tracks = next.tracks.filter((item) => item.rid !== rid);
  return next;
}

export function addTrack(draft: CriteriaDraft): CriteriaDraft {
  const [next, rid] = fresh(draft, 'k');
  next.tracks.push({ rid, from: null, name: uniqueName(next.tracks, 'Track mới') });
  return next;
}

export function setTab(
  draft: CriteriaDraft,
  tab: GradeTabId,
  change: Partial<Pick<DraftTab, 'name' | 'principle'>>,
): CriteriaDraft {
  const next = copy(draft);
  Object.assign(next.tabs[tab], change);
  return next;
}

/** Turns a level on or off for a tab; its requirements are kept in the draft until the draft is saved. */
export function toggleTabLevel(draft: CriteriaDraft, tab: GradeTabId, rid: string): CriteriaDraft {
  const next = copy(draft);
  const data = next.tabs[tab];
  data.levels = data.levels.includes(rid)
    ? data.levels.filter((item) => item !== rid)
    : next.levels.map((row) => row.rid).filter((item) => item === rid || data.levels.includes(item));
  return next;
}

export function addTopic(draft: CriteriaDraft, tab: GradeTabId): { draft: CriteriaDraft; rid: string } {
  const [next, rid] = fresh(draft, 't');
  next.tabs[tab].topics.push({ rid, id: null, name: NEW_TOPIC, desc: '', req: {} });
  return { draft: next, rid };
}

function editTopic(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  change: (topic: DraftTopic) => void,
): CriteriaDraft {
  const next = copy(draft);
  const topic = next.tabs[tab].topics.find((item) => item.rid === topicRid);
  if (topic) change(topic);
  return next;
}

export function setTopic(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  change: Partial<Pick<DraftTopic, 'name' | 'desc'>>,
): CriteriaDraft {
  return editTopic(draft, tab, topicRid, (topic) => Object.assign(topic, change));
}

export function removeTopic(draft: CriteriaDraft, tab: GradeTabId, topicRid: string): CriteriaDraft {
  const next = copy(draft);
  next.tabs[tab].topics = next.tabs[tab].topics.filter((item) => item.rid !== topicRid);
  return next;
}

export function setTopicReq(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  levelRid: string,
  reqRid: string,
  text: string,
): CriteriaDraft {
  return editTopic(draft, tab, topicRid, (topic) => {
    const req = topic.req[levelRid]?.find((item) => item.rid === reqRid);
    if (req) req.text = text;
  });
}

export function addTopicReq(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  levelRid: string,
): CriteriaDraft {
  const [next, rid] = fresh(draft, 'r');
  const topic = next.tabs[tab].topics.find((item) => item.rid === topicRid);
  if (topic) (topic.req[levelRid] ??= []).push({ rid, text: '', origKey: null });
  return next;
}

export function removeTopicReq(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  levelRid: string,
  reqRid: string,
): CriteriaDraft {
  return editTopic(draft, tab, topicRid, (topic) => {
    topic.req[levelRid] = (topic.req[levelRid] ?? []).filter((item) => item.rid !== reqRid);
  });
}

export function moveTopicReq(
  draft: CriteriaDraft,
  tab: GradeTabId,
  topicRid: string,
  levelRid: string,
  reqRid: string,
  direction: -1 | 1,
): CriteriaDraft {
  return editTopic(draft, tab, topicRid, (topic) => {
    const list = topic.req[levelRid] ?? [];
    const index = list.findIndex((item) => item.rid === reqRid);
    const to = index + direction;
    if (index < 0 || to < 0 || to >= list.length) return;
    const [item] = list.splice(index, 1);
    if (item) list.splice(to, 0, item);
  });
}

// ---- view ----------------------------------------------------------------------------------------

export interface CriteriaEditorInput {
  criteria: GradeCriteria;
  /** True while the saved criteria are the sample content of the design. */
  isSample: boolean;
  members: EditMember[];
  draft: CriteriaDraft;
  tab: GradeTabId;
  /** `rid` of the topic that is open for editing. */
  open: string | null;
  /** The answer of the server to the last save, when it refused. */
  error: string | null;
  /** What is stored on requirements and topics, for the warning before a save. */
  data: StoredData;
  /**
   * `changed`: the criteria were saved elsewhere since the draft was made (the draft is kept, saving is off until
   * it is reloaded). `loss`: what a save would remove differs from what was shown; the warning is shown again.
   */
  conflict: 'changed' | 'loss' | null;
  /** True while the data behind the warning is being read again: saving waits until the new list is shown. */
  refreshing: boolean;
}

export interface CriteriaEditorOps {
  setDraft(draft: CriteriaDraft): void;
  setTab(tab: GradeTabId): void;
  setOpen(rid: string | null): void;
  /** `accepted` is the loss that was shown. */
  save(accepted: CriteriaLoss): void;
  reset(): void;
  /** Drops the draft and reads the criteria again. */
  reload(): void;
}

const ARROW_ON = 'color:#A0A8B6;cursor:pointer';
const ARROW_OFF = 'color:#4A5160;cursor:default';
const arrowStyle = (width: number, height: number, enabled: boolean): string =>
  `width:${width}px;height:${height}px;border-radius:6px;border:0;background:transparent;font:inherit;font-size:13px;${enabled ? ARROW_ON : ARROW_OFF}`;

const SEG_ON =
  'flex:1;min-height:36px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:rgba(91,155,255,0.16);color:#7FB2FF;border:1px solid rgba(91,155,255,0.45)';
const SEG_OFF =
  'flex:1;min-height:36px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:#12141A;color:#8A93A2;border:1px solid #2A2F3A';
const CHIP =
  'height:30px;padding:0 10px;border-radius:999px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';
const CHIP_ON = `${CHIP}background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)`;
const CHIP_OFF = `${CHIP}background:transparent;color:#6B7385;border:1px dashed #3A404D`;
const SAVE_ON =
  'height:34px;padding:0 14px;border-radius:8px;border:0;background:#5B9BFF;color:#0B0D11;font:inherit;font-size:12px;font-weight:700;cursor:pointer';
const SAVE_OFF =
  'height:34px;padding:0 14px;border-radius:8px;border:1px solid #343A47;background:#262B36;color:#6B7385;font:inherit;font-size:12px;font-weight:700;cursor:default';

export function buildCriteriaEditorView(input: CriteriaEditorInput, ops: CriteriaEditorOps) {
  const { draft, tab: tabId } = input;
  const tab = draft.tabs[tabId];
  const edit = (next: CriteriaDraft): void => ops.setDraft(next);
  const levelName = (rid: string): string => draft.levels.find((row) => row.rid === rid)?.name ?? '';
  const edited = inputOf(draft);
  const dirty = isDirty(draft, input.criteria);
  const localProblem = criteriaEditProblems(edited, input.members, input.criteria)[0];
  const problem = localProblem ?? input.error;
  // The warning depends on the draft alone: the answer of the server never hides it.
  const loss =
    dirty && !localProblem && input.conflict !== 'changed'
      ? criteriaLossText(input.criteria, edited, input.data)
      : null;
  const canSave = dirty && !localProblem && input.conflict !== 'changed' && !input.refreshing;

  return {
    isSample: input.isSample,
    levels: draft.levels.map((row, index) => {
      const canLower = index > 0;
      const canHigher = index < draft.levels.length - 1;
      return {
        rid: row.rid,
        name: row.name,
        aria: `Tên bậc ${index + 1}`,
        lowerAria: `Chuyển ${row.name} xuống thấp hơn`,
        higherAria: `Chuyển ${row.name} lên cao hơn`,
        removeAria: `Bỏ bậc ${row.name}`,
        lowerStyle: arrowStyle(22, 24, canLower),
        higherStyle: arrowStyle(22, 24, canHigher),
        onName: (value: string) => edit(renameLevel(draft, row.rid, value)),
        lower: () => edit(moveLevel(draft, row.rid, -1)),
        higher: () => edit(moveLevel(draft, row.rid, 1)),
        remove: () => edit(removeLevel(draft, row.rid)),
      };
    }),
    addLevel: () => edit(addLevel(draft)),
    tracks: draft.tracks.map((row, index) => ({
      rid: row.rid,
      name: row.name,
      aria: `Tên track ${index + 1}`,
      removeAria: `Bỏ track ${row.name}`,
      onName: (value: string) => edit(renameTrack(draft, row.rid, value)),
      remove: () => edit(removeTrack(draft, row.rid)),
    })),
    addTrack: () => edit(addTrack(draft)),
    tabs: GRADE_TAB_IDS.map((id) => ({
      id,
      label: draft.tabs[id].name.trim() || DEFAULT_TAB_NAMES[id],
      selected: id === tabId ? 'true' : 'false',
      style: id === tabId ? SEG_ON : SEG_OFF,
      pick: () => ops.setTab(id),
    })),
    tabName: tab.name,
    onTabName: (value: string) => edit(setTab(draft, tabId, { name: value })),
    tabLevels: draft.levels.map((row) => {
      const on = tab.levels.includes(row.rid);
      return {
        rid: row.rid,
        label: row.name,
        pressed: on ? 'true' : 'false',
        style: on ? CHIP_ON : CHIP_OFF,
        toggle: () => edit(toggleTabLevel(draft, tabId, row.rid)),
      };
    }),
    principle: tab.principle,
    onPrinciple: (value: string) => edit(setTab(draft, tabId, { principle: value })),
    topicTitle: `TOPIC · ${tab.topics.length}`,
    addTopic: () => {
      const added = addTopic(draft, tabId);
      edit(added.draft);
      ops.setOpen(added.rid);
    },
    topics: tab.topics.map((topic, index) => {
      const expanded = input.open === topic.rid;
      const count = tab.levels.reduce((sum, rid) => sum + (topic.req[rid]?.length ?? 0), 0);
      return {
        rid: topic.rid,
        idx: index + 1,
        name: topic.name,
        desc: topic.desc,
        count: `${count} yêu cầu`,
        expanded: expanded ? 'true' : 'false',
        toggleLabel: expanded ? 'Thu gọn' : 'Sửa',
        toggleAria: `${expanded ? 'Thu gọn topic' : 'Sửa topic'} ${topic.name}`,
        rowStyle: index > 0 ? 'border-top:1px solid #232731' : '',
        toggle: () => ops.setOpen(expanded ? null : topic.rid),
        onName: (value: string) => edit(setTopic(draft, tabId, topic.rid, { name: value })),
        onDesc: (value: string) => edit(setTopic(draft, tabId, topic.rid, { desc: value })),
        remove: () => edit(removeTopic(draft, tabId, topic.rid)),
        reqs: tab.levels.map((levelRid) => {
          const list = topic.req[levelRid] ?? [];
          const level = levelName(levelRid);
          return {
            rid: levelRid,
            label: `${level} · mỗi ô một yêu cầu`,
            addAria: `+ Thêm yêu cầu · ${level} · ${topic.name}`,
            add: () => edit(addTopicReq(draft, tabId, topic.rid, levelRid)),
            items: list.map((req, position) => ({
              rid: req.rid,
              text: req.text,
              aria: `Yêu cầu ${position + 1} · ${level} · ${topic.name}`,
              upAria: `Đưa yêu cầu ${position + 1} · ${level} · ${topic.name} lên`,
              downAria: `Đưa yêu cầu ${position + 1} · ${level} · ${topic.name} xuống`,
              removeAria: `Bỏ yêu cầu ${position + 1} · ${level} · ${topic.name}`,
              upStyle: arrowStyle(28, 28, position > 0),
              downStyle: arrowStyle(28, 28, position < list.length - 1),
              onText: (value: string) => edit(setTopicReq(draft, tabId, topic.rid, levelRid, req.rid, value)),
              up: () => edit(moveTopicReq(draft, tabId, topic.rid, levelRid, req.rid, -1)),
              down: () => edit(moveTopicReq(draft, tabId, topic.rid, levelRid, req.rid, 1)),
              remove: () => edit(removeTopicReq(draft, tabId, topic.rid, levelRid, req.rid)),
            })),
          };
        }),
      };
    }),
    hasProblem: Boolean(problem),
    problem: problem ?? '',
    hasLoss: loss !== null,
    loss: loss ?? '',
    status: dirty ? 'Có thay đổi chưa lưu' : 'Chưa có thay đổi',
    saveDisabled: canSave ? 'false' : 'true',
    saveStyle: canSave ? SAVE_ON : SAVE_OFF,
    save: () => {
      if (canSave) ops.save(criteriaLossOf(input.criteria, edited, input.data));
    },
    reset: ops.reset,
    hasReload: input.conflict === 'changed',
    reload: ops.reload,
  };
}

export type CriteriaEditorView = ReturnType<typeof buildCriteriaEditorView>;

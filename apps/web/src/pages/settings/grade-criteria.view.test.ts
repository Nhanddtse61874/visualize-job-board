import { planCriteriaChange, type GradeCriteria } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  addLevel,
  addTopic,
  addTopicReq,
  buildCriteriaEditorView,
  criteriaLossText,
  draftOf,
  inputOf,
  moveLevel,
  moveTopicReq,
  removeLevel,
  removeTopic,
  removeTopicReq,
  renameLevel,
  setTopic,
  setTopicReq,
  toggleTabLevel,
  type CriteriaDraft,
  type CriteriaEditorOps,
} from './grade-criteria.view';

const topics = (ids: string[], level: string) =>
  ids.map((id) => ({
    id,
    name: `Topic ${id}`,
    desc: '',
    req: { [level]: [`${id} một`, `${id} hai`] },
  }));

const CRITERIA: GradeCriteria = {
  levels: ['PE1+', 'PE2', 'PE3'],
  tracks: ['Dev', 'BSE'],
  tabs: {
    org: {
      name: 'Organization',
      levels: ['PE2', 'PE3'],
      principle: 'p',
      topics: topics(['o1', 'o2'], 'PE2'),
    },
    prod: { name: 'Production', levels: ['PE1+'], principle: '', topics: topics(['p1'], 'PE1+') },
  },
};
const ME = { name: 'Tôi', level: 'PE2', track: 'Dev' };

function editor(draft: CriteriaDraft, extra: { open?: string | null; error?: string | null } = {}) {
  const ops: CriteriaEditorOps = {
    setDraft: vi.fn(),
    setTab: vi.fn(),
    setOpen: vi.fn(),
    save: vi.fn(),
    reset: vi.fn(),
  };
  const view = buildCriteriaEditorView(
    {
      criteria: CRITERIA,
      isSample: true,
      members: [ME],
      draft,
      tab: 'org',
      open: extra.open ?? null,
      error: extra.error ?? null,
    },
    ops,
  );
  return { view, ops };
}

const rid = (draft: CriteriaDraft, name: string): string =>
  draft.levels.find((row) => row.name === name)!.rid;

describe('criteria draft', () => {
  it('starts from the saved criteria with nothing to save', () => {
    const { view } = editor(draftOf(CRITERIA));
    expect(view.status).toBe('Chưa có thay đổi');
    expect(view.saveDisabled).toBe('true');
    expect(view.levels[0]?.aria).toBe('Tên bậc 1');
    expect(view.topicTitle).toBe('TOPIC · 2');
    expect(view.isSample).toBe(true);
    expect(view.hasProblem).toBe(false);
    expect(view.hasLoss).toBe(false);
    expect(view.tabs.map((tab) => tab.label)).toEqual(['Organization', 'Production']);
  });

  it('sends the criteria as they are, with the key every requirement has now', () => {
    const input = inputOf(draftOf(CRITERIA));
    expect(input.levels).toEqual([
      { from: 'PE1+', name: 'PE1+' },
      { from: 'PE2', name: 'PE2' },
      { from: 'PE3', name: 'PE3' },
    ]);
    expect(input.tabs.org.topics[0]?.req.PE2).toEqual([
      { text: 'o1 một', origKey: 'o1|PE2|0' },
      { text: 'o1 hai', origKey: 'o1|PE2|1' },
    ]);
    const change = planCriteriaChange(CRITERIA, input);
    expect(change.criteria).toEqual(CRITERIA);
    expect(change.keyMap).toEqual({});
  });

  it('renaming a level renames it in the tabs and keeps its requirements', () => {
    const draft = renameLevel(draftOf(CRITERIA), rid(draftOf(CRITERIA), 'PE2'), 'L2');
    const input = inputOf(draft);
    expect(input.levels[1]).toEqual({ from: 'PE2', name: 'L2' });
    expect(input.tabs.org.levels).toEqual(['L2', 'PE3']);
    expect(Object.keys(input.tabs.org.topics[0]?.req ?? {})).toEqual(['L2', 'PE3']);
    const change = planCriteriaChange(CRITERIA, input);
    expect(change.keyMap).toEqual({
      'o1|PE2|0': 'o1|L2|0',
      'o1|PE2|1': 'o1|L2|1',
      'o2|PE2|0': 'o2|L2|0',
      'o2|PE2|1': 'o2|L2|1',
    });
    expect(editor(draft).view.hasLoss).toBe(false);
    expect(editor(draft).view.status).toBe('Có thay đổi chưa lưu');
    expect(editor(draft).view.saveDisabled).toBe('false');
  });

  it('removing a level drops its requirements and says what will be lost', () => {
    const base = draftOf(CRITERIA);
    const draft = removeLevel(base, rid(base, 'PE3'));
    expect(draft.tabs.org.levels).toEqual([rid(base, 'PE2')]);
    const { view } = editor(draft);
    expect(view.hasProblem).toBe(false);
    // PE3 holds no requirement here, so only the level goes.
    expect(view.status).toBe('Có thay đổi chưa lưu');

    const withReqs = removeLevel(base, rid(base, 'PE2'));
    expect(criteriaLossText(CRITERIA, inputOf(withReqs))).toBe(
      'Lưu sẽ bỏ 4 yêu cầu cùng kết quả đánh giá, trao đổi và note.',
    );
  });

  it('refuses to drop a level a member uses', () => {
    const base = draftOf(CRITERIA);
    const { view } = editor(removeLevel(base, rid(base, 'PE2')));
    expect(view.hasProblem).toBe(true);
    expect(view.problem).toBe('Không bỏ được bậc PE2: Tôi đang ở bậc này');
    expect(view.saveDisabled).toBe('true');
    expect(view.hasLoss).toBe(false);
  });

  it('says what removing a topic loses', () => {
    const base = draftOf(CRITERIA);
    const topic = base.tabs.org.topics[1]!;
    const draft = removeTopic(base, 'org', topic.rid);
    expect(criteriaLossText(CRITERIA, inputOf(draft))).toBe(
      'Lưu sẽ bỏ 1 topic cùng điểm và note chung và 2 yêu cầu cùng kết quả đánh giá, trao đổi và note.',
    );
    expect(editor(draft).view.loss).toContain('Lưu sẽ bỏ 1 topic');
    expect(criteriaLossText(CRITERIA, inputOf(base))).toBeNull();
  });

  it('keeps the original key of a reworded, moved or removed requirement', () => {
    const base = draftOf(CRITERIA);
    const topic = base.tabs.org.topics[0]!;
    const level = rid(base, 'PE2');
    const [first, second] = topic.req[level]!;
    let draft = setTopicReq(base, 'org', topic.rid, level, first!.rid, 'đã sửa chữ');
    draft = moveTopicReq(draft, 'org', topic.rid, level, first!.rid, 1);
    draft = removeTopicReq(draft, 'org', topic.rid, level, second!.rid);
    const reqs = inputOf(draft).tabs.org.topics[0]?.req.PE2;
    expect(reqs).toEqual([{ text: 'đã sửa chữ', origKey: 'o1|PE2|0' }]);
    expect(planCriteriaChange(CRITERIA, inputOf(draft)).keyMap['o1|PE2|1']).toBeNull();
    expect(planCriteriaChange(CRITERIA, inputOf(draft)).keyMap['o1|PE2|0']).toBeUndefined();
  });

  it('adds, edits and removes topics and requirements', () => {
    const base = draftOf(CRITERIA);
    const added = addTopic(base, 'org');
    expect(added.draft.tabs.org.topics.at(-1)).toMatchObject({ rid: added.rid, id: null, name: 'Topic mới' });
    const named = setTopic(added.draft, 'org', added.rid, { name: 'Phối hợp', desc: 'mô tả' });
    const level = rid(base, 'PE2');
    const withReq = addTopicReq(named, 'org', added.rid, level);
    const typed = setTopicReq(
      withReq,
      'org',
      added.rid,
      level,
      withReq.tabs.org.topics.at(-1)!.req[level]![0]!.rid,
      'Yêu cầu mới',
    );
    const sent = inputOf(typed).tabs.org.topics.at(-1);
    expect(sent).toMatchObject({ id: null, name: 'Phối hợp', desc: 'mô tả' });
    expect(sent?.req.PE2).toEqual([{ text: 'Yêu cầu mới', origKey: null }]);
    const { view } = editor(typed, { open: added.rid });
    expect(view.topics.at(-1)?.expanded).toBe('true');
    expect(view.topics.at(-1)?.toggleLabel).toBe('Thu gọn');
    expect(view.topicTitle).toBe('TOPIC · 3');
    expect(view.topics.at(-1)?.reqs[0]?.items[0]?.aria).toBe('Yêu cầu 1 · PE2 · Phối hợp');
    expect(removeTopic(typed, 'org', added.rid).tabs.org.topics).toHaveLength(2);
  });

  it('reorders levels and toggles the levels of a tab', () => {
    const base = draftOf(CRITERIA);
    const moved = moveLevel(base, rid(base, 'PE3'), -1);
    expect(moved.levels.map((row) => row.name)).toEqual(['PE1+', 'PE3', 'PE2']);
    expect(moveLevel(base, rid(base, 'PE1+'), -1)).toBe(base);
    const off = toggleTabLevel(base, 'org', rid(base, 'PE3'));
    expect(off.tabs.org.levels).toEqual([rid(base, 'PE2')]);
    const on = toggleTabLevel(off, 'org', rid(base, 'PE3'));
    expect(on.tabs.org.levels).toEqual([rid(base, 'PE2'), rid(base, 'PE3')]);
    const added = addLevel(addLevel(base));
    expect(added.levels.slice(-2).map((row) => row.name)).toEqual(['Bậc mới', 'Bậc mới 2']);
  });

  it('lists the first problem and keeps saving disabled while there is one', () => {
    const base = draftOf(CRITERIA);
    const { view } = editor(renameLevel(base, rid(base, 'PE3'), 'PE2'));
    expect(view.problem).toBe('Hai bậc trùng tên: PE2');
    expect(view.saveDisabled).toBe('true');
    const save = editor(renameLevel(base, rid(base, 'PE3'), 'PE2'));
    save.view.save();
    expect(save.ops.save).not.toHaveBeenCalled();
  });

  it('saves a change that is valid', () => {
    const base = draftOf(CRITERIA);
    const { view, ops } = editor(renameLevel(base, rid(base, 'PE3'), 'L3'));
    view.save();
    expect(ops.save).toHaveBeenCalledTimes(1);
    view.reset();
    expect(ops.reset).toHaveBeenCalledTimes(1);
  });

  it('shows the server error after a failed save', () => {
    const base = draftOf(CRITERIA);
    const { view } = editor(renameLevel(base, rid(base, 'PE3'), 'L3'), {
      error: 'Đang chạy đánh giá. Lưu bộ tiêu chí sau khi lần đánh giá xong.',
    });
    expect(view.hasProblem).toBe(true);
    expect(view.problem).toContain('Đang chạy đánh giá');
  });

  it('sends every edit to the draft', () => {
    const base = draftOf(CRITERIA);
    const { view, ops } = editor(base);
    view.levels[1]?.onName('L2');
    expect(vi.mocked(ops.setDraft).mock.calls[0]?.[0].levels[1]?.name).toBe('L2');
    view.tabs[1]?.pick();
    expect(ops.setTab).toHaveBeenCalledWith('prod');
    view.topics[0]?.toggle();
    expect(ops.setOpen).toHaveBeenCalledWith(base.tabs.org.topics[0]?.rid);
  });
});

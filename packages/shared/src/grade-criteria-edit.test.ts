import { describe, expect, it } from 'vitest';
import {
  CriteriaEditError,
  criteriaEditProblems,
  criteriaKeys,
  planCriteriaChange,
  type GradeCriteriaEdit,
} from './grade-criteria-edit.js';
import { unknownReportVars } from './grade-report.js';
import { gradeCriteriaSchema, type GradeCriteria } from './grade.js';

const OLD: GradeCriteria = {
  levels: ['A', 'B', 'C'],
  tracks: ['Dev', 'BSE'],
  tabs: {
    org: {
      name: 'Org',
      levels: ['A', 'B'],
      principle: 'p',
      topics: [
        { id: 'o1', name: 'Topic 1', desc: '', req: { A: ['x', 'y'], B: ['z'] } },
        { id: 'o2', name: 'Topic 2', desc: '', req: { A: ['w'] } },
      ],
    },
    prod: {
      name: 'Prod',
      levels: ['C'],
      principle: '',
      topics: [{ id: 'p1', name: 'Topic P', desc: '', req: { C: ['v'] } }],
    },
  },
};

/** The editor's draft of the criteria as they are: every row and requirement carries what it had. */
function editOf(criteria: GradeCriteria, revision = 0): GradeCriteriaEdit {
  const tab = (key: 'org' | 'prod'): GradeCriteriaEdit['tabs']['org'] => ({
    name: criteria.tabs[key].name,
    levels: [...criteria.tabs[key].levels],
    principle: criteria.tabs[key].principle,
    topics: criteria.tabs[key].topics.map((topic) => ({
      id: topic.id,
      name: topic.name,
      desc: topic.desc,
      req: Object.fromEntries(
        Object.entries(topic.req).map(([level, texts]) => [
          level,
          texts.map((text, index) => ({ text, origKey: `${topic.id}|${level}|${index}` })),
        ]),
      ),
    })),
  });
  return {
    revision,
    levels: criteria.levels.map((name) => ({ from: name, name })),
    tracks: criteria.tracks.map((name) => ({ from: name, name })),
    tabs: { org: tab('org'), prod: tab('prod') },
  };
}

const ME = { name: 'Tôi', level: 'B', track: 'Dev' };

describe('planCriteriaChange', () => {
  it('changes nothing for the criteria as they are', () => {
    const change = planCriteriaChange(OLD, editOf(OLD));
    expect(change.keyMap).toEqual({});
    expect(change.levelRenames).toEqual({});
    expect(change.trackRenames).toEqual({});
    expect(change.removedTopics).toEqual([]);
    expect(change.criteria).toEqual(OLD);
    expect(gradeCriteriaSchema.safeParse(change.criteria).success).toBe(true);
  });

  it('follows a renamed level in every requirement key', () => {
    const input = editOf(OLD);
    input.levels[1] = { from: 'B', name: 'L2' };
    input.tabs.org.levels = ['A', 'L2'];
    input.tabs.org.topics[0]!.req.L2 = input.tabs.org.topics[0]!.req.B!;
    delete input.tabs.org.topics[0]!.req.B;
    const change = planCriteriaChange(OLD, input);
    expect(change.levelRenames).toEqual({ B: 'L2' });
    expect(change.criteria.levels).toEqual(['A', 'L2', 'C']);
    expect(change.criteria.tabs.org.levels).toEqual(['A', 'L2']);
    expect(change.keyMap).toEqual({ 'o1|B|0': 'o1|L2|0' });
  });

  it('keeps the data of a requirement whose wording was fixed', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A![0]!.text = 'x, fixed';
    const change = planCriteriaChange(OLD, input);
    expect(change.criteria.tabs.org.topics[0]!.req.A).toEqual(['x, fixed', 'y']);
    expect(change.keyMap).toEqual({});
  });

  it('keeps the data of requirements that were moved', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A!.reverse();
    const change = planCriteriaChange(OLD, input);
    expect(change.keyMap).toEqual({ 'o1|A|0': 'o1|A|1', 'o1|A|1': 'o1|A|0' });
  });

  it('keeps the data when a requirement is rewritten and moved at once', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A = [
      { text: 'something else entirely', origKey: 'o1|A|1' },
      { text: 'brand new', origKey: null },
    ];
    const change = planCriteriaChange(OLD, input);
    expect(change.keyMap).toEqual({ 'o1|A|1': 'o1|A|0', 'o1|A|0': null });
  });

  it('drops a requirement that was removed and moves the one after it up', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A!.shift();
    const change = planCriteriaChange(OLD, input);
    expect(change.keyMap).toEqual({ 'o1|A|0': null, 'o1|A|1': 'o1|A|0' });
  });

  it('gives a requirement without origKey no data, and drops empty ones', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A = [
      { text: 'fresh', origKey: null },
      { text: '   ', origKey: 'o1|A|0' },
    ];
    const change = planCriteriaChange(OLD, input);
    expect(change.criteria.tabs.org.topics[0]!.req.A).toEqual(['fresh']);
    expect(change.keyMap).toEqual({ 'o1|A|0': null, 'o1|A|1': null });
  });

  it('ignores an origKey that is unknown, from another topic, or used twice', () => {
    const input = editOf(OLD);
    input.tabs.org.topics[0]!.req.A = [
      { text: 'a', origKey: 'o1|A|9' },
      { text: 'b', origKey: 'o2|A|0' },
      { text: 'c', origKey: 'o1|A|1' },
      { text: 'd', origKey: 'o1|A|1' },
    ];
    const change = planCriteriaChange(OLD, input);
    expect(change.keyMap['o1|A|1']).toBe('o1|A|2');
    expect(change.keyMap['o1|A|0']).toBeNull();
    expect(change.keyMap['o2|A|0']).toBeUndefined();
  });

  it('drops every requirement of a removed topic or tab level', () => {
    const input = editOf(OLD);
    input.tabs.org.topics.pop();
    input.tabs.org.levels = ['A'];
    const change = planCriteriaChange(OLD, input);
    expect(change.removedTopics).toEqual(['o2']);
    expect(change.keyMap['o2|A|0']).toBeNull();
    expect(change.keyMap['o1|B|0']).toBeNull();
    expect(change.keyMap['o1|A|0']).toBeUndefined();
  });

  it('gives a new topic a fresh id, never an old one', () => {
    const input = editOf(OLD);
    input.tabs.org.topics.push(
      { id: null, name: 'New', desc: '', req: { A: [{ text: 'n', origKey: null }] } },
      { id: 'o1', name: 'Dup', desc: '', req: {} },
      { id: 'zz9', name: 'Odd', desc: '', req: {} },
    );
    const change = planCriteriaChange(OLD, input);
    const ids = change.criteria.tabs.org.topics.map((topic) => topic.id);
    expect(ids.slice(0, 2)).toEqual(['o1', 'o2']);
    expect(new Set(ids).size).toBe(5);
    expect(ids[2]).toMatch(/^o\d+$/);
    expect(['o1', 'o2', 'p1']).not.toContain(ids[2]);
    expect(ids[3]).not.toBe('o1');
  });

  it('takes the first id after the highest one when topics were removed', () => {
    const input = editOf(OLD);
    input.tabs.org.topics = [
      { id: 'o1', name: 'Topic 1', desc: '', req: {} },
      { id: null, name: 'New', desc: '', req: {} },
    ];
    expect(planCriteriaChange(OLD, input).criteria.tabs.org.topics[1]!.id).toBe('o3');
  });

  it('renames a track and swaps two names without losing the members', () => {
    const input = editOf(OLD);
    input.tracks = [
      { from: 'Dev', name: 'BSE' },
      { from: 'BSE', name: 'Dev' },
    ];
    expect(planCriteriaChange(OLD, input).trackRenames).toEqual({ Dev: 'BSE', BSE: 'Dev' });
  });

  it('rejects criteria the schema refuses', () => {
    const input = editOf(OLD);
    input.levels[0] = { from: 'A', name: 'A|1' };
    input.tabs.org.levels = ['A|1', 'B'];
    expect(() => planCriteriaChange(OLD, input)).toThrow(CriteriaEditError);
  });

  it('lists every key of the criteria', () => {
    expect([...criteriaKeys(OLD)].sort()).toEqual(['o1|A|0', 'o1|A|1', 'o1|B|0', 'o2|A|0', 'p1|C|0'].sort());
  });
});

describe('criteriaEditProblems', () => {
  it('reports empty, duplicate and forbidden names', () => {
    const input = editOf(OLD);
    input.levels[0] = { from: 'A', name: ' ' };
    expect(criteriaEditProblems(input, [], OLD)).toContain('Tên bậc không được để trống');
    input.levels[0] = { from: 'A', name: 'B' };
    expect(criteriaEditProblems(input, [], OLD)).toContain('Hai bậc trùng tên: B');
    input.levels[0] = { from: 'A', name: 'a|b' };
    expect(criteriaEditProblems(input, [], OLD)).toContain('Tên bậc không được chứa dấu |');
    const tracks = editOf(OLD);
    tracks.tracks = [
      { from: 'Dev', name: 'Dev' },
      { from: null, name: 'Dev' },
    ];
    expect(criteriaEditProblems(tracks, [], OLD)).toContain('Hai track trùng tên: Dev');
    tracks.tracks = [];
    expect(criteriaEditProblems(tracks, [], OLD)[0]).toBe('Cần ít nhất một track');
  });

  it('refuses to drop a level or track a member uses', () => {
    const input = editOf(OLD);
    input.levels.splice(1, 1);
    expect(criteriaEditProblems(input, [ME], OLD)).toContain('Không bỏ được bậc B: Tôi đang ở bậc này');
    const tracks = editOf(OLD);
    tracks.tracks = [{ from: 'BSE', name: 'BSE' }];
    expect(criteriaEditProblems(tracks, [ME], OLD)).toContain(
      'Không bỏ được track Dev: Tôi đang thuộc track này',
    );
    expect(criteriaEditProblems(editOf(OLD), [ME], OLD)).toEqual([]);
  });

  it('lets a member follow a renamed level', () => {
    const input = editOf(OLD);
    input.levels[1] = { from: 'B', name: 'L2' };
    input.tabs.org.levels = ['A', 'L2'];
    expect(criteriaEditProblems(input, [ME], OLD)).toEqual([]);
  });

  it('needs a level and a topic in each tab, and at most 12 requirements per level', () => {
    const input = editOf(OLD);
    input.tabs.org.levels = [];
    input.tabs.prod.topics = [];
    input.tabs.org.topics[0]!.req.A = Array.from({ length: 13 }, (_, i) => ({
      text: `r${i}`,
      origKey: null,
    }));
    input.tabs.org.topics[1]!.name = ' ';
    const problems = criteriaEditProblems(input, [], OLD);
    expect(problems).toContain('Mục Org cần ít nhất một bậc có tiêu chí');
    expect(problems).toContain('Mục Prod cần ít nhất một topic');
    expect(problems).toContain('Topic “Topic 1” có hơn 12 yêu cầu ở bậc A');
    expect(problems).toContain('Topic #2 của mục Org chưa có tên');
  });

  it('refuses a tab level that is not in the list of levels', () => {
    const input = editOf(OLD);
    input.tabs.org.levels = ['A', 'nope'];
    expect(criteriaEditProblems(input, [], OLD)).toContain('Mục Org có bậc không có trong danh sách bậc');
  });
});

describe('criteriaEditProblems limits and members', () => {
  it('does not let a member on a level or track the criteria no longer have block every save', () => {
    const lost = { name: 'Bạn', level: 'ZZ', track: 'Ops' };
    expect(criteriaEditProblems(editOf(OLD), [lost], OLD)).toEqual([]);
    expect(criteriaEditProblems(editOf(OLD), [lost, ME], OLD)).toEqual([]);
    // A level that is still there and used is still protected.
    const dropB = editOf(OLD);
    dropB.levels.splice(1, 1);
    expect(criteriaEditProblems(dropB, [lost, ME], OLD)).toContain('Không bỏ được bậc B: Tôi đang ở bậc này');
  });

  it('checks every length the server keeps, in Vietnamese', () => {
    const input = editOf(OLD);
    input.levels[0] = { from: 'A', name: 'x'.repeat(201) };
    input.tracks[0] = { from: 'Dev', name: 'y'.repeat(201) };
    input.tabs.org.name = 'z'.repeat(201);
    input.tabs.org.principle = 'p'.repeat(4001);
    const topic = input.tabs.org.topics[0]!;
    topic.name = 'n'.repeat(201);
    topic.desc = 'd'.repeat(601);
    topic.req.A![0]!.text = 'r'.repeat(601);
    const problems = criteriaEditProblems(input, [], OLD);
    expect(problems).toEqual(
      expect.arrayContaining([
        'Tên bậc quá dài (tối đa 200 ký tự)',
        'Tên track quá dài (tối đa 200 ký tự)',
        'Tên mục quá dài (tối đa 200 ký tự)',
        expect.stringContaining('quá dài (tối đa 4000 ký tự)'),
        expect.stringContaining('quá dài (tối đa 200 ký tự)'),
        expect.stringContaining('Mô tả topic'),
        expect.stringContaining('Yêu cầu của topic'),
      ]),
    );
    expect(problems.every((text) => !/[a-z]+ must|too_big|String/.test(text))).toBe(true);
    // What sits exactly on the limit is fine.
    const edge = editOf(OLD);
    edge.tabs.org.principle = 'p'.repeat(4000);
    edge.tabs.org.topics[0]!.req.A![0]!.text = 'r'.repeat(600);
    expect(criteriaEditProblems(edge, [], OLD)).toEqual([]);
  });

  it('refuses a name that spans several lines', () => {
    const input = editOf(OLD);
    input.levels[0] = { from: 'A', name: 'A\nB' };
    input.tracks[0] = { from: 'Dev', name: 'De\nv' };
    input.tabs.org.name = 'Org\nx';
    input.tabs.org.topics[0]!.name = 'Topic\n1';
    const problems = criteriaEditProblems(input, [], OLD);
    expect(problems).toEqual(
      expect.arrayContaining([
        'Tên bậc không được xuống dòng',
        'Tên track không được xuống dòng',
        expect.stringContaining('Tên mục'),
        expect.stringContaining('không được xuống dòng'),
      ]),
    );
    expect(problems.filter((text) => text.includes('xuống dòng'))).toHaveLength(4);
  });
});

describe('unknownReportVars', () => {
  it('lists unknown names once, in order', () => {
    expect(unknownReportVars('{ky} {abc} {abc} {x_y} {level}')).toEqual(['abc', 'x_y']);
    expect(unknownReportVars('no variables')).toEqual([]);
  });
});

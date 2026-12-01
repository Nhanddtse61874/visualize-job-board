import type {
  GradeAction,
  GradeCriteria,
  GradeMember,
  GradeSources,
  GradeState,
  GradeTopic,
  LogsOverview,
} from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  INITIAL_GRADE_UI,
  buildGradeView,
  displayDate,
  formatRanAt,
  quickRanges,
  type GradeActions,
  type GradeUiState,
} from './grade.view';

const NOW = new Date(2026, 10, 20, 10, 15);
const LEVELS = ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'];
const OL = ['PE2', 'PE3', 'PE4'];
const PL = ['PE1+', 'PE2+', 'PE3+'];

function topic(id: string, levels: string[], explicit: Record<string, string[]> = {}): GradeTopic {
  const req: Record<string, string[]> = {};
  for (const level of levels) req[level] = explicit[level] ?? [`Yêu cầu ${level} của ${id}`];
  return { id, name: `Topic ${id}`, desc: `Mô tả ${id}`, req };
}

const CRITERIA: GradeCriteria = {
  levels: LEVELS,
  tracks: ['Dev', 'BSE'],
  tabs: {
    org: {
      name: 'Organization',
      levels: OL,
      principle: 'Nguyên tắc tổ chức',
      topics: [
        topic('o1', OL, { PE2: ['Phối hợp trong team', 'Chia sẻ thông tin'], PE3: ['Kết nối nhiều team'] }),
        topic('o2', OL),
        topic('o3', OL),
        topic('o4', ['PE3', 'PE4']),
        ...['o5', 'o6', 'o7', 'o8', 'o9', 'o10', 'o11'].map((id) => topic(id, OL)),
      ],
    },
    prod: {
      name: 'Production',
      levels: PL,
      principle: 'Nguyên tắc sản phẩm',
      topics: Array.from({ length: 12 }, (_, index) => topic(`p${index + 1}`, PL)),
    },
  },
};

const me: GradeMember = {
  id: 'me',
  name: 'Tôi',
  track: 'Dev',
  level: 'PE2',
  full: true,
  color: '#5B9BFF',
  window: null,
  scores: {
    o1: { cur: 3, target: 4 },
    o2: { cur: 4, target: 4 },
    o3: { cur: 2, target: 4 },
    o4: { cur: null, target: null },
    o5: { cur: 5, target: 4 },
  },
  oneOnOnes: [],
  extract: null,
};

const minhAnh: GradeMember = {
  id: 'm1',
  name: 'Minh Anh',
  track: 'Dev',
  level: 'PE2+',
  full: false,
  color: '#B3A6FF',
  window: null,
  scores: { o1: { cur: 3, target: 3 } },
  oneOnOnes: [
    {
      id: 'a',
      date: '2026-11-19',
      file: '1on1_minh-anh_20261119.md',
      review: [
        { text: 'Hoàn thành tài liệu API lobby', state: 'done' },
        { text: 'Review chéo 2 PR mỗi tuần', state: 'active' },
      ],
      next: ['Dẫn buổi sharing về testing trong tháng 12'],
      notes: ['Muốn thử vai trò mentor'],
    },
    { id: 'b', date: '2026-11-05', file: '1on1_minh-anh_20261105.md', review: [], next: [], notes: [] },
    { id: 'c', date: '2026-09-20', file: '1on1_minh-anh_20260920.md', review: [], next: [], notes: [] },
  ],
  extract: null,
};

const step = (id: string, phase: 'P' | 'D' | 'C' | 'A' | '•', topicId: string | null) => ({
  id,
  phase,
  text: `Bước ${id}`,
  cite: `file.md › ${id}`,
  topic: topicId,
});
const action = (
  id: string,
  srcType: GradeAction['srcType'],
  topics: (string | null)[],
  phase: 'P' | '•' = '•',
): GradeAction => ({
  id,
  name: `Action ${id}`,
  srcType,
  src: `${srcType}_${id}_20261119.md`,
  extracting: false,
  steps: topics.map((topicId, index) => step(`${id}s${index + 1}`, phase, topicId)),
});

/** The topic sequences of the actions drawn in the design. */
const DESIGN_LINKS: GradeAction[] = [
  action('a5', 'log', ['o6', 'p3', 'p4']),
  action('a3', 'plan', ['p4', 'o1', 'o4'], 'P'),
  action('a4', 'log', ['o4', 'o11']),
  action('a1', 'plan', ['p3', 'p2', 'p8', 'o5', null], 'P'),
  action('a2', 'plan', ['p6', 'o3', 'p1', null], 'P'),
  action('a6', 'plan', ['o7', 'o2'], 'P'),
  action('a7', 'note', ['p12', 'p11']),
];

function state(change: Partial<GradeState> = {}): GradeState {
  return {
    rev: 1,
    period: { id: 'FY2026_2nd', from: '2026-10-01', to: '2027-03-31', label: '10/2026 – 03/2027' },
    previousPeriod: { id: 'FY2026_1st', from: '2026-04-01', to: '2026-09-30', label: '04/2026 – 09/2026' },
    criteria: CRITERIA,
    criteriaIsSample: true,
    criteriaRev: 0,
    criteriaUsage: { reqKeys: [], topicIds: [] },
    members: [me, minhAnh],
    evaluation: {
      running: false,
      runNo: 3,
      ranAt: new Date(2026, 10, 18, 21, 30).toISOString(),
      results: {
        'o1|PE2|0': {
          status: 'met',
          evidence: [
            { file: 'meeting_sprint-review-22_20261113.md', date: '13/11', quote: 'Điều phối 3 team.' },
            { file: 'note_khong-ngay.md', date: '', quote: 'Ghi chú.' },
          ],
          summary: ['Đã điều phối 3 team'],
        },
        'o1|PE2|1': {
          status: 'weak',
          evidence: [{ file: 'plan_lobby-load_20261119.md', date: '19/11', quote: 'Có ghi chú.' }],
          summary: ['Đã có ghi chú'],
        },
      },
      proposals: {},
      threads: {},
      notes: { o1: 'Note đã lưu' },
      reqNotes: {},
    },
    report: { template: null },
    classifying: false,
    links: { FY2026_2nd: DESIGN_LINKS, FY2026_1st: [action('b1', 'plan', ['p3', 'p7', 'p1'], 'P')] },
    ...change,
  };
}

const LOGS: LogsOverview = {
  inbox: ['Ghi am hop 18-11.vtt', 'export_jira_nov.csv'],
  folders: { meeting: 14, sharing: 3, oneonone: 6, plan: 9, note: 5, agent: 12, tool: 8, grade: 3 },
};
const SOURCES: GradeSources = {
  plan: [
    { src: 'plan_moi_20261120.md', name: 'Plan mới', steps: 3 },
    { src: 'plan_a1_20261119.md', name: 'Đã dùng', steps: 5 },
  ],
  log: [{ src: 'meeting_incident_20261103.md', name: 'Xử lý sự cố', steps: null }],
  note: [],
};

function actions(): GradeActions {
  return {
    setUi: vi.fn(),
    addMember: vi.fn(),
    setWindow: vi.fn(),
    setScore: vi.fn(),
    setNote: vi.fn(),
    setReqNote: vi.fn(),
    setMember: vi.fn(),
    exportReport: vi.fn(),
    openReportSettings: vi.fn(),
    runEval: vi.fn(),
    acceptProposal: vi.fn(),
    dismissProposal: vi.fn(),
    acceptAll: vi.fn(),
    sendThread: vi.fn(),
    requestMap: vi.fn(),
    extract: vi.fn(),
    saveExtract: vi.fn(),
    dismissExtract: vi.fn(),
    classify: vi.fn(),
    addAction: vi.fn(),
    removeAction: vi.fn(),
    setStepTopic: vi.fn(),
  };
}

function build(data: GradeState = state(), ui: Partial<GradeUiState> = {}, act: GradeActions = actions()) {
  return { v: buildGradeView(data, LOGS, SOURCES, { ...INITIAL_GRADE_UI, ...ui }, NOW, act), act };
}

describe('header and members', () => {
  it('names the period after the member and shows the last run', () => {
    const { v } = build();
    expect(v.periodName).toBe('FY2026_2nd_toi');
    expect(v.periodLine).toBe(' · 10/2026 – 03/2027 · nội dung tiêu chí đang là mẫu');
    expect(v.runChip.label).toBe('Lần đánh giá #3 · 18/11 21:30');
    expect(v.runLabel).toBe('Chạy đánh giá');
    expect(v.isMe).toBe(true);

    expect(build(state(), { member: 'm1' }).v.periodName).toBe('FY2026_2nd_minh-anh');
    expect(build(state({ criteriaIsSample: false })).v.periodLine).toBe(' · 10/2026 – 03/2027');
  });

  it('shows the running session of the design while the Supervisor works', () => {
    const data = state();
    data.evaluation.running = true;
    const { v, act } = build(data);
    expect(v.runChip.label).toBe('Session G-4 · đang đánh giá 23 topic…');
    expect(v.runChip.dot).toContain('animation:dcpulsep 1.2s ease-out infinite');
    expect(v.runLabel).toBe('Đang đánh giá…');
    expect(v.runBtnStyle).toContain('background:#262B36;color:#C9B8FF');
    v.runEval();
    expect(act.runEval).not.toHaveBeenCalled();
  });

  it('says so when nothing was evaluated yet', () => {
    const data = state();
    data.evaluation = { ...data.evaluation, runNo: 0, ranAt: null };
    const { v, act } = build(data);
    expect(v.runChip.label).toBe('Chưa có lần đánh giá nào');
    v.runEval();
    expect(act.runEval).toHaveBeenCalledOnce();
  });

  it('lists members with their mode and the selected one highlighted', () => {
    const { v, act } = build();
    expect(v.members.map((m) => [m.initial, m.name, m.meta, m.pressed])).toEqual([
      ['T', 'Tôi', 'Dev · PE2 · đầy đủ', true],
      ['M', 'Minh Anh', 'Dev · PE2+ · 1on1', false],
    ]);
    expect(v.members[0]?.style).toContain(
      'border:1px solid #5B9BFF;box-shadow:0 0 0 3px rgba(91,155,255,0.2)',
    );
    expect(v.members[1]?.avatarStyle).toContain('color:#B3A6FF;background:rgba(179,166,255,0.16)');
    expect(v.modeChip.label).toBe('Đầy đủ · agent + evidence + yêu cầu');
    v.members[1]?.pick();
    expect(act.setUi).toHaveBeenCalledWith(
      expect.objectContaining({
        member: 'm1',
        openNote: null,
        openThread: null,
        openEv: null,
        ooPage: 0,
        ooFrom: '',
        ooTo: '',
      }),
    );
    expect(build(state(), { member: 'm1' }).v.modeChip.label).toBe('Gọn · điểm + note từ 1on1');
  });

  it('defaults the evaluation window to the previous, current and next level', () => {
    const { v, act } = build();
    expect(v.windowChips.map((w) => [w.label, w.pressed])).toEqual([
      ['PE1+ · trước', true],
      ['PE2 · hiện tại', true],
      ['PE2+ · sau', true],
      ['PE3', false],
      ['PE3+', false],
      ['PE4', false],
    ]);
    v.windowChips[3]?.toggle();
    expect(act.setWindow).toHaveBeenLastCalledWith('me', ['PE1+', 'PE2', 'PE2+', 'PE3']);
    v.windowChips[0]?.toggle();
    expect(act.setWindow).toHaveBeenLastCalledWith('me', ['PE2', 'PE2+']);
  });

  it('offers the tracks and levels of the criteria in the add-member form', () => {
    const { v, act } = build(state(), { showAddMember: true, newName: '  Thu Trang ' });
    expect(v.tracks).toEqual(['Dev', 'BSE']);
    expect(v.levels).toEqual(LEVELS);
    expect([v.newTrack, v.newLevel]).toEqual(['Dev', 'PE2']);
    v.addMember();
    expect(act.addMember).toHaveBeenCalledWith('Thu Trang', 'Dev', 'PE2');
    expect(act.setUi).toHaveBeenCalledWith({ showAddMember: false, newName: '' });

    const empty = build(state(), { newName: '   ' });
    empty.v.addMember();
    expect(empty.act.addMember).not.toHaveBeenCalled();
  });
});

describe('tabs and scores', () => {
  it('frames the selected tab in its colour', () => {
    const { v, act } = build();
    expect(v.tabs.map((tb) => [tb.name, tb.count, tb.selected])).toEqual([
      ['Organization', '11 topic', true],
      ['Production', '12 topic', false],
    ]);
    expect(v.tabFrame.bodyStyle).toContain('background:#141A25;border:1px solid rgba(127,178,255,0.6)');
    expect(v.tabName).toBe('Organization');
    v.tabs[1]?.pick();
    expect(act.setUi).toHaveBeenCalledWith({ tab: 'prod', openNote: null, openThread: null, openEv: null });

    const prod = build(state(), { tab: 'prod' }).v;
    expect(prod.tabFrame.lineColor).toBe('rgba(179,166,255,0.4)');
    expect(prod.topicCount).toBe('12');
    expect(prod.principle).toBe('Nguyên tắc sản phẩm');
  });

  it('builds one column per topic with gap, met requirements and badge colours', () => {
    const { v } = build();
    const [o1, o2, o3, o4, o5] = v.cols;
    expect([o1?.idx, o1?.curNum, o1?.target, o1?.gap, o1?.metText]).toEqual(['1', '3', '4', '−1', '1/2']);
    expect([o2?.gap, o3?.gap, o4?.gap, o5?.gap]).toEqual(['Đạt', '−2', '—', '+1']);
    expect(o4?.curNum).toBe('—');
    expect(o4?.roles).toEqual(['—']);
    expect(o4?.metText).toBe('—');
    expect(o1?.roles).toEqual(['PE2']);
    // reached: green · two or more below target: amber · otherwise blue · no score: grey
    expect(o2?.numStyle).toContain('color:#7FE3B4');
    expect(o3?.numStyle).toContain('color:#F7CC74');
    expect(o1?.numStyle).toContain('color:#A9CBFF');
    expect(o4?.numStyle).toContain('color:#8A93A2');
    expect(o1?.metStyle).toContain('color:#9CC2FF');
    expect(o2?.metStyle).toContain('color:#FF8F8F');
    expect(o1?.pressed).toBe(true);
    expect(o1?.headStyle).toContain('border-top:3px solid #7FB2FF');
    expect(v.gridMinStyle).toBe('min-width:1356px');
    expect(v.rowStyle).toContain('grid-template-columns:124px repeat(11, minmax(112px, 1fr))');
    expect(v.scoreHint).toBe(
      'Bấm vào số để đổi điểm · bấm tên topic để xem chi tiết · cuộn ngang để xem hết',
    );
  });

  it('cycles the current score 1→5→1 and sets or clears the target', () => {
    const { v, act } = build();
    v.cols[0]?.cycle();
    expect(act.setScore).toHaveBeenLastCalledWith('me', 'o1', { cur: 4 });
    v.cols[4]?.cycle();
    expect(act.setScore).toHaveBeenLastCalledWith('me', 'o5', { cur: 1 });
    v.cols[3]?.cycle();
    expect(act.setScore).toHaveBeenLastCalledWith('me', 'o4', { cur: 1 });
    v.cols[0]?.onTarget('5');
    expect(act.setScore).toHaveBeenLastCalledWith('me', 'o1', { target: 5 });
    v.cols[0]?.onTarget('');
    expect(act.setScore).toHaveBeenLastCalledWith('me', 'o1', { target: null });
  });

  it('averages scores per role over the topics that have requirements at that level', () => {
    const { v } = build();
    expect(v.roleAvgs.map((ra) => [ra.level, ra.rel, ra.applies])).toEqual([
      ['PE1+', 'Level trước', false],
      ['PE2', 'Level hiện tại', true],
      ['PE2+', 'Level sau', false],
    ]);
    const pe2 = v.roleAvgs[1];
    // o1 3→4, o2 4→4, o3 2→4, o5 5→4 (o4 has no PE2 requirement)
    expect([pe2?.cur, pe2?.target, pe2?.gap]).toEqual(['3.50', '4.00', 'thiếu 0.50']);
    expect(pe2?.n).toBe('10/11 topic có yêu cầu ở PE2 · tổng / 10');
    expect(pe2?.cardStyle).toContain('rgba(91,155,255,0.45)');
    expect(v.roleAvgs[0]?.cardStyle).toContain(';opacity:0.6');
    expect(v.kpis.map((k) => [k.label, k.value])).toEqual([
      ['Topic đạt mục tiêu', '2/11'],
      ['Yêu cầu đã đạt', '1/11'],
    ]);
  });

  it('shows proposals only for the user and lets each be accepted or dismissed', () => {
    const data = state();
    data.evaluation.proposals = { o1: { score: 4, conf: '72%', reason: 'Đạt đủ 2 yêu cầu PE2.' } };
    const { v, act } = build(data);
    expect(v.hasProposals).toBe(true);
    expect(v.proposalCount).toBe('1');
    expect([v.cols[0]?.hasProp, v.cols[0]?.propScore, v.cols[1]?.noProp]).toEqual([true, '4', true]);
    expect(v.detail).toMatchObject({ hasProp: true, propScore: '4', propConf: '72%' });
    v.cols[0]?.accept();
    v.detail.dismiss();
    v.acceptAll();
    expect(act.acceptProposal).toHaveBeenCalledWith('o1');
    expect(act.dismissProposal).toHaveBeenCalledWith('o1');
    expect(act.acceptAll).toHaveBeenCalledOnce();

    const light = build(data, { member: 'm1' }).v;
    expect(light.hasProposals).toBe(false);
    expect(light.cols[0]?.hasProp).toBe(false);
  });

  it('draws the radar from the scores', () => {
    const { v } = build();
    expect(v.radar.rings).toHaveLength(5);
    expect(v.radar.axes).toHaveLength(11);
    expect(v.radar.axes[0]?.d).toBe('M 140 128 L 140.0 32.0');
    expect(v.radar.current.startsWith('M 140.0 70.4 L ')).toBe(true);
    expect(v.radar.target.startsWith('M 140.0 51.2 L ')).toBe(true);
    expect(v.radar.labels[0]).toMatchObject({ text: '1', x: '140.0', y: '21.6' });
    expect(v.radar.labels[0]?.style).toContain('fill:#9CC2FF');
    expect(v.radar.aria).toBe('Biểu đồ radar điểm hiện tại so với mục tiêu của 11 topic');
  });
});

describe('topic detail', () => {
  it('groups requirements by level with status, summary and evidence', () => {
    const { v, act } = build(state(), { openEv: 'o1|PE2|0#0' });
    expect(v.detail).toMatchObject({
      idx: '1',
      name: 'Topic o1',
      curNum: '3',
      target: '4/5',
      note: 'Note đã lưu',
    });
    expect(v.detail.groups.map((g) => [g.level, g.rel, g.met])).toEqual([
      ['PE2', 'Level hiện tại', '1/2 đạt'],
    ]);
    const [met, weak] = v.detail.groups[0]?.reqs ?? [];
    expect(met).toMatchObject({
      statusLabel: 'Đạt',
      summaryLabel: 'BẠN ĐÃ LÀM GÌ ĐỂ ĐẠT',
      hasQuote: true,
      quote: 'Điều phối 3 team.',
      quoteDate: '13/11 · meeting_sprint-review-22_20261113.md',
      canDiscuss: false,
    });
    expect(met?.cardStyle).toContain('border-left:3px solid #5FD49C');
    expect(met?.evs.map((e) => [e.file, e.expanded])).toEqual([
      ['meeting_sprint-review-22_20261113.md', true],
      ['note_khong-ngay.md', false],
    ]);
    met?.evs[0]?.toggle();
    expect(act.setUi).toHaveBeenLastCalledWith({ openEv: null });
    met?.evs[1]?.toggle();
    expect(act.setUi).toHaveBeenLastCalledWith({ openEv: 'o1|PE2|0#1' });
    expect(weak).toMatchObject({
      statusLabel: 'Chưa đủ evidence',
      summaryLabel: 'ĐÃ CÓ (CHƯA ĐỦ ĐỂ ĐẠT)',
      canDiscuss: true,
      hasQuote: false,
      threadBtn: 'Trao đổi với agent',
    });

    // evidence whose file has no date shows the file alone
    const second = build(state(), { openEv: 'o1|PE2|0#1' }).v.detail.groups[0]?.reqs[0];
    expect(second?.quoteDate).toBe('note_khong-ngay.md');
  });

  it('treats a requirement that was never evaluated as not met', () => {
    const { v } = build(state(), { topic: { org: 'o2', prod: null } });
    const requirement = v.detail.groups[0]?.reqs[0];
    expect(requirement).toMatchObject({
      statusLabel: 'Chưa đạt',
      hasEv: false,
      hasSummary: false,
      canDiscuss: true,
    });
    expect(requirement?.thread[0]?.text).toBe(
      'Mình chưa thấy evidence cho yêu cầu này trong kỳ. Bạn có hoạt động nào liên quan không? Hãy mô tả hoặc chỉ ra file log.',
    );
  });

  it('says when a topic has no requirement in the window', () => {
    const { v } = build(state(), { topic: { org: 'o4', prod: null } });
    expect(v.detail.noGroups).toBe(true);
    expect(v.detail.target).toBe('—');
  });

  it('runs the discussion thread of a requirement', () => {
    const data = state();
    data.evaluation.threads = {
      'o1|PE2|1': [
        { who: 'me', text: 'Mình có tài liệu thiết kế', pending: false },
        { who: 'agent', text: '', pending: true },
      ],
    };
    const { v, act } = build(data, { openThread: 'o1|PE2|1', threadText: '  thêm chi tiết  ' });
    const requirement = v.detail.groups[0]?.reqs[1];
    expect(requirement?.threadOpen).toBe(true);
    expect(requirement?.threadBtn).toBe('Đóng trao đổi');
    expect(requirement?.thread.map((m) => m.text)).toEqual([
      'Mình thấy evidence liên quan nhưng chưa đủ để kết luận đạt. Bạn có thêm kết quả cụ thể hoặc file log nào khác không?',
      'Mình có tài liệu thiết kế',
      'Đang trả lời…',
    ]);
    expect(requirement?.thread[1]?.style).toContain('align-self:flex-end');
    requirement?.send();
    expect(act.sendThread).toHaveBeenCalledWith('o1|PE2|1', 'thêm chi tiết');
    expect(act.setUi).toHaveBeenLastCalledWith({ threadText: '' });
    requirement?.requestMap();
    expect(act.requestMap).toHaveBeenCalledWith('o1|PE2|1');

    const closed = build(data).v.detail.groups[0]?.reqs[1];
    expect(closed?.threadBtn).toBe('Tiếp tục trao đổi (2)');
    const blank = build(data, { openThread: 'o1|PE2|1', threadText: '   ' });
    blank.v.detail.groups[0]?.reqs[1]?.send();
    expect(blank.act.sendThread).not.toHaveBeenCalled();
  });

  it('shows the note being typed before the stored one', () => {
    const { v, act } = build(state(), { noteDrafts: { o1: 'Đang gõ' } });
    expect(v.detail.note).toBe('Đang gõ');
    v.onNote('Đang gõ tiếp');
    expect(act.setNote).toHaveBeenCalledWith('o1', 'Đang gõ tiếp');
  });
});

describe('notes per requirement', () => {
  const noted = (by: 'me' | 'agent') =>
    state({
      evaluation: { ...state().evaluation, reqNotes: { 'o1|PE2|0': { text: 'Ý 1\nÝ 2', by } } },
    });

  it('shows the note of each requirement and who wrote it', () => {
    const { v, act } = build(noted('agent'));
    const [first, second] = v.detail.groups[0]?.reqs ?? [];
    expect(first).toMatchObject({
      hasNote: true,
      canAddNote: false,
      noteEditing: false,
      noteLabel: 'NOTE · AGENT MAP TỪ NOTE CHUNG',
      noteLines: ['Ý 1', 'Ý 2'],
    });
    expect(second).toMatchObject({ hasNote: false, canAddNote: true, noteEditing: false });
    expect(build(noted('me')).v.detail.groups[0]?.reqs[0]?.noteLabel).toBe('NOTE CỦA BẠN');

    second?.editNote();
    expect(act.setUi).toHaveBeenCalledWith({ openNote: 'o1|PE2|1' });
    second?.onNote('x');
    expect(act.setReqNote).toHaveBeenCalledWith('o1|PE2|1', 'x');
  });

  it('opens the editor of the requirement and closes it again', () => {
    const { v, act } = build(noted('agent'), { openNote: 'o1|PE2|0' });
    const first = v.detail.groups[0]?.reqs[0];
    expect(first).toMatchObject({
      noteEditing: true,
      hasNote: false,
      canAddNote: false,
      noteDraft: 'Ý 1\nÝ 2',
    });
    first?.closeNote();
    expect(act.setUi).toHaveBeenCalledWith({ openNote: null });
  });

  it('shows what is being typed as the note of the user', () => {
    const { v } = build(noted('agent'), { reqNoteDrafts: { 'o1|PE2|0': 'Tự viết' } });
    expect(v.detail.groups[0]?.reqs[0]).toMatchObject({
      noteLabel: 'NOTE CỦA BẠN',
      noteLines: ['Tự viết'],
      noteDraft: 'Tự viết',
    });
    const cleared = build(noted('agent'), { reqNoteDrafts: { 'o1|PE2|0': '' } }).v.detail.groups[0]?.reqs[0];
    expect(cleared).toMatchObject({ hasNote: false, canAddNote: true });
  });

  it('writes the note of the first topic when the selected one left the criteria', () => {
    const { v, act } = build(state(), { topic: { org: 'gone', prod: null } });
    expect(v.detail.idx).toBe('1');
    expect(v.detail.name).toBe(CRITERIA.tabs.org.topics[0]?.name);
    v.onNote('x');
    expect(act.setNote).toHaveBeenCalledWith(CRITERIA.tabs.org.topics[0]?.id, 'x');
  });

  it('labels the note of the topic as the general one', () => {
    expect(build().v.detail.note).toBe('Note đã lưu');
  });
});

describe('track, level and report', () => {
  it('changes the track and level of the selected member', () => {
    const { v, act } = build();
    expect(v.memberLevel).toBe('PE2');
    expect(v.memberTrack).toBe('Dev');
    expect(v.memberLevelAria).toBe('Level hiện tại của Tôi');
    expect(v.memberTrackAria).toBe('Track của Tôi');
    expect(v.trackOptions.map((op) => op.value)).toEqual(CRITERIA.tracks);
    expect(v.levelOptions.map((op) => op.value)).toEqual(CRITERIA.levels);
    expect(v.levelOptions.some((op) => op.disabled)).toBe(false);
    v.onMemberLevel('PE3');
    expect(act.setMember).toHaveBeenCalledWith('me', { level: 'PE3' });
    v.onMemberTrack('BSE');
    expect(act.setMember).toHaveBeenCalledWith('me', { track: 'BSE' });
    const other = build(state(), { member: 'm1' });
    expect(other.v.memberLevelAria).toBe('Level hiện tại của Minh Anh');
    other.v.onMemberLevel('PE3');
    expect(other.act.setMember).toHaveBeenCalledWith('m1', { level: 'PE3' });
  });

  it('shows a level or track the criteria no longer have, and lets the user pick a valid one', () => {
    const lost = { ...me, level: 'ZZ', track: 'Ops' };
    const { v, act } = build(state({ members: [lost, minhAnh] }));
    expect(v.memberLevel).toBe('ZZ');
    expect(v.levelOptions[0]).toEqual({
      value: 'ZZ',
      label: 'ZZ (không còn trong bộ tiêu chí)',
      disabled: true,
    });
    expect(v.levelOptions.slice(1).every((op) => !op.disabled)).toBe(true);
    expect(v.trackOptions[0]).toMatchObject({ value: 'Ops', disabled: true });
    v.onMemberLevel('PE3');
    expect(act.setMember).toHaveBeenCalledWith('me', { level: 'PE3' });
  });

  it('follows the template for the export button', () => {
    const without = build();
    expect(without.v.exportLabel).toBe('Xuất báo cáo · chưa có template');
    without.v.exportReport();
    expect(without.act.openReportSettings).toHaveBeenCalledTimes(1);
    expect(without.act.exportReport).not.toHaveBeenCalled();

    const withTemplate = build(state({ report: { template: '# {ky}' } }));
    expect(withTemplate.v.exportLabel).toBe('Xuất báo cáo');
    withTemplate.v.exportReport();
    expect(withTemplate.act.exportReport).toHaveBeenCalledTimes(1);
    expect(withTemplate.act.openReportSettings).not.toHaveBeenCalled();
  });

  it('says where the report went, or why it did not', () => {
    expect(build().v.hasExportNote).toBe(false);
    const done = build(state(), { reportNote: { ok: true, text: 'Đã xuất ~/x.md' } }).v;
    expect(done).toMatchObject({ hasExportNote: true, exportNote: 'Đã xuất ~/x.md' });
    expect(done.exportNoteStyle).toContain('#5FD49C');
    const failed = build(state(), { reportNote: { ok: false, text: 'Chưa có template' } }).v;
    expect(failed.exportNote).toBe('⚠ Chưa có template');
    expect(failed.exportNoteStyle).toContain('#F2B33D');
  });
});

describe('light member', () => {
  it('shows scores and 1on1 only', () => {
    const { v, act } = build(state(), { member: 'm1' });
    expect(v.isLight).toBe(true);
    expect(v.lightName).toBe('Minh Anh');
    expect(v.scoreHint).toBe('Nhập tay · căn cứ từ log 1on1 · bấm vào số để đổi điểm');
    expect(v.kpis[1]).toMatchObject({ label: '1on1 gần nhất', value: '19/11', sub: '2 buổi trong kỳ' });
    expect(v.cols[0]?.pressed).toBe(false);
    expect(v.cols[0]?.headStyle).toContain('cursor:default');
    v.cols[0]?.pick();
    expect(act.setUi).not.toHaveBeenCalled();
    v.cols[0]?.cycle();
    expect(act.setScore).toHaveBeenCalledWith('m1', 'o1', { cur: 4 });
    // PE2+ member: window PE2, PE2+, PE3
    expect(v.roleAvgs.map((ra) => ra.level)).toEqual(['PE2', 'PE2+', 'PE3']);
  });

  it('pages the 1on1 list by two and filters it by date', () => {
    const { v, act } = build(state(), { member: 'm1' });
    expect(v.oneOnOnes.map((entry) => entry.date)).toEqual(['19/11/2026', '05/11/2026']);
    expect(v.oneOnOnes[0]?.review.map((r) => [r.label, r.text])).toEqual([
      ['Xong', 'Hoàn thành tài liệu API lobby'],
      ['Đang làm', 'Review chéo 2 PR mỗi tuần'],
    ]);
    expect(v.oneOnOnes[0]?.dotStyle).toContain('border:2px solid #B3A6FF;box-shadow');
    expect(v.oneOnOnes[1]?.dotStyle).toContain('border:2px solid #4A5160');
    expect(v.opg).toMatchObject({ show: true, info: '1–2 / 3' });
    expect(v.opg.pages.map((p) => [p.label, p.current])).toEqual([
      ['1', 'page'],
      ['2', 'false'],
    ]);
    v.opg.next();
    expect(act.setUi).toHaveBeenLastCalledWith({ ooPage: 1 });
    v.opg.prev();
    expect(act.setUi).toHaveBeenCalledTimes(1);
    expect(v.orc.active).toBe(false);
    v.orc.onChange('2026-11-14', '2026-11-20');
    expect(act.setUi).toHaveBeenLastCalledWith({ ooFrom: '2026-11-14', ooTo: '2026-11-20', ooPage: 0 });

    const week = build(state(), { member: 'm1', ooFrom: '2026-11-14', ooTo: '2026-11-20' }).v;
    expect(week.oneOnOnes.map((entry) => entry.date)).toEqual(['19/11/2026']);
    expect(week.orc).toMatchObject({ active: true, empty: false, info: 'Tìm thấy 1/3' });
    expect(week.opg.show).toBe(false);
    const none = build(state(), { member: 'm1', ooFrom: '2027-01-01', ooTo: '' }).v;
    expect(none.orc.empty).toBe(true);
    expect(build(state(), { member: 'm1', ooPage: 1 }).v.oneOnOnes.map((entry) => entry.date)).toEqual([
      '20/09/2026',
    ]);
  });

  it('sorts the 1on1 list and keeps the newest one marked', () => {
    const { v, act } = build(state(), { member: 'm1', ooSort: 'asc' });
    expect(v.oneOnOnes.map((entry) => entry.date)).toEqual(['20/09/2026', '05/11/2026']);
    expect(v.oneOnOnes.every((entry) => !entry.dotStyle.includes('box-shadow'))).toBe(true);
    const last = build(state(), { member: 'm1', ooSort: 'asc', ooPage: 1 }).v;
    expect(last.oneOnOnes.map((entry) => entry.date)).toEqual(['19/11/2026']);
    expect(last.oneOnOnes[0]?.dotStyle).toContain('border:2px solid #B3A6FF;box-shadow');
    expect(v.osort.value).toBe('asc');
    v.osort.onChange('desc');
    expect(act.setUi).toHaveBeenLastCalledWith({ ooSort: 'desc', ooPage: 0 });
  });

  it('shows the page of a freshly saved 1on1, last when the oldest comes first', () => {
    const oldestFirst = build(state(), { member: 'm1', ooSort: 'asc' });
    oldestFirst.v.ex.apply();
    expect(oldestFirst.act.setUi).toHaveBeenLastCalledWith({
      extractOff: [],
      ooPage: Number.MAX_SAFE_INTEGER,
    });
  });

  it('computes the quick ranges from today and the period', () => {
    expect(quickRanges(NOW, { from: '2026-10-01', to: '2027-03-31' })).toEqual([
      { label: '7 ngày', from: '2026-11-14', to: '2026-11-20' },
      { label: 'Tháng này', from: '2026-11-01', to: '2026-11-30' },
      { label: 'Kỳ này', from: '2026-10-01', to: '2027-03-31' },
      { label: 'Tất cả', from: '', to: '' },
    ]);
  });

  it('lets the user pick which extracted lines to save', () => {
    const data = state();
    data.members = [
      me,
      {
        ...minhAnh,
        extract: {
          running: false,
          file: '1on1_minh-anh_20261120.md',
          date: '2026-11-20',
          items: [
            { kind: 'Review', text: 'Dẫn buổi sharing', state: 'active' },
            { kind: 'Next', text: 'Thử nhận 1 task thiết kế nhỏ', state: null },
            { kind: 'Lưu ý', text: 'Cần thêm thời gian', state: null },
          ],
        },
      },
    ];
    const { v, act } = build(data, { member: 'm1', extractOff: [1] });
    expect(v.hasExtract).toBe(true);
    expect(v.ex.file).toBe('1on1_minh-anh_20261120.md');
    expect(v.ex.items.map((item) => [item.kind, item.text, item.mark, item.pressed])).toEqual([
      ['Review', 'Dẫn buổi sharing · đang làm', '✓', true],
      ['Next', 'Thử nhận 1 task thiết kế nhỏ', '', false],
      ['Lưu ý', 'Cần thêm thời gian', '✓', true],
    ]);
    expect(v.ex.items[0]?.aria).toBe('Bỏ chọn: Dẫn buổi sharing · đang làm');
    v.ex.items[0]?.toggle();
    expect(act.setUi).toHaveBeenLastCalledWith({ extractOff: [1, 0] });
    v.ex.items[1]?.toggle();
    expect(act.setUi).toHaveBeenLastCalledWith({ extractOff: [] });
    v.ex.apply();
    expect(act.saveExtract).toHaveBeenCalledWith('m1', [0, 2]);
    v.ex.dismiss();
    expect(act.dismissExtract).toHaveBeenCalledWith('m1');
  });

  it('shows that the Assistant is still reading the log', () => {
    const data = state();
    data.members = [
      me,
      {
        ...minhAnh,
        extract: { running: true, file: '1on1_minh-anh_20261120.md', date: '2026-11-20', items: [] },
      },
    ];
    const { v, act } = build(data, { member: 'm1' });
    expect(v.extractLabel).toBe('Đang trích…');
    expect(v.hasExtract).toBe(false);
    v.extract();
    expect(act.extract).not.toHaveBeenCalled();
    const idle = build(state(), { member: 'm1' });
    expect(idle.v.extractLabel).toBe('Trích từ log 1on1');
    idle.v.extract();
    expect(idle.act.extract).toHaveBeenCalledWith('m1');
  });

  it('points to the logs folder when a member has no 1on1 yet', () => {
    const data = state();
    data.members = [me, { ...minhAnh, oneOnOnes: [] }];
    const { v } = build(data, { member: 'm1' });
    expect(v.noOneOnOne).toBe(true);
    expect(v.kpis[1]).toMatchObject({ value: '—', sub: '0 buổi trong kỳ' });
  });
});

describe('logs', () => {
  it('lists the folders in the colours of the design and the inbox', () => {
    const { v, act } = build();
    expect(v.folders.map((fd) => `${fd.name}/ ${fd.count}`)).toEqual([
      'meeting/ 14',
      'sharing/ 3',
      '1on1/ 6',
      'plan/ 9',
      'note/ 5',
      'agent/ 12',
      'tool/ 8',
      'grade/ 3',
    ]);
    expect(v.folders[2]?.style).toContain('color:#F2B33D;background:rgba(242,179,61,0.1)');
    expect([v.hasInbox, v.inboxCount, v.classifyLabel]).toEqual([true, '2', 'Phân loại']);
    v.classify();
    expect(act.classify).toHaveBeenCalledOnce();

    const busy = build(state({ classifying: true }));
    expect(busy.v.classifyLabel).toBe('Đang phân loại…');
    busy.v.classify();
    expect(busy.act.classify).not.toHaveBeenCalled();
  });
});

describe('links between topics', () => {
  it('links topics that are consecutive steps of one action, as in the design', () => {
    const { v } = build();
    expect(v.linkStats.map((s) => `${s.value} ${s.label}`)).toEqual([
      '12 liên kết giữa topic',
      '4 chuỗi',
      '16/23 topic đã liên kết',
      '7 topic chưa liên kết',
    ]);
    expect(v.tg.labels.map((label) => label.text)).toEqual([
      'Chuỗi 1 · 9 topic',
      'Chuỗi 2 · 3 topic',
      'Chuỗi 3 · 2 topic',
      'Chuỗi 4 · 2 topic',
    ]);
    expect(v.tg.nodes).toHaveLength(16);
    expect(v.tg.edges).toHaveLength(12);
    expect(v.tg.dots).toHaveLength(12);
    expect(v.isolatedCount).toBe('7');
    expect(v.isolated.map((iso) => iso.text)).toEqual([
      '#8 Topic o8',
      '#9 Topic o9',
      '#10 Topic o10',
      '#5 Topic p5',
      '#7 Topic p7',
      '#9 Topic p9',
      '#10 Topic p10',
    ]);
    // first chain starts with o6 in the first column, o6 → p3 drawn in the colour of the first action
    const first = v.tg.nodes[0];
    expect(first).toMatchObject({ idx: '6', name: 'Topic o6', deg: '1' });
    expect(first?.style).toContain('left:18px;top:');
    expect(v.tg.edges[0]?.style).toContain('stroke:#5FD49C;opacity:0.75');
    expect(v.tg.hostStyle).toMatch(/^position:relative;width:\d+px;height:\d+px;margin:0 auto$/);
    expect(v.gp).toMatchObject({ isEdge: false, isTopic: false, kicker: 'GỢI Ý' });
    expect(v.sourcesInfo).toBe('7 action từ plan, log, note · gắn topic cho từng bước để tạo liên kết');
  });

  it('shows the evidence of a selected link and the neighbours of a selected topic', () => {
    const edge = build(state(), { gSel: { type: 'edge', key: 'o6>p3' } }).v;
    expect(edge.gp).toMatchObject({
      isEdge: true,
      kicker: 'LIÊN KẾT',
      title: '#6 Topic o6  →  #3 Topic p3',
      sub: '1 action tạo ra liên kết này · bằng chứng lấy từ nguồn thực tế',
    });
    expect(edge.gp.evs[0]).toMatchObject({
      action: 'Action a5',
      badge: 'LOG',
      fromText: 'Bước a5s1',
      fromCite: 'file.md › a5s1',
      toText: 'Bước a5s2',
    });
    expect(edge.tg.dots[0]?.pressed).toBe(true);
    expect(edge.tg.edges[0]?.style).toContain('stroke-dasharray:8 6;animation:dcflow 1.1s linear infinite');
    expect(edge.tg.edges[1]?.style).toContain('opacity:0.12');

    const picked = build(state(), { gSel: { type: 'topic', id: 'p3' } });
    expect(picked.v.gp).toMatchObject({
      isTopic: true,
      kicker: 'TOPIC',
      title: '#3 Topic p3',
      sub: 'Liên kết với 3 topic · ← dẫn tới topic này, → topic này dẫn tới',
    });
    expect(picked.v.gp.links.map((l) => [l.dir, l.other, l.via])).toEqual([
      ['←', '#6 Topic o6', 'qua Action a5'],
      ['→', '#4 Topic p4', 'qua Action a5'],
      ['→', '#2 Topic p2', 'qua Action a1'],
    ]);
    picked.v.gp.links[0]?.pick();
    expect(picked.act.setUi).toHaveBeenCalledWith({ gSel: { type: 'edge', key: 'o6>p3' } });
    expect(picked.v.tg.nodes.find((n) => n.name === 'Topic o7')?.style).toContain(';opacity:0.3');
  });

  it('counts several actions on one link', () => {
    const data = state();
    data.links.FY2026_2nd = [
      action('x1', 'plan', ['o1', 'o2'], 'P'),
      action('x2', 'log', ['o1', 'o1', 'o2']),
    ];
    const { v } = build(data, { gSel: { type: 'edge', key: 'o1>o2' } });
    expect(v.tg.edges).toHaveLength(1);
    expect(v.tg.dots[0]?.label).toBe('2');
    expect(v.gp.sub).toBe('2 action tạo ra liên kết này · bằng chứng lấy từ nguồn thực tế');
  });

  it('switches period and shows its own actions', () => {
    const { v, act } = build(state(), { linkPeriod: 'FY2026_1st' });
    expect(v.linkPeriods).toEqual([
      { id: 'FY2026_1st', label: 'FY2026_1st · 04–09' },
      { id: 'FY2026_2nd', label: 'FY2026_2nd · 10–03' },
    ]);
    expect(v.linkPeriod).toBe('FY2026_1st');
    expect(v.actList.map((a) => a.name)).toEqual(['Action b1']);
    expect(v.linkStats[0]?.value).toBe('2');
    v.pickLinkPeriod('FY2026_2nd');
    expect(act.setUi).toHaveBeenCalledWith({
      linkPeriod: 'FY2026_2nd',
      selAct: null,
      selStep: null,
      pickStep: null,
    });
    expect(build().v.linkPeriod).toBe('FY2026_2nd');
  });

  it('lists the actions and the steps of the selected one', () => {
    const { v, act } = build(state(), { selAct: 'a1', showSources: true });
    expect(v.sourcesBtn).toBe('Thu gọn ▲');
    expect(v.actList.map((a) => [a.badge, a.info, a.pressed])[3]).toEqual(['PLAN', '5 bước · 4 topic', true]);
    expect(v.lk).toMatchObject({
      has: true,
      name: 'Action a1',
      badge: 'PLAN',
      info: '5 bước · 4 bước đã gắn topic',
    });
    expect(v.pipe.map((sp) => [sp.phase, sp.phaseName, sp.hasArrow, sp.topicText])).toEqual([
      ['P', 'Plan', false, '#3 Topic p3'],
      ['P', 'Plan', true, '#2 Topic p2'],
      ['P', 'Plan', true, '#8 Topic p8'],
      ['P', 'Plan', true, '#5 Topic o5'],
      ['P', 'Plan', true, ''],
    ]);
    expect(v.pipe[4]).toMatchObject({ noTopic: true, aria: 'Gắn topic cho bước: Bước a1s5' });
    expect(v.pipe[3]?.topicStyle).toContain('color:#7FB2FF');
    v.pipe[4]?.pick();
    expect(act.setUi).toHaveBeenLastCalledWith({ pickStep: 'a1s5', selStep: 'a1s5' });
    v.lk.remove();
    expect(act.removeAction).toHaveBeenCalledWith('a1');

    // plain steps are numbered
    const log = build(state(), { selAct: 'a5' }).v;
    expect(log.pipe.map((sp) => [sp.phase, sp.phaseName])).toEqual([
      ['1', 'Bước'],
      ['2', 'Bước'],
      ['3', 'Bước'],
    ]);
    // without a selection the first action is shown
    expect(build().v.lk.name).toBe('Action a5');
  });

  it('attaches a topic to a step from the picker', () => {
    const { v, act } = build(state(), { selAct: 'a1', pickStep: 'a1s4', showSources: true });
    expect(v.hasPicker).toBe(true);
    expect(v.picker.stepText).toBe('Bước a1s4');
    expect(v.picker.org).toHaveLength(11);
    expect(v.picker.prod).toHaveLength(12);
    // o5 is the topic of this very step; o4 already has two other steps; o8 has none
    expect(v.picker.org[4]?.text).toBe('#5 Topic o5');
    expect(v.picker.org[4]?.style).toContain('color:#0B0D11;background:#7FB2FF');
    expect(v.picker.org[3]?.text).toBe('#4 Topic o4 · đã có 2');
    expect(v.picker.org[3]?.style).toContain('border:1px dashed');
    expect(v.picker.org[7]?.text).toBe('#8 Topic o8');
    v.picker.prod[8]?.pick();
    expect(act.setStepTopic).toHaveBeenLastCalledWith('a1s4', 'p9');
    v.picker.clear();
    expect(act.setStepTopic).toHaveBeenLastCalledWith('a1s4', null);
    expect(act.setUi).toHaveBeenLastCalledWith({ pickStep: null });
  });

  it('offers unused sources by type', () => {
    const { v, act } = build(state(), { showAdd: true, showSources: true });
    expect(v.addBtnLabel).toBe('Đóng');
    expect(v.addTabs.map((at) => [at.label, at.selected])).toEqual([
      ['Plan', true],
      ['Log', false],
      ['Note', false],
    ]);
    // plan_a1_20261119.md is already the source of an action
    expect(v.addSources.map((source) => [source.badge, source.name, source.info])).toEqual([
      ['PLAN', 'Plan mới', '3 bước'],
    ]);
    v.addSources[0]?.add();
    expect(act.addAction).toHaveBeenCalledWith('FY2026_2nd', 'plan', 'plan_moi_20261120.md');
    expect(act.setUi).toHaveBeenLastCalledWith({ showAdd: false, pickStep: null, selStep: null });

    const log = build(state(), { showAdd: true, addType: 'log' }).v;
    expect(log.addSources[0]).toMatchObject({ badge: 'LOG', info: 'chưa trích bước' });
    const note = build(state(), { showAdd: true, addType: 'note' }).v;
    expect(note.noSources).toBe(true);
  });

  it('shows an action whose steps are still being extracted, and an empty period', () => {
    const data = state();
    data.links.FY2026_2nd = [{ ...action('x1', 'log', []), extracting: true }];
    const { v } = build(data);
    expect(v.actList[0]?.info).toBe('đang trích bước…');
    expect(v.lk.info).toBe('đang trích bước…');
    expect(v.pipe).toEqual([]);

    data.links.FY2026_2nd = [];
    const empty = build(data).v;
    expect(empty.lk).toMatchObject({ has: false, none: true });
    expect(empty.linkStats.map((s) => s.value)).toEqual(['0', '0', '0/23', '23']);
    expect(empty.tg.hostStyle).toBe('position:relative;width:760px;height:160px;margin:0 auto');
  });
});

describe('formatting', () => {
  it('formats dates the way the design writes them', () => {
    expect(displayDate('2026-11-19')).toBe('19/11/2026');
    expect(formatRanAt(new Date(2026, 10, 18, 21, 30).toISOString())).toBe('18/11 21:30');
    expect(formatRanAt(new Date(2026, 0, 5, 9, 5).toISOString())).toBe('05/01 09:05');
  });
});

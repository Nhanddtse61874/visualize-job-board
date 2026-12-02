import {
  GRADE_TAB_IDS,
  LOG_CATEGORY_IDS,
  LOG_FOLDER_NAMES,
  gradeReqKey,
  slugify,
  toIsoDate,
  type GradeMember,
  type GradeReqResult,
  type GradeScore,
  type GradeSources,
  type GradeSourceType,
  type GradeState,
  type GradeTabId,
  type GradeTopic,
  type LogsOverview,
} from '@dev-cockpit/shared';
import type { QuickRange } from '../../components/DateRangeFilter';
import { hexA } from '../../lib/design';
import { DATE_ORDER_OPTIONS, inDateOrder, pageShowingNewest, type DateOrder } from '../../lib/sort';
import { buildLinksView } from './grade-links.view';

/** Everything the Grade screen shows, ported from renderVals() of design/prototype/Grade.dc.html. */

export type GraphSelection = { type: 'topic'; id: string } | { type: 'edge'; key: string };

/** What the user has open or typed; nothing here is stored on the server. */
export interface GradeUiState {
  member: string;
  tab: GradeTabId;
  /** Selected topic per tab; null selects the first one. */
  topic: Record<GradeTabId, string | null>;
  showPrinciple: boolean;
  showAddMember: boolean;
  newName: string;
  /** Empty until the user picks one; the form then shows the first track / the second level. */
  newTrack: string;
  newLevel: string;
  /** `<requirement key>#<index>` of the evidence whose quote is shown. */
  openEv: string | null;
  openThread: string | null;
  threadText: string;
  /** Key of the requirement whose note is open for editing. */
  openNote: string | null;
  /** Notes being typed, by topic id; they win over the stored note. */
  noteDrafts: Record<string, string>;
  /** Notes on requirements being typed, by requirement key, until they are saved. */
  reqNoteDrafts: Record<string, string>;
  /** What "Xuất báo cáo" answered. */
  reportNote: { ok: boolean; text: string } | null;
  /** Indexes of the proposed 1on1 lines the user unticked. */
  extractOff: number[];
  ooPage: number;
  ooSort: DateOrder;
  ooFrom: string;
  ooTo: string;
  /** null shows the current period. */
  linkPeriod: string | null;
  selAct: string | null;
  selStep: string | null;
  pickStep: string | null;
  addType: GradeSourceType;
  showAdd: boolean;
  gSel: GraphSelection | null;
  showSources: boolean;
}

export const INITIAL_GRADE_UI: GradeUiState = {
  member: 'me',
  tab: 'org',
  topic: { org: null, prod: null },
  showPrinciple: false,
  showAddMember: false,
  newName: '',
  newTrack: '',
  newLevel: '',
  openEv: null,
  openThread: null,
  threadText: '',
  openNote: null,
  noteDrafts: {},
  reqNoteDrafts: {},
  reportNote: null,
  extractOff: [],
  ooPage: 0,
  ooSort: 'desc',
  ooFrom: '',
  ooTo: '',
  linkPeriod: null,
  selAct: null,
  selStep: null,
  pickStep: null,
  addType: 'plan',
  showAdd: false,
  gSel: null,
  showSources: false,
};

export interface GradeActions {
  setUi(change: Partial<GradeUiState>): void;
  addMember(name: string, track: string, level: string): void;
  setWindow(memberId: string, levels: string[]): void;
  setScore(memberId: string, topicId: string, change: Partial<GradeScore>): void;
  setNote(topicId: string, text: string): void;
  setReqNote(key: string, text: string): void;
  setMember(memberId: string, change: { track?: string; level?: string }): void;
  exportReport(): void;
  /** Opens the report template in the Grade roles settings. */
  openReportSettings(): void;
  runEval(): void;
  acceptProposal(topicId: string): void;
  dismissProposal(topicId: string): void;
  acceptAll(): void;
  sendThread(key: string, text: string): void;
  requestMap(key: string): void;
  extract(memberId: string): void;
  saveExtract(memberId: string, items: number[]): void;
  dismissExtract(memberId: string): void;
  classify(): void;
  addAction(period: string, type: GradeSourceType, src: string): void;
  removeAction(id: string): void;
  setStepTopic(stepId: string, topicId: string | null): void;
}

/** The values of a select; a current value the criteria no longer have is kept, disabled, and said so. */
export function selectOptions(
  all: string[],
  current: string,
): { value: string; label: string; disabled: boolean }[] {
  const known = all.map((value) => ({ value, label: value, disabled: false }));
  if (current === '' || all.includes(current)) return known;
  return [{ value: current, label: current + ' (không còn trong bộ tiêu chí)', disabled: true }, ...known];
}

export const CAT: Record<GradeTabId, string> = { org: '#7FB2FF', prod: '#B3A6FF' };
const TBG: Record<GradeTabId, string> = { org: '#141A25', prod: '#19162B' };
const UNMET: GradeReqResult = { status: 'unmet', evidence: [], summary: [] };
const two = (value: number): string => String(value).padStart(2, '0');

/** "2026-11-19" → "19/11/2026" */
export const displayDate = (isoDate: string): string =>
  `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;

/** ISO timestamp → "18/11 21:30" (local time) */
export function formatRanAt(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

function pager(total: number, page: number, size: number, go: (page: number) => void) {
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(page || 0, pages - 1);
  const start = p * size;
  const end = Math.min(total, start + size);
  const B =
    'min-width:30px;height:30px;padding:0 8px;border-radius:8px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';
  const en = 'background:#161920;color:#C9CED8;border:1px solid #2A2F3A';
  const dis = 'background:transparent;color:#4A5160;border:1px solid #232731;cursor:default';
  const list = Array.from({ length: pages }, (_, i) => {
    const on = i === p;
    return {
      label: String(i + 1),
      current: on ? ('page' as const) : ('false' as const),
      pick: () => go(i),
      style: B + (on ? 'background:#5B9BFF;color:#0B0D11;border:0' : en),
    };
  });
  return {
    show: total > size,
    start,
    end,
    info: `${total ? start + 1 : 0}–${end} / ${total}`,
    pages: list,
    prev: () => {
      if (p > 0) go(p - 1);
    },
    next: () => {
      if (p < pages - 1) go(p + 1);
    },
    prevStyle: B + (p > 0 ? en : dis),
    nextStyle: B + (p < pages - 1 ? en : dis),
  };
}

/** The quick date ranges of the 1on1 list, relative to today and the current period. */
export function quickRanges(now: Date, period: { from: string; to: string }): QuickRange[] {
  const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return [
    { label: '7 ngày', from: toIsoDate(weekAgo), to: toIsoDate(now) },
    { label: 'Tháng này', from: toIsoDate(monthStart), to: toIsoDate(monthEnd) },
    { label: 'Kỳ này', from: period.from, to: period.to },
    { label: 'Tất cả', from: '', to: '' },
  ];
}

function badge(cur: number | null, target: number | null, size?: 'lg') {
  const col = !cur
    ? '#6B7385'
    : target && cur >= target
      ? '#4CC38A'
      : target && target - cur >= 2
        ? '#F2B33D'
        : '#5B9BFF';
  const light = !cur
    ? '#8A93A2'
    : target && cur >= target
      ? '#7FE3B4'
      : target && target - cur >= 2
        ? '#F7CC74'
        : '#A9CBFF';
  const lg = size === 'lg';
  return {
    box:
      'position:relative;width:' +
      (lg ? 64 : 50) +
      'px;height:' +
      (lg ? 64 : 46) +
      'px;flex-shrink:0;border-radius:' +
      (lg ? 18 : 13) +
      'px;display:inline-flex;align-items:center;justify-content:center;padding:0;font:inherit;cursor:pointer;background:radial-gradient(120% 120% at 20% 0%,' +
      hexA(col, 0.34) +
      ' 0%,' +
      hexA(col, 0.1) +
      ' 60%,rgba(0,0,0,0) 100%),#151821;border:1px solid ' +
      hexA(col, 0.6) +
      ';box-shadow:0 10px 24px -12px ' +
      hexA(col, 0.8) +
      ',inset 0 1px 0 rgba(255,255,255,0.10)',
    num:
      'font-size:' +
      (lg ? 32 : 24) +
      'px;font-weight:700;font-family:JetBrains Mono,monospace;line-height:1;color:' +
      light +
      ';text-shadow:0 0 18px ' +
      hexA(col, 0.6),
  };
}

export function buildGradeView(
  data: GradeState,
  logs: LogsOverview,
  sources: GradeSources,
  st: GradeUiState,
  now: Date,
  actions: GradeActions,
) {
  const set = actions.setUi;
  const { criteria, evaluation } = data;
  const LEVELS = criteria.levels;

  const member: GradeMember | undefined = data.members.find((m) => m.id === st.member) ?? data.members[0];
  const isMe = !!member?.full;
  const memberId = member?.id ?? '';
  const memberColor = member?.color ?? '#5B9BFF';
  const rub = criteria.tabs[st.tab];
  const curIdx = member ? LEVELS.indexOf(member.level) : -1;
  const defaultWin = LEVELS.slice(Math.max(0, curIdx - 1), curIdx + 2);
  const win = member?.window ?? defaultWin;

  const members = data.members.map((m) => {
    const on = m.id === memberId;
    return {
      name: m.name,
      initial: m.name.charAt(0).toUpperCase(),
      meta: m.track + ' · ' + m.level + (m.full ? ' · đầy đủ' : ' · 1on1'),
      pressed: on,
      avatarStyle:
        'width:32px;height:32px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:' +
        m.color +
        ';background:' +
        hexA(m.color, 0.16) +
        ';border:1.5px solid ' +
        hexA(m.color, 0.55),
      style:
        'display:flex;align-items:center;gap:10px;height:48px;padding:0 14px 0 8px;border-radius:12px;font:inherit;color:#E7E9EE;cursor:pointer;' +
        (on
          ? 'background:#1E2633;border:1px solid ' + m.color + ';box-shadow:0 0 0 3px ' + hexA(m.color, 0.2)
          : 'background:#12141A;border:1px solid #2A2F3A'),
      pick: () =>
        set({
          member: m.id,
          openNote: null,
          openThread: null,
          openEv: null,
          extractOff: [],
          ooPage: 0,
          ooFrom: '',
          ooTo: '',
        }),
    };
  });
  const modeChip = isMe
    ? {
        label: 'Đầy đủ · agent + evidence + yêu cầu',
        style:
          'font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;color:#9CC2FF;background:rgba(91,155,255,0.14)',
      }
    : {
        label: 'Gọn · điểm + note từ 1on1',
        style:
          'font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;color:#F2D08A;background:rgba(242,179,61,0.14)',
      };
  const windowChips = LEVELS.map((lv) => {
    const on = win.indexOf(lv) >= 0;
    const d = LEVELS.indexOf(lv) - curIdx;
    return {
      label: lv + (d === 0 ? ' · hiện tại' : d === -1 ? ' · trước' : d === 1 ? ' · sau' : ''),
      pressed: on,
      toggle: () => {
        const w = win.slice();
        const k = w.indexOf(lv);
        if (k >= 0) w.splice(k, 1);
        else w.push(lv);
        w.sort((a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
        actions.setWindow(memberId, w);
      },
      style:
        'height:30px;padding:0 10px;border-radius:999px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
        (on
          ? 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)'
          : 'background:transparent;color:#6B7385;border:1px dashed #3A404D'),
    };
  });
  const tabs = GRADE_TAB_IDS.map((k) => {
    const on = st.tab === k;
    return {
      name: criteria.tabs[k].name,
      count: criteria.tabs[k].topics.length + ' topic',
      selected: on,
      dotStyle: 'width:10px;height:10px;border-radius:3px;background:' + CAT[k],
      pick: () => set({ tab: k, openNote: null, openThread: null, openEv: null }),
      style:
        'display:flex;align-items:center;gap:10px;height:46px;padding:0 18px;border-radius:12px 12px 0 0;font:inherit;color:#E7E9EE;cursor:pointer;margin-bottom:-1px;' +
        (on
          ? 'background:' +
            TBG[k] +
            ';border:1px solid ' +
            hexA(CAT[k], 0.6) +
            ';border-bottom:1px solid ' +
            TBG[k]
          : 'background:#12141A;border:1px solid #262A33;opacity:0.75'),
    };
  });

  function reqGroups(t: GradeTopic) {
    return rub.levels
      .filter((lv) => win.indexOf(lv) >= 0 && (t.req[lv]?.length ?? 0) > 0)
      .map((lv) => ({
        level: lv,
        reqs: (t.req[lv] ?? []).map((text, i) => {
          const key = gradeReqKey(t.id, lv, i);
          const s = evaluation.results[key] ?? UNMET;
          return { key, text, status: s.status, evs: s.evidence, summary: s.summary };
        }),
      }));
  }
  function metCount(t: GradeTopic): [number, number] {
    let m = 0;
    let n = 0;
    for (const g of reqGroups(t))
      for (const r of g.reqs) {
        n++;
        if (r.status === 'met') m++;
      }
    return [m, n];
  }

  const scs: Record<string, GradeScore> = member?.scores ?? {};
  // A selected topic that left the criteria no longer counts: the first one stands in, for display and notes.
  const picked = st.topic[st.tab];
  const selTopicId = rub.topics.some((t) => t.id === picked) ? (picked ?? '') : (rub.topics[0]?.id ?? '');
  const N = rub.topics.length;
  let mTot = 0;
  let nTot = 0;
  const COLW = 112;
  const LABW = 124;
  const cols = rub.topics.map((t, i) => {
    const s = scs[t.id] ?? { cur: null, target: null };
    const mc = isMe ? metCount(t) : ([0, 0] as [number, number]);
    mTot += mc[0];
    nTot += mc[1];
    const gap = s.cur && s.target ? s.target - s.cur : null;
    const on = isMe && selTopicId === t.id;
    const prop = isMe ? evaluation.proposals[t.id] : undefined;
    const b = badge(s.cur, s.target);
    const roles = rub.levels.filter((lv) => win.indexOf(lv) >= 0 && (t.req[lv]?.length ?? 0) > 0);
    const metColor = !mc[1] ? '#6B7385' : mc[0] === mc[1] ? '#5FD49C' : mc[0] === 0 ? '#FF8F8F' : '#9CC2FF';
    return {
      idx: String(i + 1),
      name: t.name,
      desc: t.desc,
      curNum: s.cur ? String(s.cur) : '—',
      target: s.target ? String(s.target) : '',
      badgeStyle: b.box,
      numStyle: b.num,
      pressed: on,
      roles: roles.length ? roles : ['—'],
      curAria: 'Điểm hiện tại ' + t.name + ': ' + (s.cur || 'chưa có') + '. Bấm để đổi',
      targetAria: 'Điểm mục tiêu ' + t.name,
      gap: gap === null ? '—' : gap > 0 ? '−' + gap : gap === 0 ? 'Đạt' : '+' + -gap,
      gapStyle:
        'font-size:12px;font-weight:700;padding:3px 8px;border-radius:999px;' +
        (gap === null
          ? 'color:#6B7385'
          : gap > 0
            ? 'color:#F2B33D;background:rgba(242,179,61,0.12)'
            : 'color:#5FD49C;background:rgba(76,195,138,0.12)'),
      metStyle:
        'font-size:14px;font-weight:700;font-family:JetBrains Mono,monospace;padding:4px 10px;border-radius:9px;color:' +
        metColor +
        ';background:' +
        (mc[1] ? hexA(metColor, 0.12) : 'transparent') +
        ';border:1px solid ' +
        (mc[1] ? hexA(metColor, 0.35) : 'transparent'),
      metText: mc[1] ? mc[0] + '/' + mc[1] : '—',
      hasProp: !!prop,
      noProp: !prop,
      propScore: prop ? String(prop.score) : '',
      acceptAria: 'Chấp nhận điểm đề xuất cho ' + t.name,
      accept: () => actions.acceptProposal(t.id),
      dismiss: () => actions.dismissProposal(t.id),
      cycle: () => actions.setScore(memberId, t.id, { cur: s.cur ? (s.cur % 5) + 1 : 1 }),
      onTarget: (value: string) =>
        actions.setScore(memberId, t.id, { target: value ? parseInt(value, 10) : null }),
      pick: () => {
        if (!isMe) return;
        set({ topic: { ...st.topic, [st.tab]: t.id }, openNote: null, openThread: null, openEv: null });
      },
      cellStyle:
        'display:flex;align-items:center;justify-content:center;padding:9px 6px;' +
        (on ? 'background:rgba(91,155,255,0.07)' : ''),
      headStyle:
        'display:block;width:100%;text-align:center;padding:10px 6px;border:0;font:inherit;color:#E7E9EE;cursor:' +
        (isMe ? 'pointer' : 'default') +
        ';border-top:3px solid ' +
        (on ? CAT[st.tab] : 'transparent') +
        ';background:' +
        (on ? 'rgba(91,155,255,0.10)' : 'transparent'),
    };
  });
  const gridCols = LABW + 'px repeat(' + N + ', minmax(' + COLW + 'px, 1fr))';
  const rowBase = 'display:grid;grid-template-columns:' + gridCols + ';align-items:stretch;';
  const rowStyleHead = rowBase + 'border-bottom:1px solid #232731';
  const rowStyle = rowBase + 'border-bottom:1px solid #1E222B';
  const rowStyleLast = rowBase;
  const gridMinStyle = 'min-width:' + (LABW + N * COLW) + 'px';
  const labelStyle =
    'position:sticky;left:0;z-index:2;display:flex;align-items:center;padding:0 12px 0 18px;font-size:12px;color:#A0A8B6;background:#12141A;border-right:1px solid #232731';
  const labelHeadStyle =
    labelStyle +
    ';font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#8A93A2';

  const roleAvgs = win.map((lv) => {
    const d = LEVELS.indexOf(lv) - curIdx;
    const rel = d === 0 ? 'Level hiện tại' : d < 0 ? 'Level trước' : 'Level sau';
    const applies = rub.levels.indexOf(lv) >= 0;
    const ts = applies ? rub.topics.filter((t) => (t.req[lv]?.length ?? 0) > 0) : [];
    let sc = 0;
    let sn = 0;
    let tc = 0;
    let tn = 0;
    for (const t of ts) {
      const s = scs[t.id];
      if (s?.cur) {
        sc += s.cur;
        sn++;
      }
      if (s?.target) {
        tc += s.target;
        tn++;
      }
    }
    const ac = sn ? sc / sn : null;
    const at = tn ? tc / tn : null;
    const g = ac !== null && at !== null ? at - ac : null;
    const isCur = d === 0;
    const ok = applies && ts.length > 0;
    return {
      level: lv,
      rel,
      applies: ok,
      notApplies: !ok,
      cur: ac === null ? '—' : ac.toFixed(2),
      target: at === null ? '—' : at.toFixed(2),
      gap: g === null ? '' : g > 0.001 ? 'thiếu ' + g.toFixed(2) : 'Đạt',
      gapStyle:
        'margin-left:auto;align-self:center;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;' +
        (g !== null && g > 0.001
          ? 'color:#F2B33D;background:rgba(242,179,61,0.12)'
          : 'color:#5FD49C;background:rgba(76,195,138,0.12)'),
      n: ts.length + '/' + N + ' topic có yêu cầu ở ' + lv + ' · tổng / ' + ts.length,
      chipStyle:
        'font-size:14px;font-weight:700;font-family:JetBrains Mono,monospace;padding:4px 12px;border-radius:999px;' +
        (isCur
          ? 'color:#9CC2FF;background:rgba(91,155,255,0.16)'
          : 'color:#C9B8FF;background:rgba(155,140,255,0.14)'),
      cardStyle:
        'border-radius:14px;padding:14px 16px;background:linear-gradient(180deg,' +
        (isCur ? '#1C2333' : '#1A1E27') +
        ' 0%,#15181F 100%);border:1px solid ' +
        (isCur ? 'rgba(91,155,255,0.45)' : '#262A33') +
        ';box-shadow:0 16px 36px -28px rgba(0,0,0,0.9)' +
        (ok ? '' : ';opacity:0.6'),
    };
  });

  const reached = rub.topics.filter((t) => {
    const s = scs[t.id];
    return s && s.cur && s.target && s.cur >= s.target;
  }).length;
  const oo = member?.oneOnOnes ?? [];
  const ooInPeriod = oo.filter((x) => x.date >= data.period.from && x.date <= data.period.to).length;
  const kpis = (
    isMe
      ? [
          {
            label: 'Topic đạt mục tiêu',
            value: reached + '/' + N,
            sub: 'điểm hiện tại ≥ mục tiêu',
            c: '#E7E9EE',
          },
          {
            label: 'Yêu cầu đã đạt',
            value: mTot + '/' + nTot,
            sub: 'trong các level đang đánh giá',
            c: '#E7E9EE',
          },
        ]
      : [
          {
            label: 'Topic đạt mục tiêu',
            value: reached + '/' + N,
            sub: 'điểm hiện tại ≥ mục tiêu',
            c: '#E7E9EE',
          },
          {
            label: '1on1 gần nhất',
            value: oo[0] ? displayDate(oo[0].date).slice(0, 5) : '—',
            sub: ooInPeriod + ' buổi trong kỳ',
            c: '#F2D08A',
          },
        ]
  ).map((k) => ({
    ...k,
    valueStyle: 'font-size:26px;font-weight:700;font-family:JetBrains Mono,monospace;color:' + k.c,
  }));

  const CX = 140;
  const CY = 128;
  const R = 96;
  const pt = (i: number, v: number): [number, number] => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
    return [CX + (Math.cos(a) * R * v) / 5, CY + (Math.sin(a) * R * v) / 5];
  };
  const poly = (vals: number[]): string =>
    vals
      .map((v, i) => {
        const p = pt(i, v);
        return (i ? 'L ' : 'M ') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
      })
      .join(' ') + ' Z';
  const radar = {
    rings: [1, 2, 3, 4, 5].map((lv) => ({ d: poly(rub.topics.map(() => lv)) })),
    axes: rub.topics.map((_, i) => {
      const p = pt(i, 5);
      return { d: 'M ' + CX + ' ' + CY + ' L ' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) };
    }),
    current: poly(rub.topics.map((t) => scs[t.id]?.cur ?? 0)),
    target: poly(rub.topics.map((t) => scs[t.id]?.target ?? 0)),
    labels: rub.topics.map((t, i) => {
      const p = pt(i, 5.75);
      const on = isMe && t.id === selTopicId;
      return {
        text: String(i + 1),
        x: p[0].toFixed(1),
        y: (p[1] + 4).toFixed(1),
        style:
          'font-size:11px;font-weight:700;font-family:JetBrains Mono,monospace;fill:' +
          (on ? '#9CC2FF' : '#A0A8B6'),
      };
    }),
    aria: 'Biểu đồ radar điểm hiện tại so với mục tiêu của ' + N + ' topic',
  };

  const detail = buildDetail();
  function buildDetail() {
    const tIdx = Math.max(
      0,
      rub.topics.findIndex((t) => t.id === selTopicId),
    );
    const t0 = rub.topics[tIdx];
    if (!isMe || !t0) {
      return {
        idx: '',
        name: '',
        desc: '',
        curNum: '',
        target: '',
        badgeStyle: '',
        numStyle: '',
        hasProp: false,
        propScore: '',
        propConf: '',
        propReason: '',
        accept: () => undefined,
        dismiss: () => undefined,
        note: '',
        noGroups: false,
        groups: [] as ReturnType<typeof detailGroups>,
      };
    }
    const s0 = scs[t0.id] ?? { cur: null, target: null };
    const prop0 = evaluation.proposals[t0.id];
    const groups = reqGroups(t0);
    const b0 = badge(s0.cur, s0.target, 'lg');
    return {
      idx: String(tIdx + 1),
      name: t0.name,
      desc: t0.desc,
      curNum: s0.cur ? String(s0.cur) : '—',
      target: s0.target ? s0.target + '/5' : '—',
      badgeStyle: b0.box + ';cursor:default',
      numStyle: b0.num,
      hasProp: !!prop0,
      propScore: prop0 ? String(prop0.score) : '',
      propConf: prop0 ? prop0.conf : '',
      propReason: prop0 ? prop0.reason : '',
      accept: () => actions.acceptProposal(t0.id),
      dismiss: () => actions.dismissProposal(t0.id),
      note: st.noteDrafts[t0.id] ?? evaluation.notes[t0.id] ?? '',
      noGroups: groups.length === 0,
      groups: detailGroups(groups),
    };
  }
  function detailGroups(groups: ReturnType<typeof reqGroups>) {
    {
      return groups.map((g) => {
        const d = LEVELS.indexOf(g.level) - curIdx;
        const met = g.reqs.filter((r) => r.status === 'met').length;
        return {
          level: g.level,
          rel: d === 0 ? 'Level hiện tại' : d > 0 ? 'Level sau' : 'Level trước',
          met: met + '/' + g.reqs.length + ' đạt',
          chipStyle:
            'font-size:12px;font-weight:700;font-family:JetBrains Mono,monospace;padding:3px 10px;border-radius:999px;' +
            (d === 0
              ? 'color:#9CC2FF;background:rgba(91,155,255,0.16)'
              : 'color:#C9B8FF;background:rgba(155,140,255,0.14)'),
          reqs: g.reqs.map((r) => {
            const SM = (
              {
                met: ['Đạt', '#5FD49C'],
                weak: ['Chưa đủ evidence', '#F2B33D'],
                unmet: ['Chưa đạt', '#FF8F8F'],
              } as const
            )[r.status];
            const openIdx =
              st.openEv && st.openEv.indexOf(r.key + '#') === 0
                ? parseInt(st.openEv.split('#')[1] ?? '', 10)
                : -1;
            const opened = openIdx >= 0 ? r.evs[openIdx] : undefined;
            const th = evaluation.threads[r.key] ?? [];
            const tOpen = st.openThread === r.key;
            const stored = evaluation.reqNotes[r.key];
            const typed = st.reqNoteDrafts[r.key];
            const noteText = typed ?? stored?.text ?? '';
            const noteBy = typed !== undefined ? 'me' : stored?.by;
            const noteOpen = st.openNote === r.key;
            const hasNoteText = noteText.trim() !== '';
            return {
              hasNote: !noteOpen && hasNoteText,
              noteEditing: noteOpen,
              canAddNote: !noteOpen && !hasNoteText,
              noteLabel: noteBy === 'agent' ? 'NOTE · AGENT MAP TỪ NOTE CHUNG' : 'NOTE CỦA BẠN',
              noteLines: noteText
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
              noteDraft: noteText,
              noteAria: 'Note cho yêu cầu: ' + r.text,
              editNoteAria: 'Sửa note · ' + r.text,
              addNoteAria: '+ Note cho yêu cầu này · ' + r.text,
              noteBoxStyle:
                'margin-top:8px;padding:8px 10px;border-radius:8px;background:' +
                hexA('#4FD1C5', 0.06) +
                ';border:1px solid ' +
                hexA('#4FD1C5', 0.25),
              editNote: () => set({ openNote: r.key }),
              closeNote: () => set({ openNote: null }),
              onNote: (value: string) => actions.setReqNote(r.key, value),
              text: r.text,
              statusLabel: SM[0],
              hasEv: r.evs.length > 0,
              hasSummary: r.summary.length > 0,
              summary: r.summary,
              summaryLabel: r.status === 'met' ? 'BẠN ĐÃ LÀM GÌ ĐỂ ĐẠT' : 'ĐÃ CÓ (CHƯA ĐỦ ĐỂ ĐẠT)',
              summaryBoxStyle:
                'margin-top:8px;padding:8px 10px;border-radius:8px;background:' +
                hexA(SM[1], 0.06) +
                ';border:1px solid ' +
                hexA(SM[1], 0.25),
              summaryLabelStyle:
                'font-size:10px;font-weight:700;letter-spacing:0.06em;margin-bottom:4px;color:' + SM[1],
              pillStyle:
                'flex-shrink:0;font-size:10px;font-weight:700;padding:3px 8px;border-radius:999px;white-space:nowrap;color:' +
                SM[1] +
                ';background:' +
                hexA(SM[1], 0.15),
              cardStyle:
                'padding:10px 12px;border-radius:10px;background:#1B1F28;border:1px solid #2A2F3A;border-left:3px solid ' +
                SM[1],
              evs: r.evs.map((e, i) => {
                const on = openIdx === i;
                return {
                  file: e.file,
                  expanded: on,
                  toggle: () => set({ openEv: on ? null : r.key + '#' + i }),
                  style:
                    'height:26px;padding:0 9px;border-radius:7px;font:inherit;font-size:11px;font-family:JetBrains Mono,monospace;cursor:pointer;' +
                    (on
                      ? 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)'
                      : 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A'),
                };
              }),
              hasQuote: !!opened,
              quote: opened ? opened.quote : '',
              quoteDate: opened ? (opened.date ? opened.date + ' · ' : '') + opened.file : '',
              canDiscuss: r.status !== 'met',
              threadOpen: tOpen,
              threadBtn: tOpen
                ? 'Đóng trao đổi'
                : th.length
                  ? 'Tiếp tục trao đổi (' + th.length + ')'
                  : 'Trao đổi với agent',
              thread: [
                {
                  who: 'agent' as const,
                  text:
                    r.status === 'weak'
                      ? 'Mình thấy evidence liên quan nhưng chưa đủ để kết luận đạt. Bạn có thêm kết quả cụ thể hoặc file log nào khác không?'
                      : 'Mình chưa thấy evidence cho yêu cầu này trong kỳ. Bạn có hoạt động nào liên quan không? Hãy mô tả hoặc chỉ ra file log.',
                  pending: false,
                },
                ...th,
              ].map((m) => ({
                text: m.pending ? 'Đang trả lời…' : m.text,
                style:
                  m.who === 'me'
                    ? 'align-self:flex-end;max-width:88%;background:#23324D;border-radius:10px 10px 4px 10px;padding:8px 10px;font-size:12px;line-height:1.5'
                    : 'align-self:flex-start;max-width:92%;background:#1B1F28;border:1px solid #2A2F3A;border-radius:10px 10px 10px 4px;padding:8px 10px;font-size:12px;line-height:1.5;color:#C9CED8',
              })),
              openThread: () => set({ openThread: tOpen ? null : r.key, threadText: '' }),
              send: () => {
                const txt = (st.threadText || '').trim();
                if (!txt) return;
                actions.sendThread(r.key, txt);
                set({ threadText: '' });
              },
              requestMap: () => actions.requestMap(r.key),
            };
          }),
        };
      });
    }
  }

  const running = evaluation.running;
  const propCount = Object.keys(evaluation.proposals).length;
  const totalTopics = criteria.tabs.org.topics.length + criteria.tabs.prod.topics.length;
  const runChip = {
    label: running
      ? 'Session G-' + (evaluation.runNo + 1) + ' · đang đánh giá ' + totalTopics + ' topic…'
      : evaluation.runNo && evaluation.ranAt
        ? 'Lần đánh giá #' + evaluation.runNo + ' · ' + formatRanAt(evaluation.ranAt)
        : 'Chưa có lần đánh giá nào',
    dot:
      'display:inline-block;width:7px;height:7px;border-radius:50%;background:' +
      (running ? '#B3A6FF;animation:dcpulsep 1.2s ease-out infinite' : '#5FD49C'),
    style:
      'display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:999px;font-size:12px;' +
      (running
        ? 'color:#C9B8FF;background:rgba(155,140,255,0.12);border:1px solid rgba(179,166,255,0.45)'
        : 'color:#C9CED8;background:#161920;border:1px solid #262A33'),
  };
  const TC: Record<string, string> = {
    meeting: '#B3A6FF',
    sharing: '#5FD49C',
    plan: '#F5A97F',
    '1on1': '#F2B33D',
    note: '#4FD1C5',
    agent: '#7FB2FF',
    tool: '#C9CED8',
    grade: '#E89BD8',
  };
  const folders = LOG_CATEGORY_IDS.map((id) => {
    const k = LOG_FOLDER_NAMES[id];
    const color = TC[k] ?? '#C9CED8';
    return {
      name: k,
      count: String(logs.folders[id] ?? 0),
      style:
        'display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:8px;font-size:12px;font-family:JetBrains Mono,monospace;color:' +
        color +
        ';background:' +
        hexA(color, 0.1) +
        ';border:1px solid ' +
        hexA(color, 0.3),
    };
  });

  // 1on1 list of a light member: date filter, then pages of two.
  const ooFrom = st.ooFrom || '';
  const ooTo = st.ooTo || '';
  const ooItems = oo.filter((x) => (!ooFrom || x.date >= ooFrom) && (!ooTo || x.date <= ooTo));
  const orc = {
    from: ooFrom,
    to: ooTo,
    quick: quickRanges(now, data.period),
    onChange: (from: string, to: string) => set({ ooFrom: from, ooTo: to, ooPage: 0 }),
    active: !!(ooFrom || ooTo),
    empty: !!(ooFrom || ooTo) && ooItems.length === 0,
    info: 'Tìm thấy ' + ooItems.length + '/' + oo.length,
  };
  // The list arrives newest first; the marker stays on the newest entry whichever way it is ordered.
  const ooNewest = ooItems[0];
  const ooShown = inDateOrder(ooItems, st.ooSort);
  const opg = pager(ooShown.length, st.ooPage, 2, (i) => set({ ooPage: i }));
  const RS = {
    done: ['Xong', '#5FD49C'],
    active: ['Đang làm', '#7FB2FF'],
    todo: ['Chưa làm', '#FF8F8F'],
  } as const;
  const lightOO = ooShown.slice(opg.start, opg.end).map((x) => {
    const top = x === ooNewest;
    return {
      date: displayDate(x.date),
      file: x.file,
      next: x.next,
      notes: x.notes,
      review: x.review.map((r) => {
        const s = RS[r.state];
        return {
          text: r.text,
          label: s[0],
          pillStyle:
            'font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;flex-shrink:0;color:' +
            s[1] +
            ';background:' +
            hexA(s[1], 0.15),
        };
      }),
      dotStyle:
        'position:relative;z-index:1;width:12px;height:12px;margin-top:14px;border-radius:50%;flex-shrink:0;box-sizing:border-box;background:#14161D;border:2px solid ' +
        (top ? memberColor : '#4A5160') +
        (top ? ';box-shadow:0 0 0 3px ' + hexA(memberColor, 0.25) : ''),
    };
  });

  const EX = member?.extract && !member.extract.running ? member.extract : null;
  const KC = { Review: '#7FB2FF', Next: '#5FD49C', 'Lưu ý': '#F2B33D' } as const;
  const REVIEW_SUFFIX = { done: ' · xong', active: ' · đang làm', todo: ' · chưa làm' } as const;
  const ex = {
    file: EX?.file ?? '',
    items: (EX?.items ?? []).map((it, i) => {
      const on = !st.extractOff.includes(i);
      const text = it.kind === 'Review' && it.state ? it.text + REVIEW_SUFFIX[it.state] : it.text;
      return {
        text,
        kind: it.kind,
        mark: on ? '✓' : '',
        pressed: on,
        aria: (on ? 'Bỏ chọn: ' : 'Chọn: ') + text,
        kindStyle:
          'font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;flex-shrink:0;color:' +
          KC[it.kind] +
          ';background:' +
          hexA(KC[it.kind], 0.15),
        boxStyle:
          'width:20px;height:20px;flex-shrink:0;border-radius:6px;padding:0;display:inline-flex;align-items:center;justify-content:center;font:inherit;font-size:11px;font-weight:700;cursor:pointer;' +
          (on
            ? 'background:#B3A6FF;color:#0B0D11;border:0'
            : 'background:transparent;color:transparent;border:1.5px solid #5A6170'),
        toggle: () =>
          set({ extractOff: on ? [...st.extractOff, i] : st.extractOff.filter((index) => index !== i) }),
      };
    }),
    apply: () => {
      const picked = (EX?.items ?? []).map((_, i) => i).filter((i) => !st.extractOff.includes(i));
      actions.saveExtract(memberId, picked);
      set({ extractOff: [], ooPage: pageShowingNewest(st.ooSort) });
    },
    dismiss: () => {
      actions.dismissExtract(memberId);
      set({ extractOff: [] });
    },
  };

  const links = buildLinksView(data, sources, st, actions);
  const periodName = data.period.id + '_' + (member ? slugify(member.name) : '');

  return {
    isMe,
    isLight: !isMe,
    periodName,
    periodLine: ' · ' + data.period.label + (data.criteriaIsSample ? ' · nội dung tiêu chí đang là mẫu' : ''),
    members,
    modeChip,
    windowChips,
    tabs,
    tabFrame: {
      bodyStyle:
        'display:flex;flex-direction:column;gap:20px;padding:16px;border-radius:0 16px 16px 16px;background:' +
        TBG[st.tab] +
        ';border:1px solid ' +
        hexA(CAT[st.tab], 0.6) +
        ';box-shadow:0 0 0 4px ' +
        hexA(CAT[st.tab], 0.06),
      bandStyle:
        'display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:10px;font-size:12px;line-height:1.5;color:#C9CED8;background:' +
        hexA(CAT[st.tab], 0.1) +
        ';border:1px dashed ' +
        hexA(CAT[st.tab], 0.45),
      dotStyle: 'width:10px;height:10px;border-radius:3px;flex-shrink:0;background:' + CAT[st.tab],
      nameStyle: 'color:' + CAT[st.tab],
      endStyle:
        'display:flex;align-items:center;gap:10px;font-size:11px;font-weight:600;color:' + CAT[st.tab],
      lineColor: hexA(CAT[st.tab], 0.4),
    },
    tabName: rub.name,
    topicCount: String(N),
    principle: rub.principle,
    showPrinciple: st.showPrinciple,
    principleBtn: st.showPrinciple ? 'Thu gọn' : 'Xem nguyên tắc',
    togglePrinciple: () => set({ showPrinciple: !st.showPrinciple }),
    roleAvgs,
    kpis,
    radar,
    cols,
    rowStyleHead,
    rowStyle,
    rowStyleLast,
    gridMinStyle,
    labelStyle,
    labelHeadStyle,
    scoreHint: isMe
      ? 'Bấm vào số để đổi điểm · bấm tên topic để xem chi tiết · cuộn ngang để xem hết'
      : 'Nhập tay · căn cứ từ log 1on1 · bấm vào số để đổi điểm',
    hasProposals: isMe && propCount > 0,
    proposalCount: String(propCount),
    acceptAll: actions.acceptAll,
    detail,
    threadText: st.threadText,
    onThreadText: (value: string) => set({ threadText: value }),
    onNote: (value: string) => actions.setNote(selTopicId, value),
    exportLabel: data.report.template !== null ? 'Xuất báo cáo' : 'Xuất báo cáo · chưa có template',
    exportReport: () =>
      data.report.template !== null ? actions.exportReport() : actions.openReportSettings(),
    hasExportNote: st.reportNote !== null,
    exportNote: st.reportNote ? (st.reportNote.ok ? st.reportNote.text : '⚠ ' + st.reportNote.text) : '',
    exportNoteStyle:
      'font-size:12px;font-family:JetBrains Mono,monospace;overflow-wrap:anywhere;color:' +
      (st.reportNote && !st.reportNote.ok ? '#F2B33D' : '#5FD49C'),
    memberTrack: member?.track ?? '',
    memberLevel: member?.level ?? '',
    memberTrackAria: 'Track của ' + (member?.name ?? ''),
    memberLevelAria: 'Level hiện tại của ' + (member?.name ?? ''),
    trackOptions: selectOptions(criteria.tracks, member?.track ?? ''),
    levelOptions: selectOptions(LEVELS, member?.level ?? ''),
    onMemberTrack: (value: string) => actions.setMember(memberId, { track: value }),
    onMemberLevel: (value: string) => actions.setMember(memberId, { level: value }),
    runChip,
    runLabel: running ? 'Đang đánh giá…' : 'Chạy đánh giá',
    runBtnStyle:
      'height:44px;padding:0 16px;border-radius:12px;border:0;font:inherit;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px;cursor:pointer;' +
      (running
        ? 'background:#262B36;color:#C9B8FF'
        : 'background:#B3A6FF;color:#0B0D11;box-shadow:0 10px 24px -12px rgba(179,166,255,0.8)'),
    runEval: () => {
      if (!running) actions.runEval();
    },
    hasInbox: logs.inbox.length > 0,
    inboxCount: String(logs.inbox.length),
    classifyLabel: data.classifying ? 'Đang phân loại…' : 'Phân loại',
    classify: () => {
      if (!data.classifying) actions.classify();
    },
    folders,
    showAddMember: st.showAddMember,
    newName: st.newName,
    newTrack: st.newTrack || (criteria.tracks[0] ?? ''),
    newLevel: st.newLevel || (LEVELS[Math.min(1, LEVELS.length - 1)] ?? ''),
    tracks: criteria.tracks,
    levels: LEVELS,
    toggleAddMember: () => set({ showAddMember: !st.showAddMember }),
    onNewName: (value: string) => set({ newName: value }),
    onNewTrack: (value: string) => set({ newTrack: value }),
    onNewLevel: (value: string) => set({ newLevel: value }),
    addMember: () => {
      const name = (st.newName || '').trim();
      if (!name) return;
      actions.addMember(
        name,
        st.newTrack || (criteria.tracks[0] ?? ''),
        st.newLevel || (LEVELS[Math.min(1, LEVELS.length - 1)] ?? ''),
      );
      set({ showAddMember: false, newName: '' });
    },
    lightName: member?.name ?? '',
    oneOnOnes: lightOO,
    opg,
    orc,
    osort: {
      value: st.ooSort,
      options: DATE_ORDER_OPTIONS,
      onChange: (ooSort: DateOrder) => set({ ooSort, ooPage: 0 }),
    },
    noOneOnOne: !isMe && oo.length === 0,
    hasExtract: !!EX,
    ex,
    extractLabel: member?.extract?.running ? 'Đang trích…' : 'Trích từ log 1on1',
    extract: () => {
      if (member?.extract?.running) return;
      actions.extract(memberId);
      set({ extractOff: [] });
    },
    ...links,
  };
}

export type GradeView = ReturnType<typeof buildGradeView>;

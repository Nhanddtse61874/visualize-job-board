import type {
  GradeAction,
  GradePhase,
  GradeSources,
  GradeSourceType,
  GradeState,
  GradeStep,
  GradeTabId,
  GradeTopic,
  Period,
} from '@dev-cockpit/shared';
import { hexA } from '../../lib/design';
import type { GradeActions, GradeUiState } from './grade.view';

/** "Liên kết giữa các topic", ported from renderVals() of design/prototype/Grade.dc.html. */

const CAT: Record<GradeTabId, string> = { org: '#7FB2FF', prod: '#B3A6FF' };
const SRC: Record<GradeSourceType, [string, string, string]> = {
  plan: ['PLAN', '#7FB2FF', 'Plan'],
  log: ['LOG', '#B3A6FF', 'Log'],
  note: ['NOTE', '#4FD1C5', 'Note'],
};
const PHC: Record<GradePhase, string> = {
  P: '#7FB2FF',
  D: '#B3A6FF',
  C: '#F2B33D',
  A: '#5FD49C',
  '•': '#C9CED8',
};
const PHN: Record<GradePhase, string> = { P: 'Plan', D: 'Do', C: 'Check', A: 'Act', '•': 'Bước' };
const ACOL = [
  '#5FD49C',
  '#F2B33D',
  '#7FB2FF',
  '#E89BD8',
  '#FF8F8F',
  '#4FD1C5',
  '#C9B8FF',
  '#F7CC74',
  '#9AD06B',
  '#FFB38A',
];

interface TopicInfo {
  name: string;
  cat: GradeTabId;
  idx: number;
}
interface EdgeEvidence {
  a: GradeAction;
  from: GradeStep;
  to: GradeStep;
}

/** "FY2026_2nd · 10–03" */
const periodLabel = (period: Period): string =>
  period.id + ' · ' + period.from.slice(5, 7) + '–' + period.to.slice(5, 7);

function srcBadge(type: GradeSourceType): string {
  const c = SRC[type][1];
  return (
    'font-size:9px;font-weight:700;letter-spacing:0.06em;padding:2px 6px;border-radius:5px;flex-shrink:0;color:' +
    c +
    ';background:' +
    hexA(c, 0.16)
  );
}

export function buildLinksView(
  data: GradeState,
  sources: GradeSources,
  st: GradeUiState,
  actions: GradeActions,
) {
  const set = actions.setUi;
  const ORGT = data.criteria.tabs.org.topics;
  const PRODT = data.criteria.tabs.prod.topics;
  const ALL: GradeTopic[] = [...ORGT, ...PRODT];
  const TINFO: Record<string, TopicInfo> = {};
  ORGT.forEach((t, i) => (TINFO[t.id] = { name: t.name, cat: 'org', idx: i + 1 }));
  PRODT.forEach((t, i) => (TINFO[t.id] = { name: t.name, cat: 'prod', idx: i + 1 }));
  const info = (id: string): TopicInfo => TINFO[id] ?? { name: id, cat: 'org', idx: 0 };

  const linkPeriod = st.linkPeriod ?? data.period.id;
  // A step tagged with a topic that left the criteria counts as untagged.
  const acts: GradeAction[] = (data.links[linkPeriod] ?? []).map((a) => ({
    ...a,
    steps: a.steps.map((s) => (s.topic && !TINFO[s.topic] ? { ...s, topic: null } : s)),
  }));
  const selA = acts.find((a) => a.id === st.selAct) ?? acts[0] ?? null;
  const cover: Record<string, { a: GradeAction; s: GradeStep }[]> = {};
  for (const a of acts) for (const s of a.steps) if (s.topic) (cover[s.topic] ??= []).push({ a, s });
  const tchip = (id: string) => ({ text: '#' + info(id).idx + ' ' + info(id).name, c: CAT[info(id).cat] });

  const actList = acts.map((a) => {
    const on = !!selA && selA.id === a.id;
    const linked = a.steps.filter((s) => s.topic).length;
    const c = SRC[a.srcType][1];
    return {
      name: a.name,
      src: a.src,
      badge: SRC[a.srcType][0],
      badgeStyle: srcBadge(a.srcType),
      pressed: on,
      info: a.extracting ? 'đang trích bước…' : a.steps.length + ' bước · ' + linked + ' topic',
      pick: () => set({ selAct: a.id, pickStep: null, selStep: null }),
      style:
        'display:block;width:100%;text-align:left;padding:10px 12px;border-radius:12px;font:inherit;color:#E7E9EE;cursor:pointer;box-sizing:border-box;' +
        (on
          ? 'background:' +
            hexA(c, 0.1) +
            ';border:1px solid ' +
            hexA(c, 0.6) +
            ';box-shadow:0 0 0 3px ' +
            hexA(c, 0.15)
          : 'background:#1B1F28;border:1px solid #2A2F3A'),
    };
  });

  const lk = selA
    ? {
        has: true,
        none: false,
        name: selA.name,
        src: selA.src,
        badge: SRC[selA.srcType][0],
        badgeStyle: srcBadge(selA.srcType),
        info: selA.extracting
          ? 'đang trích bước…'
          : selA.steps.length + ' bước · ' + selA.steps.filter((s) => s.topic).length + ' bước đã gắn topic',
        remove: () => {
          actions.removeAction(selA.id);
          set({ selAct: null, pickStep: null, selStep: null });
        },
      }
    : {
        has: false,
        none: true,
        name: '',
        src: '',
        badge: '',
        badgeStyle: '',
        info: '',
        remove: () => undefined,
      };
  const pipe = (selA?.steps ?? []).map((s, i) => {
    const pc = PHC[s.phase] || '#C9CED8';
    const on = st.selStep === s.id || st.pickStep === s.id;
    const t = s.topic ? tchip(s.topic) : null;
    return {
      phase: s.phase === '•' ? String(i + 1) : s.phase,
      phaseName: PHN[s.phase] || 'Bước',
      text: s.text,
      cite: s.cite,
      hasArrow: i > 0,
      phaseStyle:
        'width:26px;height:26px;border-radius:8px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;font-family:JetBrains Mono,monospace;color:' +
        pc +
        ';background:' +
        hexA(pc, 0.16) +
        ';border:1px solid ' +
        hexA(pc, 0.5),
      cardStyle:
        'padding:12px;border-radius:12px;box-sizing:border-box;min-height:140px;display:flex;flex-direction:column;gap:8px;background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid ' +
        (on ? pc : '#2A2F3A') +
        ';border-top:3px solid ' +
        pc +
        (on ? ';box-shadow:0 0 0 3px ' + hexA(pc, 0.22) : ';box-shadow:0 10px 24px -16px rgba(0,0,0,0.95)'),
      connStyle:
        'display:block;align-self:center;width:2px;height:18px;' +
        (t
          ? 'background:' + t.c
          : 'background:repeating-linear-gradient(180deg,#4A5160 0,#4A5160 3px,transparent 3px,transparent 6px)'),
      hasTopic: !!t,
      noTopic: !t,
      topicText: t ? t.text : '',
      topicStyle: t
        ? 'display:block;width:100%;min-height:40px;padding:6px 10px;border-radius:10px;font:inherit;font-size:12px;font-weight:600;text-align:left;cursor:pointer;color:' +
          t.c +
          ';background:' +
          hexA(t.c, 0.12) +
          ';border:1px solid ' +
          hexA(t.c, 0.5)
        : '',
      pick: () => set({ pickStep: st.pickStep === s.id ? null : s.id, selStep: s.id }),
      aria: (t ? 'Đổi topic của bước: ' : 'Gắn topic cho bước: ') + s.text,
    };
  });

  const pickS = selA && st.pickStep ? (selA.steps.find((s) => s.id === st.pickStep) ?? null) : null;
  function pickChip(t: GradeTopic) {
    const c = CAT[info(t.id).cat];
    const n = (cover[t.id] ?? []).filter((x) => !pickS || x.s.id !== pickS.id).length;
    const on = !!pickS && pickS.topic === t.id;
    return {
      text: '#' + info(t.id).idx + ' ' + t.name + (n ? ' · đã có ' + n : ''),
      pick: () => {
        if (!pickS) return;
        actions.setStepTopic(pickS.id, t.id);
        set({ pickStep: null });
      },
      style:
        'height:30px;padding:0 10px;border-radius:999px;font:inherit;font-size:11px;font-weight:600;cursor:pointer;' +
        (on
          ? 'color:#0B0D11;background:' + c + ';border:1px solid ' + c
          : n
            ? 'color:' + hexA(c, 0.65) + ';background:transparent;border:1px dashed ' + hexA(c, 0.35)
            : 'color:' + c + ';background:transparent;border:1px solid ' + hexA(c, 0.45)),
    };
  }
  const picker = pickS
    ? {
        stepText: pickS.text,
        org: ORGT.map(pickChip),
        prod: PRODT.map(pickChip),
        clear: () => {
          actions.setStepTopic(pickS.id, null);
          set({ pickStep: null });
        },
        close: () => set({ pickStep: null }),
      }
    : { stepText: '', org: [], prod: [], clear: () => undefined, close: () => undefined };

  const totalT = ALL.length;
  const linkPeriods = [data.previousPeriod, data.period].map((p) => ({ id: p.id, label: periodLabel(p) }));
  const used = new Set(acts.map((a) => a.src));
  const addTabs = (['plan', 'log', 'note'] as const).map((k) => {
    const on = st.addType === k;
    return {
      label: SRC[k][2],
      selected: on,
      pick: () => set({ addType: k }),
      style:
        'flex:1;height:30px;border-radius:7px;border:0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
        (on ? 'background:#262B36;color:' + SRC[k][1] : 'background:transparent;color:#A0A8B6'),
    };
  });
  const addSources = (sources[st.addType] ?? [])
    .filter((c) => !used.has(c.src))
    .map((c) => ({
      name: c.name,
      src: c.src,
      info: c.steps === null ? 'chưa trích bước' : c.steps + ' bước',
      badgeStyle: srcBadge(st.addType),
      badge: SRC[st.addType][0],
      add: () => {
        actions.addAction(linkPeriod, st.addType, c.src);
        set({ showAdd: false, pickStep: null, selStep: null });
      },
    }));

  // The graph: two topics are linked when they are consecutive tagged steps of one action.
  const actColor: Record<string, string> = {};
  acts.forEach((a, i) => (actColor[a.id] = ACOL[i % ACOL.length] ?? '#5FD49C'));
  const EM: Record<string, EdgeEvidence[]> = {};
  const ekeys: string[] = [];
  for (const a of acts) {
    let prev: GradeStep | null = null;
    for (const s of a.steps) {
      if (!s.topic) continue;
      if (prev && prev.topic !== s.topic) {
        const k = prev.topic + '>' + s.topic;
        if (!EM[k]) {
          EM[k] = [];
          ekeys.push(k);
        }
        EM[k].push({ a, from: prev, to: s });
      }
      prev = s;
    }
  }
  const ends = (k: string): [string, string] => {
    const ab = k.split('>');
    return [ab[0] ?? '', ab[1] ?? ''];
  };
  const evidenceOf = (k: string): EdgeEvidence[] => EM[k] ?? [];
  const gNodes: Record<string, true> = {};
  const outs: Record<string, string[]> = {};
  const ins: Record<string, string[]> = {};
  for (const k of ekeys) {
    const [a, b] = ends(k);
    gNodes[a] = gNodes[b] = true;
    (outs[a] ??= []).push(b);
    (ins[b] ??= []).push(a);
  }
  const neighbours = (n: string): string[] => (outs[n] ?? []).concat(ins[n] ?? []);
  const seen: Record<string, true> = {};
  const comps: string[][] = [];
  for (const n of Object.keys(gNodes)) {
    if (seen[n]) continue;
    const q = [n];
    const comp: string[] = [];
    seen[n] = true;
    while (q.length) {
      const u = q.shift() as string;
      comp.push(u);
      for (const v of neighbours(u)) {
        if (!seen[v]) {
          seen[v] = true;
          q.push(v);
        }
      }
    }
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length);
  const depth: Record<string, number> = {};
  for (const n of Object.keys(gNodes)) depth[n] = 0;
  const depthOf = (n: string): number => depth[n] ?? 0;
  for (let it = 0; it < 30; it++)
    for (const k of ekeys) {
      const [a, b] = ends(k);
      if (depthOf(b) < depthOf(a) + 1 && depthOf(a) < 20) depth[b] = depthOf(a) + 1;
    }
  const NW = 150;
  const NH = 52;
  const CG = 42;
  const PITCH = 68;
  const PADX = 18;
  let top = 26;
  let maxCols = 1;
  const gpos: Record<string, { x: number; y: number }> = {};
  const compLabels: { text: string; style: string }[] = [];
  comps.forEach((comp, ci) => {
    const cols: Record<number, string[]> = {};
    for (const n of comp) (cols[depthOf(n)] ??= []).push(n);
    const cks = Object.keys(cols)
      .map(Number)
      .sort((a, b) => a - b);
    const base = cks[0] ?? 0;
    let maxRows = 0;
    for (const c of cks) maxRows = Math.max(maxRows, cols[c]?.length ?? 0);
    maxCols = Math.max(maxCols, (cks[cks.length - 1] ?? 0) - base + 1);
    compLabels.push({
      text: 'Chuỗi ' + (ci + 1) + ' · ' + comp.length + ' topic',
      style:
        'position:absolute;left:' +
        PADX +
        'px;top:' +
        top +
        'px;font-size:11px;font-weight:700;letter-spacing:0.06em;color:#8A93A2',
    });
    const y0 = top + 22;
    for (const c of cks) {
      const list = cols[c] ?? [];
      list.forEach((n, r) => {
        gpos[n] = { x: PADX + (c - base) * (NW + CG), y: y0 + (r + (maxRows - list.length) / 2) * PITCH };
      });
    }
    top = y0 + maxRows * PITCH + 26;
  });
  const GW = Math.max(760, PADX * 2 + maxCols * (NW + CG) - CG);
  const GH = Math.max(160, top);
  const gs = st.gSel;
  const selTopic = gs && gs.type === 'topic' && gNodes[gs.id] ? gs.id : null;
  const selEdge = gs && gs.type === 'edge' && EM[gs.key] ? gs.key : null;
  const relN: Record<string, true> = {};
  if (selTopic) {
    relN[selTopic] = true;
    for (const v of neighbours(selTopic)) relN[v] = true;
  }
  if (selEdge) for (const v of ends(selEdge)) relN[v] = true;
  const hasG = !!(selTopic || selEdge);
  const gEdges: { d: string; glow: string; style: string; head: string }[] = [];
  const gDots: { label: string; pressed: boolean; aria: string; pick: () => void; style: string }[] = [];
  for (const k of ekeys) {
    const [from, to] = ends(k);
    const A = gpos[from];
    const B = gpos[to];
    const list = evidenceOf(k);
    if (!A || !B || !list[0]) continue;
    const x1 = A.x + NW;
    const y1 = A.y + NH / 2;
    const x2 = B.x;
    const y2 = B.y + NH / 2;
    const back = x2 <= x1;
    const xm = Math.round((x1 + x2) / 2);
    const d = back
      ? 'M ' +
        x1 +
        ' ' +
        y1 +
        ' C ' +
        (x1 + 60) +
        ' ' +
        y1 +
        ', ' +
        (x2 - 60) +
        ' ' +
        y2 +
        ', ' +
        x2 +
        ' ' +
        y2
      : 'M ' + x1 + ' ' + y1 + ' C ' + xm + ' ' + y1 + ', ' + xm + ' ' + y2 + ', ' + (x2 - 8) + ' ' + y2;
    const col = actColor[list[0].a.id] ?? '#5FD49C';
    const hi = selEdge === k || (!!selTopic && (from === selTopic || to === selTopic));
    gEdges.push({
      d,
      glow: 'fill:none;stroke-linecap:round;stroke-width:' + (hi ? 9 : 0) + ';stroke:' + hexA(col, 0.22),
      style:
        'fill:none;stroke-linecap:round;stroke-width:' +
        (hi ? 2.6 : 2) +
        ';stroke:' +
        col +
        ';opacity:' +
        (hasG ? (hi ? 1 : 0.12) : 0.75) +
        (hi ? ';stroke-dasharray:8 6;animation:dcflow 1.1s linear infinite' : ''),
      head:
        'position:absolute;left:' +
        (x2 - 9) +
        'px;top:' +
        (y2 - 5) +
        'px;width:0;height:0;border-top:5px solid transparent;border-bottom:5px solid transparent;border-left:8px solid ' +
        col +
        ';opacity:' +
        (hasG ? (hi ? 1 : 0.15) : 0.85),
    });
    const mx = back ? (x1 + x2) / 2 : xm;
    const my = (y1 + y2) / 2;
    gDots.push({
      label: list.length > 1 ? String(list.length) : '',
      pressed: selEdge === k,
      aria: 'Liên kết ' + info(from).name + ' tới ' + info(to).name + ', ' + list.length + ' action',
      pick: () => set({ gSel: selEdge === k ? null : { type: 'edge', key: k } }),
      style:
        'position:absolute;left:' +
        (mx - 11) +
        'px;top:' +
        (my - 11) +
        'px;width:22px;height:22px;border-radius:50%;padding:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font:inherit;font-size:10px;font-weight:700;font-family:JetBrains Mono,monospace;cursor:pointer;color:#0B0D11;background:' +
        col +
        ';border:3px solid #0D0F13;' +
        (selEdge === k ? 'box-shadow:0 0 0 3px ' + hexA(col, 0.4) : '') +
        (hasG && !hi ? ';opacity:0.25' : ''),
    });
  }
  const gTopicNodes = Object.keys(gpos).map((id) => {
    const p = gpos[id] ?? { x: 0, y: 0 };
    const c = CAT[info(id).cat];
    const on = selTopic === id;
    const deg = (outs[id] ?? []).length + (ins[id] ?? []).length;
    return {
      idx: String(info(id).idx),
      name: info(id).name,
      deg: String(deg),
      pressed: on,
      aria: info(id).name + ', liên kết với ' + deg + ' topic',
      degStyle:
        'min-width:20px;height:20px;border-radius:50%;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;font-family:JetBrains Mono,monospace;color:#0B0D11;background:' +
        c,
      pick: () => set({ gSel: on ? null : { type: 'topic', id } }),
      style:
        'position:absolute;left:' +
        p.x +
        'px;top:' +
        p.y +
        'px;width:' +
        NW +
        'px;height:' +
        NH +
        'px;box-sizing:border-box;padding:0 10px;border-radius:12px;display:flex;align-items:center;gap:7px;font:inherit;color:#E7E9EE;cursor:pointer;text-align:left;' +
        'background:linear-gradient(180deg,' +
        (on ? '#232A38' : '#1E222C') +
        ' 0%,#181B23 100%);border:1px solid ' +
        (on ? c : hexA(c, 0.35)) +
        ';border-left:3px solid ' +
        c +
        ';' +
        (on
          ? 'box-shadow:0 0 0 3px ' + hexA(c, 0.25) + ',0 14px 30px -12px ' + hexA(c, 0.6)
          : 'box-shadow:0 10px 24px -16px rgba(0,0,0,0.95)') +
        (hasG && !relN[id] ? ';opacity:0.3' : ''),
    };
  });
  const evItem = (e: EdgeEvidence) => ({
    action: e.a.name,
    badge: SRC[e.a.srcType][0],
    badgeStyle: srcBadge(e.a.srcType),
    src: e.a.src,
    fromText: e.from.text,
    fromCite: e.from.cite,
    toText: e.to.text,
    toCite: e.to.cite,
    dotStyle:
      'width:9px;height:9px;border-radius:50%;flex-shrink:0;background:' + (actColor[e.a.id] ?? '#5FD49C'),
  });
  type PanelLink = { dir: string; other: string; via: string; otherStyle: string; pick: () => void };
  let gPanel: {
    isEdge: boolean;
    isTopic: boolean;
    kicker: string;
    title: string;
    sub: string;
    evs: ReturnType<typeof evItem>[];
    links: PanelLink[];
  };
  if (selEdge) {
    const [a, b] = ends(selEdge);
    gPanel = {
      isEdge: true,
      isTopic: false,
      kicker: 'LIÊN KẾT',
      title: '#' + info(a).idx + ' ' + info(a).name + '  →  #' + info(b).idx + ' ' + info(b).name,
      sub: evidenceOf(selEdge).length + ' action tạo ra liên kết này · bằng chứng lấy từ nguồn thực tế',
      evs: evidenceOf(selEdge).map(evItem),
      links: [],
    };
  } else if (selTopic) {
    const lks: { dir: string; other: string; via: string; c: string; key: string }[] = [];
    const via = (k: string): string =>
      evidenceOf(k)
        .map((e) => e.a.name)
        .join(', ');
    for (const v of ins[selTopic] ?? []) {
      const k = v + '>' + selTopic;
      lks.push({
        dir: '←',
        other: '#' + info(v).idx + ' ' + info(v).name,
        via: via(k),
        c: CAT[info(v).cat],
        key: k,
      });
    }
    for (const v of outs[selTopic] ?? []) {
      const k = selTopic + '>' + v;
      lks.push({
        dir: '→',
        other: '#' + info(v).idx + ' ' + info(v).name,
        via: via(k),
        c: CAT[info(v).cat],
        key: k,
      });
    }
    gPanel = {
      isEdge: false,
      isTopic: true,
      kicker: 'TOPIC',
      title: '#' + info(selTopic).idx + ' ' + info(selTopic).name,
      sub: 'Liên kết với ' + lks.length + ' topic · ← dẫn tới topic này, → topic này dẫn tới',
      evs: [],
      links: lks.map((l) => ({
        dir: l.dir,
        other: l.other,
        via: 'qua ' + l.via,
        otherStyle: 'font-size:12px;font-weight:600;color:' + l.c,
        pick: () => set({ gSel: { type: 'edge', key: l.key } }),
      })),
    };
  } else {
    gPanel = {
      isEdge: false,
      isTopic: false,
      kicker: 'GỢI Ý',
      title: 'Bấm vào một topic hoặc chấm tròn trên đường nối',
      sub: 'Hai topic được nối khi chúng là hai bước liền nhau trong cùng một action thực tế (plan, log, note). Mũi tên chỉ thứ tự các bước.',
      evs: [],
      links: [],
    };
  }
  const isolated = ALL.filter((t) => !gNodes[t.id]).map((t) => {
    const c = CAT[info(t.id).cat];
    return {
      text: '#' + info(t.id).idx + ' ' + t.name,
      style:
        'font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:' +
        c +
        ';background:transparent;border:1px dashed ' +
        hexA(c, 0.45),
    };
  });
  const linkStats = [
    { value: String(ekeys.length), label: 'liên kết giữa topic', c: '#E7E9EE' },
    { value: String(comps.length), label: 'chuỗi', c: '#E7E9EE' },
    { value: Object.keys(gNodes).length + '/' + totalT, label: 'topic đã liên kết', c: '#5FD49C' },
    {
      value: String(isolated.length),
      label: 'topic chưa liên kết',
      c: isolated.length ? '#FF8F8F' : '#5FD49C',
    },
  ].map((s) => ({ ...s, valueStyle: 'font-weight:700;font-family:JetBrains Mono,monospace;color:' + s.c }));

  return {
    linkPeriod,
    linkPeriods,
    pickLinkPeriod: (id: string) => set({ linkPeriod: id, selAct: null, selStep: null, pickStep: null }),
    linkStats,
    tg: {
      hostStyle: 'position:relative;width:' + GW + 'px;height:' + GH + 'px;margin:0 auto',
      w: GW,
      h: GH,
      edges: gEdges,
      dots: gDots,
      nodes: gTopicNodes,
      labels: compLabels,
    },
    gp: gPanel,
    isolated,
    isolatedCount: String(isolated.length),
    showSources: !!st.showSources,
    sourcesExpanded: !!st.showSources,
    sourcesBtn: st.showSources ? 'Thu gọn ▲' : 'Mở ▼',
    sourcesInfo: acts.length + ' action từ plan, log, note · gắn topic cho từng bước để tạo liên kết',
    toggleSources: () => set({ showSources: !st.showSources }),
    actList,
    lk,
    pipe,
    hasPicker: !!pickS,
    picker,
    showAdd: !!st.showAdd,
    addBtnLabel: st.showAdd ? 'Đóng' : '+ Thêm từ nguồn',
    toggleAdd: () => set({ showAdd: !st.showAdd }),
    addTabs,
    addSources,
    noSources: addSources.length === 0,
  };
}

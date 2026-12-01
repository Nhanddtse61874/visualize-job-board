import {
  currentPhaseLabel,
  formatPhaseDuration,
  formatTokenCount,
  formatUsd,
  runStateOf,
  OWN_PLUGIN,
  summarizeRuns,
  toIsoDate,
  type AgentHandoff,
  type AgentPhase,
  type AgentRun,
  type AgentRunsOverview,
  type HandoffState,
  type PhaseState,
  type RunState,
  type SessionChatKind,
  type SessionChatMessage,
} from '@dev-cockpit/shared';
import type { QuickRange } from '../../components/DateRangeFilter';
import { chibiOfPhase, type PhaseLook } from '../../components/chibi/agent-look';
import { hexA } from '../../lib/design';
import { paginate, type PageInfo } from '../../lib/paginate';
import { DATE_ORDER_OPTIONS, type DateOrder } from '../../lib/sort';

/** Everything the "Agent & phase" screen shows, ported from renderVals() of design/prototype/Agents.dc.html. */

export type AgentsTab = 'chat' | 'handoff' | 'info';

/** What the user selected and typed; the prototype keeps the same fields in its state. */
export interface AgentsState {
  /** Id of the selected run; null until the user picks one (the first running run is shown). */
  run: string | null;
  phase: number;
  tab: AgentsTab;
  draft: string;
  q: string;
  /** ISO dates; empty string means no bound. */
  from: string;
  to: string;
  sort: DateOrder;
  page: number;
  /** Parent tickets whose sub-tasks are folded away, by ticket key. */
  collapsed: Record<string, boolean>;
}

export const INITIAL_AGENTS_STATE: AgentsState = {
  run: null,
  phase: 0,
  tab: 'chat',
  draft: '',
  q: '',
  from: '',
  to: '',
  sort: 'desc',
  page: 0,
  collapsed: {},
};

export interface AgentsData {
  overview: AgentRunsOverview;
  /** Conversation of the selected phase. */
  chat: readonly SessionChatMessage[];
  now: Date;
  /** True in the Chibi theme: phases show their character, a running one acts out its work. */
  chibi?: boolean;
}

export interface AgentsActions {
  setState(patch: Partial<AgentsState>): void;
  /** Sends `text` to the agent of a phase. */
  send(runId: string, phase: number, text: string): void;
  /** "Mở session" of a phase. */
  openSession(runId: string, phase: number): void;
  /** "Duyệt kết quả" of the last phase of a run. */
  approve(runId: string, phase: number): void;
}

const S: Record<PhaseState, { label: string; c: string }> = {
  done: { label: 'Hoàn tất', c: '#5FD49C' },
  running: { label: 'Đang chạy', c: '#7FB2FF' },
  waiting: { label: 'Chờ bạn', c: '#F2B33D' },
  failed: { label: 'Lỗi', c: '#FF8F8F' },
  pending: { label: 'Chưa tới', c: '#6B7385' },
  skipped: { label: 'Bỏ qua', c: '#4A5160' },
};
const TYPEC: Record<string, string> = {
  Story: '#7FB2FF',
  'Sub-task': '#9CC2FF',
  Bug: '#FF8F8F',
  Task: '#C9CED8',
  Grade: '#E89BD8',
  Log: '#4FD1C5',
  Plan: '#F5A97F',
  Assist: '#A0A8B6',
};
/** Colour of the Team Lead role, used for the parent ticket marker and the "TỪ <ticket>" pill. */
const LEAD_COLOR = '#7FB2FF';
const HC: Record<HandoffState, [string, string]> = {
  done: ['Đã bàn giao', '#5FD49C'],
  waiting: ['Chờ bạn duyệt', '#F2B33D'],
  pending: ['Chưa tới', '#6B7385'],
  skip: ['Bỏ qua phase', '#4A5160'],
};
const RANK: Record<RunState, number> = { waiting: 4, failed: 3, running: 2, pending: 1, done: 0 };
const PAGE_SIZE = 5;
const GRID =
  'display:grid;grid-template-columns:56px minmax(0,1fr) 110px 220px 70px;gap:12px;align-items:center;width:100%;box-sizing:border-box;border:0;border-bottom:1px solid #1E222B;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;';

const two = (value: number): string => String(value).padStart(2, '0');

/** ISO timestamp → "09:42" (local time). */
export function formatClock(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** ISO date `2026-11-20` → "20/11". */
export function formatDayMonth(isoDate: string): string {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

const runCost = (run: AgentRun): number => run.phases.reduce((sum, phase) => sum + (phase.costUsd ?? 0), 0);
const costOf = (run: AgentRun): string => `$${runCost(run).toFixed(2)}`;
const ctxOf = (phase: AgentPhase): string => (phase.contextPercent ? `${phase.contextPercent}%` : '—');
const typeStyleOf = (type: string): string => {
  const color = TYPEC[type] ?? '#C9CED8';
  return `font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;flex-shrink:0;color:${color};background:${hexA(color, 0.14)}`;
};

/** "Hôm nay", "7 ngày", "Tháng này", "Tất cả" relative to the current day. */
export function quickRanges(now: Date): QuickRange[] {
  const today = toIsoDate(now);
  const weekAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return [
    { label: 'Hôm nay', from: today, to: today },
    { label: '7 ngày', from: toIsoDate(weekAgo), to: today },
    { label: 'Tháng này', from: toIsoDate(monthStart), to: toIsoDate(monthEnd) },
    { label: 'Tất cả', from: '', to: '' },
  ];
}

/** The phase a run opens on: the one that is running, failed or waiting for the user, else the last. */
export function openingPhaseOf(run: AgentRun): number {
  const index = run.phases.findIndex(
    (phase) => phase.st === 'running' || phase.st === 'failed' || phase.st === 'waiting',
  );
  return index < 0 ? run.phases.length - 1 : index;
}

/** The run and phase on screen. Before the user picks one: the first run with a running phase. */
export function selectionOf(
  runs: readonly AgentRun[],
  state: Pick<AgentsState, 'run' | 'phase'>,
): { run: AgentRun; phase: number } | null {
  const chosen = state.run === null ? undefined : runs.find((run) => run.id === state.run);
  if (chosen) return { run: chosen, phase: Math.min(state.phase, chosen.phases.length - 1) };
  const first = runs.find((run) => run.phases.some((phase) => phase.st === 'running')) ?? runs[0];
  return first ? { run: first, phase: openingPhaseOf(first) } : null;
}

export interface RunRow {
  isRun: true;
  isParent: false;
  id: string;
  date: string;
  key: string;
  title: string;
  type: string;
  status: string;
  cost: string;
  pressed: boolean;
  treeStyle: string;
  typeStyle: string;
  statusStyle: string;
  dots: { label: string; style: string }[];
  pick: () => void;
  style: string;
}

export interface ParentRow {
  isParent: true;
  isRun: false;
  id: string;
  key: string;
  pressed: boolean;
  pick: () => void;
  title: string;
  type: string;
  chev: string;
  expanded: boolean;
  subCount: string;
  status: string;
  cost: string;
  segs: { label: string; style: string }[];
  toggle: () => void;
  typeStyle: string;
  statusStyle: string;
  style: string;
  chevStyle: string;
  mainStyle: string;
}

const CHAT_STYLES: Record<Exclude<SessionChatKind, 'from'>, string> = {
  user: 'align-self:flex-end;max-width:85%;background:#23324D;border-radius:12px 12px 4px 12px;padding:9px 12px;font-size:13px;line-height:1.5',
  assistant:
    'align-self:flex-start;max-width:90%;background:#1B1F28;border:1px solid #2A2F3A;border-radius:12px 12px 12px 4px;padding:9px 12px;font-size:13px;line-height:1.5',
  tool: 'background:#0A0B0E;border:1px solid #232731;border-radius:8px;padding:8px 10px;font-family:JetBrains Mono,monospace;font-size:12px;color:#C9CED8',
  result:
    'background:rgba(76,195,138,0.08);border:1px solid rgba(76,195,138,0.4);border-radius:8px;padding:9px 12px;font-size:13px',
  error:
    'background:rgba(255,127,127,0.08);border:1px solid rgba(255,127,127,0.45);border-radius:8px;padding:9px 12px;font-size:13px',
};

function buildDetail(
  runs: readonly AgentRun[],
  R: AgentRun,
  phaseIndex: number,
  data: AgentsData,
  state: AgentsState,
  actions: AgentsActions,
  pickRun: (id: string) => void,
) {
  const leadOf = (key: string): AgentRun | undefined => runs.find((run) => run.lead && run.key === key);
  const JOB = R.job || R.key;
  const P = R.phases.length;
  const W = 1100;
  const SW = 100;
  const PW = 164;
  const NODE_Y = 56;
  const NODE_H = 132;
  const MID = NODE_Y + NODE_H / 2;
  const gap = Math.min(110, (W - 40 - 2 * SW - P * PW) / (P + 1));
  const total = 2 * SW + P * PW + (P + 1) * gap;
  const x0 = (W - total) / 2;
  const xs = [x0];
  let cx = x0 + SW + gap;
  R.phases.forEach(() => {
    xs.push(cx);
    cx += PW + gap;
  });
  const x = (index: number): number => xs[index] ?? 0;
  const endX = cx;
  const runSt = runStateOf(R);
  const up = R.parent ? (leadOf(R.parent) ?? null) : null;
  const upSt = up ? runStateOf(up) : null;
  let firstLive = R.phases.findIndex((phase) => phase.st !== 'skipped');
  if (firstLive < 0) firstLive = 0;
  const phaseAt = (index: number): AgentPhase => R.phases[index] as AgentPhase;
  const select = (index: number) => () =>
    actions.setState({ run: R.id, phase: index, tab: 'chat', draft: '' });
  const approveAt = (index: number) => () => {
    select(index)();
    actions.openSession(R.id, index);
  };
  const lookOf = (p: AgentPhase): PhaseLook | null => {
    if (!data.chibi) return null;
    const index = R.phases.indexOf(p);
    const waitingForYou = index > 0 && R.handoffs[index - 1]?.st === 'waiting';
    // A phase that hands over to the next one is done as the design draws it; the next one waits for the user.
    const handsOver = R.handoffs[index]?.st === 'waiting';
    return chibiOfPhase(
      { roleId: p.role.id, st: handsOver ? 'done' : p.st, startedAt: p.startedAt, waitingForYou },
      data.now,
    );
  };

  const nodes = R.phases.map((p, i) => {
    const role = p.role;
    const s = S[p.st];
    const on = phaseIndex === i;
    const c = role.color;
    return {
      name: role.name,
      model: role.model,
      session: `${JOB} · ${role.name}`,
      statusLabel: p.st === 'skipped' ? 'Bỏ qua · cấu hình team' : s.label,
      time: formatPhaseDuration(p.durationMs),
      cost: formatUsd(p.costUsd),
      ctx: ctxOf(p),
      icon: role.icon,
      pressed: on,
      multi: (p.rounds || 1) > 1,
      rounds: String(p.rounds || 1),
      aria: `Phase ${role.name}, ${s.label}`,
      avatarStyle: `width:30px;height:30px;border-radius:9px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${c};background:${hexA(c, 0.14)};border:1px solid ${hexA(c, 0.4)}`,
      dotStyle: `width:8px;height:8px;border-radius:50%;flex-shrink:0;background:${s.c}${p.st === 'running' ? ';animation:dcpulse 1.4s ease-out infinite' : ''}`,
      pillStyle: `display:inline-block;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;color:${s.c};background:${hexA(s.c, 0.14)}`,
      pick: select(i),
      look: lookOf(p),
      style:
        `position:absolute;left:${x(i + 1).toFixed(0)}px;top:${NODE_Y}px;width:${PW}px;height:${NODE_H}px;box-sizing:border-box;padding:10px 12px;border-radius:14px;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;` +
        (p.st === 'skipped'
          ? 'background:#12141A;border:1px dashed #3A404D;opacity:0.6'
          : `background:linear-gradient(180deg,${on ? '#232A38' : '#1E222C'} 0%,#181B23 100%);border:1px solid ${on ? c : hexA(c, 0.35)};border-top:3px solid ${c};` +
            (on
              ? `box-shadow:0 0 0 3px ${hexA(c, 0.22)},0 14px 30px -12px ${hexA(c, 0.6)}`
              : 'box-shadow:0 10px 24px -16px rgba(0,0,0,0.95)')),
    };
  });

  const edges: { d: string; style: string; drop: string; dropStyle: string; head: string }[] = [];
  const cards: {
    label: string;
    files: string[];
    canApprove: boolean;
    approve: () => void;
    labelStyle: string;
    style: string;
  }[] = [];
  for (let i = 0; i <= P; i++) {
    const ax = i === 0 ? x(0) + SW : x(i) + PW;
    const bx = i === P ? endX : x(i + 1);
    let hs: HandoffState;
    if (i === 0)
      hs = up ? (upSt === 'done' ? 'done' : 'pending') : phaseAt(0).st === 'pending' ? 'pending' : 'done';
    else if (i === P) hs = runSt === 'done' ? 'done' : 'pending';
    else hs = R.handoffs[i - 1]?.st ?? 'pending';
    const col = HC[hs][1];
    const nextRunning = i < P && phaseAt(i).st === 'running';
    const mxp = (ax + bx) / 2;
    const isMidHand = (i > 0 && i < P) || (i === 0 && !!up);
    edges.push({
      d: `M ${ax.toFixed(0)} ${MID} L ${(bx - 8).toFixed(0)} ${MID}`,
      style: `fill:none;stroke-width:2;stroke-linecap:round;stroke:${col}${
        hs === 'pending' || hs === 'skip'
          ? ';stroke-dasharray:4 6'
          : nextRunning
            ? ';stroke-dasharray:6 6;animation:dcflow 1s linear infinite'
            : ''
      }`,
      drop: isMidHand ? `M ${mxp.toFixed(0)} ${MID + 4} L ${mxp.toFixed(0)} 228` : 'M 0 0',
      dropStyle: isMidHand
        ? `fill:none;stroke-width:1.5;stroke:${hexA(col, 0.6)};stroke-dasharray:3 4`
        : 'stroke:none',
      head: `position:absolute;left:${(bx - 9).toFixed(0)}px;top:${MID - 5}px;width:0;height:0;border-top:5px solid transparent;border-bottom:5px solid transparent;border-left:8px solid ${col}`,
    });
    if (isMidHand) {
      const h: AgentHandoff =
        i === 0
          ? {
              st: upSt === 'done' ? 'done' : 'pending',
              at: upSt === 'done' ? (up?.doneAt ?? null) : null,
              files: ['requirement.md', 'tasks.md'],
            }
          : (R.handoffs[i - 1] ?? { st: 'pending', at: null, files: [] });
      const cw = Math.min(176, PW + gap - 12);
      const at = formatClock(h.at);
      cards.push({
        label:
          (i === 0 ? `Từ ${R.parent} · ` : '') +
          (h.st === 'waiting' ? 'Chờ bạn xác nhận' : HC[h.st][0]) +
          (at ? ` · ${at}` : '') +
          ` → ${phaseAt(i === 0 ? firstLive : i).role.name}`,
        files: h.files.length ? h.files : h.st === 'skip' ? ['cấu hình team'] : ['—'],
        canApprove: h.st === 'waiting',
        approve: approveAt(i - 1),
        labelStyle: `font-size:10px;font-weight:700;letter-spacing:0.03em;color:${HC[h.st][1]}`,
        style: `position:absolute;left:${(mxp - cw / 2).toFixed(0)}px;top:228px;width:${cw}px;box-sizing:border-box;padding:8px 10px;border-radius:10px;background:${
          h.st === 'waiting' ? 'rgba(242,179,61,0.08)' : '#161A21'
        };border:1px ${h.st === 'done' || h.st === 'waiting' ? 'solid' : 'dashed'} ${hexA(HC[h.st][1], 0.5)}${
          h.st === 'waiting' ? ';animation:dcpulsea 1.8s ease-out infinite' : ''
        }`,
      });
    }
  }

  const endDone = runSt === 'done';
  const loops = R.loops.map((l) => {
    const fx = x(l.from + 1) + PW / 2;
    const tx = x(l.to + 1) + PW / 2;
    return {
      d: `M ${fx.toFixed(0)} ${NODE_Y} C ${fx.toFixed(0)} 14, ${tx.toFixed(0)} 14, ${tx.toFixed(0)} ${NODE_Y - 8}`,
      head: `position:absolute;left:${(tx - 5).toFixed(0)}px;top:${NODE_Y - 9}px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:8px solid #F2B33D`,
      label: `↻ ${phaseAt(l.from).role.name} trả về ${formatClock(l.at)} · ${phaseAt(l.to).role.name} dùng lại session cũ`,
      labelStyle: `position:absolute;left:${((fx + tx) / 2 - 150).toFixed(0)}px;top:4px;width:300px;text-align:center;font-size:10px;font-weight:700;color:#F2B33D`,
    };
  });
  const fl = {
    loops,
    nodes,
    edges,
    cards,
    start: {
      cap: up ? `TỪ ${R.parent}` : 'START',
      label: up ? 'Team Lead' : R.key,
      aria: up ? `Xem session Team Lead của ticket cha ${R.parent}` : `Bắt đầu ${R.key}`,
      capStyle: `font-size:10px;font-weight:700;letter-spacing:0.06em;color:${up ? '#9CC2FF' : '#8A93A2'}`,
      labelStyle: `font-size:12px;font-weight:700;${up ? `color:${LEAD_COLOR}` : 'font-family:JetBrains Mono,monospace;color:#9CC2FF'}`,
      pick: () => {
        if (up) pickRun(up.id);
      },
      style:
        `position:absolute;left:${x(0).toFixed(0)}px;top:${MID - 30}px;width:${SW}px;height:60px;box-sizing:border-box;padding:0;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:inherit;` +
        (up
          ? `cursor:pointer;background:${hexA(LEAD_COLOR, 0.1)};border:1px solid ${hexA(LEAD_COLOR, 0.55)}`
          : 'cursor:default;background:#161A21;border:1px solid #3A404D'),
    },
    end: {
      label: R.end,
      style:
        `position:absolute;left:${endX.toFixed(0)}px;top:${MID - 30}px;width:${SW}px;height:60px;box-sizing:border-box;padding:0 8px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;` +
        (endDone
          ? 'background:rgba(76,195,138,0.10);border:1px solid #4CC38A;color:#5FD49C'
          : 'background:#12141A;border:1px dashed #3A404D;color:#8A93A2'),
    },
  };

  // ---- Handoff timeline --------------------------------------------------------------------------
  /** `order` sorts the timeline: the real time when there is one, else the label ("—", "bây giờ", "✓"). */
  const timeline: { t: string; order: string; who: string; c: string; text: string }[] = [];
  const add = (iso: string | null, label: string, who: string, c: string, text: string): void => {
    timeline.push({ t: iso ? formatClock(iso) : label, order: iso ?? label, who, c, text });
  };
  if (up && upSt === 'done') {
    add(
      up.doneAt,
      '',
      'Team Lead',
      LEAD_COLOR,
      `rã ticket cha ${R.parent} và bàn giao requirement.md, tasks.md (phần ${R.key}) cho ${phaseAt(firstLive).role.name}.`,
    );
  }
  R.phases.forEach((p, i) => {
    const role = p.role;
    if (p.st !== 'pending' && p.st !== 'skipped' && p.startedAt) {
      add(p.startedAt, '', role.name, role.color, `bắt đầu session “${JOB} · ${role.name}” để ${role.task}.`);
    }
    if (p.st === 'skipped') {
      add(null, '—', role.name, '#6B7385', `được bỏ qua theo cấu hình team cho loại ${R.type}.`);
    }
    if (p.st === 'failed') {
      add(p.startedAt, '', role.name, '#FF8F8F', `báo lỗi: ${p.error || p.out[0] || 'xem session'}.`);
    }
    if (p.st === 'waiting' && R.handoffs[i]?.st !== 'waiting') {
      add(
        null,
        'bây giờ',
        role.name,
        '#F2B33D',
        `đã xong, chờ bạn duyệt kết quả${p.out.length ? `: ${p.out.join(', ')}` : ''}.`,
      );
    }
    const h = R.handoffs[i];
    let fi = i;
    while (fi > 0 && phaseAt(fi).st === 'skipped') fi--;
    const fr = phaseAt(fi).role;
    const next = R.phases[i + 1]?.role.name ?? '';
    if (h && h.st === 'done' && h.at) {
      add(h.at, '', fr.name, fr.color, `bàn giao ${h.files.join(', ')} cho ${next}.`);
    }
    if (h && h.st === 'waiting') {
      add(
        null,
        'bây giờ',
        fr.name,
        '#F2B33D',
        `đã xong, AIDD chờ bạn xác nhận trong session để bàn giao ${h.files.join(', ')} cho ${next}.`,
      );
    }
  });
  R.loops.forEach((l) => {
    const to = phaseAt(l.to).role.name;
    add(
      l.at,
      '',
      phaseAt(l.from).role.name,
      '#F2B33D',
      `trả về ${to} (${l.note}) → ${to} tiếp tục trong session cũ “${JOB} · ${to}”, lượt 2.`,
    );
  });
  if (endDone) add(null, '✓', 'END', '#5FD49C', `${R.end}.`);
  timeline.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
  const events = timeline.map((e) => ({
    t: e.t,
    who: e.who,
    text: e.text,
    whoStyle: `font-weight:700;color:${e.c}`,
    dotStyle: `position:relative;z-index:1;width:10px;height:10px;margin-top:4px;border-radius:50%;flex-shrink:0;box-sizing:border-box;background:#14161D;border:2px solid ${e.c}`,
  }));

  // ---- Session panel -----------------------------------------------------------------------------
  const pi = Math.min(phaseIndex, P - 1);
  const p0 = phaseAt(pi);
  const role0 = p0.role;
  const s0 = S[p0.st];
  const fromStyle = `background:${hexA(role0.color, 0.08)};border:1px solid ${hexA(role0.color, 0.4)};border-radius:8px;padding:9px 12px;font-size:13px`;
  const LB: Partial<Record<SessionChatKind, [string, string]>> = {
    tool: ['TOOL', '#8A93A2'],
    result: ['KẾT QUẢ', '#5FD49C'],
    error: ['LỖI', '#FF8F8F'],
    from: [pi === 0 ? 'ĐẦU VÀO' : 'NHẬN BÀN GIAO', role0.color],
  };
  const chat = data.chat.map((m) => {
    const lb = LB[m.kind];
    return {
      text: m.text,
      style: m.kind === 'from' ? fromStyle : CHAT_STYLES[m.kind],
      hasLabel: !!lb,
      label: lb ? lb[0] : '',
      labelStyle: `font-size:10px;font-weight:700;letter-spacing:0.06em;margin-bottom:4px;color:${lb ? lb[1] : '#8A93A2'}`,
    };
  });
  const outH = R.handoffs[pi];
  const previousFiles = pi > 0 ? (R.handoffs[pi - 1]?.files ?? []) : [];
  const rounds = p0.rounds || 1;
  const sel = {
    runId: R.id,
    phase: pi,
    name: role0.name,
    model: role0.model,
    session: `${JOB} · ${role0.name}`,
    icon: role0.icon,
    statusLabel: p0.st === 'skipped' ? 'Bỏ qua' : s0.label,
    isPending: p0.st === 'pending',
    isSkipped: p0.st === 'skipped',
    hasSession: p0.st !== 'pending' && p0.st !== 'skipped',
    look: lookOf(p0),
    avatarStyle: `width:40px;height:40px;border-radius:12px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${role0.color};background:${hexA(role0.color, 0.14)};border:1px solid ${hexA(role0.color, 0.4)}`,
    pillStyle: `font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;color:${s0.c};background:${hexA(s0.c, 0.14)}`,
    metrics: [
      { label: 'Thời gian', value: formatPhaseDuration(p0.durationMs) },
      { label: 'Token', value: formatTokenCount(p0.tokens) },
      { label: 'Chi phí', value: formatUsd(p0.costUsd) },
      { label: 'Context', value: ctxOf(p0) },
    ],
    chat,
    placeholder: `Nhắn cho agent ${role0.name}… (Enter để gửi)`,
    fromName: pi === 0 ? (up ? `${R.parent} · Team Lead` : `START · ${R.key}`) : phaseAt(pi - 1).role.name,
    toName: pi === P - 1 ? 'END' : phaseAt(pi + 1).role.name,
    inputs:
      pi === 0
        ? up
          ? [`Jira ${R.key}`, `${R.parent}/requirement.md`, `${R.parent}/tasks.md`]
          : [`Jira ${R.key}`]
        : previousFiles.length
          ? previousFiles
          : ['—'],
    outputs: p0.out.length ? p0.out : ['—'],
    canApprove: !!(outH && outH.st === 'waiting'),
    approve: approveAt(pi),
    // The proposals of the dashboard's own agents are reviewed on their own screens.
    canReview: p0.st === 'waiting' && outH?.st !== 'waiting' && R.plugin !== OWN_PLUGIN,
    review: () => actions.approve(R.id, pi),
    proposalIn:
      p0.st === 'waiting' && R.plugin === OWN_PLUGIN ? (R.key === 'PLAN' ? 'Việc cá nhân' : 'Grade') : '',
    openSession: () => actions.openSession(R.id, pi),
    info: [
      { k: 'Team · plugin', v: `${R.team} · ${R.plugin}` },
      { k: 'Agent', v: role0.name },
      { k: 'Model', v: `${role0.model} (theo plugin)` },
      { k: 'Session', v: `${JOB} · ${role0.name}` },
      { k: 'Số lượt chạy', v: rounds + (rounds > 1 ? ' · dùng lại session cũ, không tạo mới' : '') },
      { k: 'Bắt đầu', v: formatClock(p0.startedAt) || '—' },
      { k: 'Thư mục bàn giao', v: `.planning/${R.key}/` },
      { k: 'Nhiệm vụ', v: role0.task },
    ],
  };

  const send = (): void => {
    const text = state.draft.trim();
    if (!text) return;
    actions.send(R.id, pi, text);
    actions.setState({ draft: '', tab: 'chat' });
  };

  const parentKey = R.parent || (R.lead ? R.key : '');
  const run = {
    hasParent: !!(R.parent || R.lead),
    parentKey,
    parentTitle: R.parent ? (leadOf(R.parent)?.title ?? '') : R.title,
    sibs: parentKey
      ? runs
          .filter(
            (candidate) => candidate.parent === parentKey || (candidate.lead && candidate.key === parentKey),
          )
          .map((candidate) => {
            const s = runStateOf(candidate);
            const on = candidate.id === R.id;
            return {
              id: candidate.id,
              key: candidate.lead ? `${candidate.key} · Team Lead` : candidate.key,
              label: `${candidate.title} · ${currentPhaseLabel(candidate)}`,
              pressed: on,
              pick: () => pickRun(candidate.id),
              dotStyle: `width:7px;height:7px;border-radius:50%;background:${S[s].c}`,
              style:
                "display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:999px;font:inherit;font-size:11px;font-weight:600;font-family:'JetBrains Mono',monospace;cursor:pointer;" +
                (on
                  ? 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.55)'
                  : 'background:#161920;color:#C9CED8;border:1px solid #2A2F3A'),
            };
          })
      : [],
    key: R.key,
    title: R.title,
    plugin: R.plugin,
    sub: `${R.team} · plugin ${R.plugin} · ${R.type} · ${formatDayMonth(R.date)} · ${P} phase · ${currentPhaseLabel(R)} · tổng ${costOf(R)}`,
  };

  return { run, fl, events, sel, send };
}

/**
 * Run groups by (date, start of the group): newest first is date descending then start descending, oldest first the
 * exact opposite. A group's date is its latest run's date; its start is the earliest phase start on that date
 * (a group nothing has started on yet counts as the latest of its day). Ties keep the order the server sent.
 */
export function orderRunGroups<G extends { runs: readonly AgentRun[]; lead?: AgentRun }>(
  groups: readonly G[],
  order: DateOrder,
): G[] {
  const keyOf = (group: G): { date: string; start: string } => {
    const all = group.lead ? [group.lead, ...group.runs] : [...group.runs];
    const date = all.reduce((latest, run) => (run.date > latest ? run.date : latest), '');
    const starts = all
      .filter((run) => run.date === date)
      .flatMap((run) => run.phases.map((phase) => phase.startedAt))
      .filter((at): at is string => at !== null)
      .map((at) => new Date(at).getTime());
    return {
      date,
      start: String(starts.length ? Math.min(...starts) : Number.MAX_SAFE_INTEGER).padStart(20, '0'),
    };
  };
  const keyed = groups.map((group, index) => ({ group, index, ...keyOf(group) }));
  const sign = order === 'asc' ? 1 : -1;
  keyed.sort(
    (a, b) =>
      sign *
        (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : 0) ||
      a.index - b.index,
  );
  return keyed.map(({ group }) => group);
}

export function buildAgentsView(data: AgentsData, state: AgentsState, actions: AgentsActions) {
  const runs = data.overview.runs;
  const leadOf = (key: string): AgentRun | undefined => runs.find((run) => run.lead && run.key === key);
  const selection = selectionOf(runs, state);

  const q = (state.q || '').trim().toLowerCase();
  const f = state.from || '';
  const t = state.to || '';
  const filtered = runs.filter((r) => {
    const pa = r.parent ? `${r.parent} ${leadOf(r.parent)?.title ?? ''}` : '';
    if (q && !`${r.key} ${r.title} ${pa}`.toLowerCase().includes(q)) return false;
    return (!f || r.date >= f) && (!t || r.date <= t);
  });
  const groups: { parent: string | null; lead?: AgentRun; runs: AgentRun[] }[] = [];
  const gIdx = new Map<string, number>();
  filtered.forEach((r) => {
    // A sub-task whose parent run is unknown is listed on its own.
    const pk = r.parent ? (leadOf(r.parent) ? r.parent : null) : r.lead ? r.key : null;
    const k = pk ?? `#${r.id}`;
    let index = gIdx.get(k);
    if (index === undefined) {
      index = groups.length;
      gIdx.set(k, index);
      groups.push({ parent: pk, runs: [] });
    }
    if (r.lead) {
      const lead = groups[index];
      if (lead) lead.lead = r;
    } else groups[index]?.runs.push(r);
  });
  const shown = orderRunGroups(groups, state.sort);
  const rpg: PageInfo = paginate(shown.length, state.page, PAGE_SIZE);
  const setRange = (from: string, to: string): void => actions.setState({ from, to, page: 0 });
  const rc = { from: f, to: t, quick: quickRanges(data.now), onChange: setRange };

  const pickRun = (id: string): void => {
    const picked = runs.find((run) => run.id === id);
    if (picked) actions.setState({ run: id, phase: openingPhaseOf(picked), tab: 'chat', draft: '' });
  };
  const selectedId = selection?.run.id ?? null;

  function runRow(r: AgentRun, child: boolean): RunRow {
    const on = selectedId === r.id;
    const s = runStateOf(r);
    const c = costOf(r);
    return {
      isRun: true,
      isParent: false,
      id: r.id,
      date: formatDayMonth(r.date),
      key: r.key,
      title: r.title,
      type: r.type,
      status: currentPhaseLabel(r),
      cost: c === '$0.00' ? '—' : c,
      pressed: on,
      treeStyle: child
        ? 'display:inline-block;width:12px;height:16px;margin:-10px 0 0 4px;border-left:1.5px solid #3A404D;border-bottom:1.5px solid #3A404D;border-bottom-left-radius:5px;flex-shrink:0'
        : 'display:none',
      typeStyle: typeStyleOf(r.type),
      statusStyle: `font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${S[s].c}`,
      dots: r.phases.map((p) => ({
        label: `${p.role.name}: ${S[p.st].label}`,
        style:
          'width:22px;height:6px;border-radius:999px;' +
          (p.st === 'skipped'
            ? 'border:1px dashed #4A5160;box-sizing:border-box'
            : `background:${S[p.st].c}`) +
          (p.st === 'running' ? ';animation:dcpulse 1.4s ease-out infinite' : ''),
      })),
      pick: () => pickRun(r.id),
      style: `${GRID}min-height:${child ? 46 : 52}px;padding:8px 18px;${
        on
          ? 'background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF'
          : `background:${child ? '#111319' : 'transparent'}`
      }`,
    };
  }

  const runRows: (RunRow | ParentRow)[] = [];
  shown.slice(rpg.start, rpg.end).forEach((g) => {
    const pa = g.parent ? leadOf(g.parent) : undefined;
    if (!g.parent || !pa) {
      const only = g.runs[0];
      if (only) runRows.push(runRow(only, false));
      return;
    }
    const parentKey = g.parent;
    const all = runs.filter((candidate) => candidate.parent === parentKey);
    const ls = runStateOf(pa);
    const lon = selectedId === pa.id;
    const open = !state.collapsed[parentKey];
    const cnt: Record<RunState, number> = { done: 0, waiting: 0, failed: 0, running: 0, pending: 0 };
    let worst: RunState = ls;
    let sum = runCost(pa);
    all.forEach((r) => {
      const s = runStateOf(r);
      cnt[s]++;
      if (RANK[s] > RANK[worst]) worst = s;
      sum += runCost(r);
    });
    const parts =
      ls === 'done' ? [`${cnt.done}/${all.length} xong`] : [`Team Lead · ${S[ls].label.toLowerCase()}`];
    if (cnt.waiting) parts.push(`${cnt.waiting} chờ bạn`);
    if (cnt.failed) parts.push(`${cnt.failed} lỗi`);
    if (cnt.running) parts.push(`${cnt.running} đang chạy`);
    runRows.push({
      isParent: true,
      isRun: false,
      id: pa.id,
      key: parentKey,
      pressed: lon,
      pick: () => pickRun(pa.id),
      title: pa.title,
      type: pa.type,
      chev: open ? '▾' : '▸',
      expanded: open,
      subCount:
        `${all.length} sub-task` +
        (pa.manual ? ` · +${pa.manual} bạn tự làm` : '') +
        (g.runs.length < all.length ? ` · ${g.runs.length} khớp lọc` : ''),
      status: parts.join(' · '),
      cost: `$${sum.toFixed(2)}`,
      segs: [
        {
          label: `Team Lead (ticket cha) · ${S[ls].label}`,
          style: `width:9px;height:9px;border-radius:50%;flex-shrink:0;margin-right:3px;box-sizing:border-box;border:2px solid ${LEAD_COLOR};background:${ls === 'done' ? LEAD_COLOR : 'transparent'}`,
        },
        ...all.map((r) => {
          const s = runStateOf(r);
          return {
            label: `${r.key} · ${currentPhaseLabel(r)}`,
            style: `flex:1;height:6px;border-radius:999px;background:${S[s].c}${s === 'running' ? ';animation:dcpulse 1.4s ease-out infinite' : ''}`,
          };
        }),
      ],
      toggle: () => actions.setState({ collapsed: { ...state.collapsed, [parentKey]: open } }),
      typeStyle: typeStyleOf(pa.type),
      statusStyle: `font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:${S[worst].c}`,
      style: `display:flex;align-items:stretch;gap:12px;padding:0 18px;border-bottom:1px solid #1E222B;${
        lon ? 'background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF' : 'background:#181B23'
      }`,
      chevStyle:
        'width:56px;flex-shrink:0;min-height:52px;padding:0;background:transparent;border:0;border-radius:8px;color:#A0A8B6;font:inherit;font-size:14px;cursor:pointer',
      mainStyle:
        'flex:1;min-width:0;display:grid;grid-template-columns:minmax(0,1fr) 110px 220px 70px;gap:12px;align-items:center;padding:8px 0;background:transparent;border:0;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer',
    });
    if (open) g.runs.forEach((r) => runRows.push(runRow(r, true)));
  });

  const counts = summarizeRuns(runs);
  const kpis = [
    { label: 'Lần chạy đang mở', value: String(counts.openRuns), c: '#7FB2FF' },
    { label: 'Phase đang chạy', value: String(counts.runningPhases), c: '#7FB2FF' },
    { label: 'Chờ bạn xác nhận', value: String(counts.waitingPhases), c: '#F2B33D' },
    { label: 'Phase lỗi', value: String(counts.failedPhases), c: '#FF8F8F' },
    { label: 'Token hôm nay', value: formatTokenCount(data.overview.today.tokens), c: '#A0A8B6' },
    { label: 'Chi phí hôm nay', value: formatUsd(data.overview.today.costUsd), c: '#A0A8B6' },
  ].map((k) => ({
    ...k,
    dotStyle: `display:inline-block;width:8px;height:8px;border-radius:50%;background:${k.c}`,
  }));
  const roster = data.overview.roster.map((r) => ({
    name: r.name,
    model: r.model,
    dotStyle: `width:7px;height:7px;border-radius:50%;background:${r.color}`,
    style:
      'display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:999px;font-size:11px;font-weight:600;color:#E7E9EE;background:#161920;border:1px solid #262A33',
  }));
  const legend = (['done', 'running', 'waiting', 'failed', 'pending', 'skipped'] as const).map((k) => ({
    label: S[k].label,
    dotStyle: `display:inline-block;width:8px;height:8px;border-radius:50%;${
      k === 'skipped' ? 'border:1.5px dashed #6B7385;box-sizing:border-box' : `background:${S[k].c}`
    }`,
  }));

  const detail = selection
    ? buildDetail(runs, selection.run, selection.phase, data, state, actions, pickRun)
    : null;

  return {
    activeRuns: String(counts.runningPhases),
    roster,
    kpis,
    legend,
    runCount: String(runs.length),
    runRows,
    noRuns: filtered.length === 0,
    rpg,
    rsort: {
      value: state.sort,
      options: DATE_ORDER_OPTIONS,
      onChange: (sort: DateOrder) => actions.setState({ sort, page: 0 }),
    },
    setPage: (page: number) => actions.setState({ page }),
    rc,
    q: state.q,
    onQ: (value: string) => actions.setState({ q: value, page: 0 }),
    /** Plugin of the selected run, for "Agent từ plugin …"; a dash when there is no run at all. */
    plugin: detail?.run.plugin ?? '—',
    /** The selected run; null when there is no run at all. */
    run: detail?.run ?? null,
    fl: detail?.fl ?? null,
    events: detail?.events ?? [],
    sel: detail?.sel ?? null,
    tab: state.tab,
    setTab: (tab: AgentsTab) => actions.setState({ tab }),
    isChat: state.tab === 'chat',
    isHandoff: state.tab === 'handoff',
    isInfo: state.tab === 'info',
    draft: state.draft,
    onDraft: (value: string) => actions.setState({ draft: value }),
    send: detail?.send ?? (() => undefined),
  };
}

export type AgentsView = ReturnType<typeof buildAgentsView>;

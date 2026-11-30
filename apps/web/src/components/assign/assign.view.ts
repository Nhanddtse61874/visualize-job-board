import {
  MODEL_IDS,
  type AssignAgentOption,
  type AssignAgentRef,
  type AssignDraft,
  type AssignKind,
  type AssignRequest,
  type AssignResult,
  type EffortLevel,
  type ModelName,
} from '@dev-cockpit/shared';
import { hexA } from '../../lib/design';

/** What the user has chosen in the "Giao cho agent" dialog. */
export interface AssignChoice {
  kind: AssignKind;
  agent: AssignAgentRef | null;
  /** Null: the agent's default. */
  model: ModelName | null;
  effort: EffortLevel | null;
  repo: string | null;
  branch: string;
  steps: string;
  when: 'now' | 'after' | 'pick';
  /** HH:mm for "Chọn giờ". */
  pickedTime: string;
}

export interface AssignActions {
  setKind(kind: AssignKind): void;
  pickAgent(ref: AssignAgentRef): void;
  setModel(model: ModelName): void;
  setEffort(effort: EffortLevel): void;
  setRepo(repo: string): void;
  setBranch(branch: string): void;
  setSteps(steps: string): void;
  setWhen(when: AssignChoice['when']): void;
  setPickedTime(time: string): void;
  start(): void;
  close(): void;
}

const ICONS = {
  terminal: 'M4 17l6-6-6-6 M12 19h8',
  award: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M8.21 13.89L7 23l5-3 5 3-1.21-9.12',
  list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
  spark: 'M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z',
  pen: 'M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z',
};

/** Colours and icons of design/prototype/Assign.dc.html. */
const SESSION_LOOK: [string, string] = ['#5FD49C', ICONS.terminal];
const OWN: Record<string, [string, string]> = {
  supervisor: ['#E89BD8', ICONS.award],
  planner: ['#7FB2FF', ICONS.list],
  assistant: ['#C9CED8', ICONS.spark],
  scribe: ['#4FD1C5', ICONS.pen],
};
const CHIP_COLORS: [RegExp, string][] = [
  [/^Jira/, '#7FB2FF'],
  [/CI lỗi/, '#FF8F8F'],
  [/^PR/, '#F2B33D'],
];

const sameRef = (a: AssignAgentRef | null, b: AssignAgentRef): boolean =>
  a !== null && a.kind === b.kind && (a.kind !== 'own' || (b.kind === 'own' && a.agent === b.agent));

const avatar = (color: string): string =>
  `width:34px;height:34px;border-radius:10px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`;
const cardStyle = (on: boolean): string =>
  `width:100%;display:flex;gap:12px;align-items:center;min-height:56px;padding:10px 12px;border-radius:12px;cursor:pointer;font:inherit;color:inherit;${on ? 'background:#1E2330;border:1px solid #5B9BFF' : 'background:#12141A;border:1px solid #262A33'}`;
const capStyle = (writes: boolean): string =>
  `font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;white-space:nowrap;${writes ? 'color:#5FD49C;background:rgba(95,212,156,0.14)' : 'color:#A0A8B6;background:rgba(160,168,182,0.12)'}`;

/** The choices the dialog starts with: the suggested agent and the first repository. */
export function initialChoice(draft: AssignDraft): AssignChoice {
  return {
    kind: draft.kind,
    agent: draft.suggested,
    model: null,
    effort: null,
    repo: draft.repos[0] ?? null,
    branch: draft.branch,
    steps: draft.steps,
    when: 'now',
    pickedTime: '',
  };
}

function selectedAgent(draft: AssignDraft, choice: AssignChoice): AssignAgentOption | null {
  if (!choice.agent) return null;
  return [draft.session, ...draft.own].find((option) => sameRef(choice.agent, option.ref)) ?? null;
}

/** The request the dialog sends, or null while something required is missing. */
export function requestOf(draft: AssignDraft, choice: AssignChoice): AssignRequest | null {
  const agent = selectedAgent(draft, choice);
  if (!agent || !choice.agent || !choice.steps.trim()) return null;
  const writes = choice.agent.kind === 'session';
  if (writes && !choice.repo) return null;
  const startAt =
    choice.when === 'after'
      ? (draft.after?.at ?? null)
      : choice.when === 'pick'
        ? choice.pickedTime || null
        : null;
  if (choice.when === 'pick' && !startAt) return null;
  return {
    source: draft.source,
    ref: draft.ref,
    kind: choice.kind,
    agent: choice.agent,
    model: choice.model ?? agent.model,
    effort: choice.effort ?? agent.effort,
    repo: writes ? choice.repo : null,
    branch: writes && choice.branch.trim() ? choice.branch.trim() : null,
    instructions: choice.steps.trim(),
    startAt,
  };
}

export function buildAssignView(
  draft: AssignDraft,
  choice: AssignChoice,
  state: { submitting: boolean; error: string | null; result: AssignResult | null },
  actions: AssignActions,
) {
  const agent = selectedAgent(draft, choice);
  const writes = choice.agent?.kind === 'session';
  const model = choice.model ?? agent?.model ?? 'Sonnet 5.5';
  const effort = choice.effort ?? agent?.effort ?? 'medium';

  const agents = [draft.session, ...draft.own].map((option) => {
    const on = sameRef(choice.agent, option.ref);
    const isSession = option.ref.kind === 'session';
    const [color, icon] =
      option.ref.kind === 'own' ? (OWN[option.ref.agent] ?? ['#C9CED8', ICONS.spark]) : SESSION_LOOK;
    return {
      key: option.ref.kind === 'own' ? option.ref.agent : 'session',
      name: option.name,
      model: option.model,
      does: option.does,
      icon,
      cap: isSession ? 'Đọc và ghi repo' : 'Chỉ đọc',
      capStyle: capStyle(isSession),
      pressed: on,
      pick: () => actions.pickAgent(option.ref),
      avatarStyle: avatar(color),
      style: cardStyle(on),
    };
  });

  const whenOptions: [AssignChoice['when'], string][] = [['now', 'Ngay']];
  if (draft.after) whenOptions.push(['after', `${draft.after.label} · ${draft.after.at}`]);
  whenOptions.push(['pick', 'Chọn giờ']);
  const whens = whenOptions.map(([id, label]) => {
    const on = choice.when === id;
    return {
      id,
      label,
      pressed: on,
      pick: () => actions.setWhen(id),
      style: `height:36px;padding:0 12px;border-radius:999px;cursor:pointer;font:inherit;font-size:13px;${on ? 'background:rgba(91,155,255,0.16);border:1px solid #5B9BFF;color:#E7E9EE;font-weight:600' : 'background:#12141A;border:1px solid #2A2F3A;color:#C9CED8'}`,
    };
  });

  const whenText =
    choice.when === 'now'
      ? 'ngay'
      : choice.when === 'after' && draft.after
        ? `lúc ${draft.after.at}`
        : choice.pickedTime
          ? `lúc ${choice.pickedTime}`
          : 'vào giờ bạn chọn';
  const changed = agent !== null && (model !== agent.model || effort !== agent.effort);
  const modelNote = agent
    ? `${writes ? 'Mặc định: ' : 'Mặc định ở Module & cài đặt: '}${agent.model} · ${agent.effort}${changed ? ` · lần này dùng ${model} · ${effort}` : ''}`
    : '';
  const runNote = writes
    ? `Mở terminal mới trong ${choice.repo ?? '…'} (${whenText}): claude --model ${MODEL_IDS[model]} --effort ${effort}, session tên "${draft.sessionName}". Plugin và skill đã cài trong Claude Code tự làm theo hướng dẫn; Claude Code hỏi bạn trước mỗi thao tác ghi.`
    : `Chạy nền bằng đăng nhập Claude Code (${whenText}), chỉ đọc. Kết quả hiện ở Trợ lý AI và Agent & phase.`;

  const chipColor = CHIP_COLORS.find(([pattern]) => pattern.test(draft.task.chip))?.[1] ?? '#7FB2FF';
  const ready = requestOf(draft, choice) !== null && !state.submitting;

  return {
    task: {
      ...draft.task,
      chipStyle: `font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;padding:2px 8px;border-radius:999px;color:${chipColor};background:${hexA(chipColor, 0.14)}`,
    },
    kind: choice.kind,
    agents,
    model,
    effort,
    modelNote,
    writes,
    readsOnly: !writes,
    repos: draft.repos,
    repo: choice.repo ?? '',
    noRepo: writes && draft.repos.length === 0,
    branch: choice.branch,
    steps: choice.steps,
    whens,
    picking: choice.when === 'pick',
    pickedTime: choice.pickedTime,
    runNote,
    startLabel: writes
      ? choice.when === 'now'
        ? 'Mở session Claude Code'
        : 'Lên lịch session'
      : choice.when === 'now'
        ? 'Chạy agent'
        : 'Lên lịch',
    canStart: ready,
    error: state.error,
    result: state.result,
    actions,
  };
}

export type AssignView = ReturnType<typeof buildAssignView>;

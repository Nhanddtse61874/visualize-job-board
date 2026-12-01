import {
  formatPhaseDuration,
  formatTokenCount,
  sessionNameOf,
  type AgentHandoff,
  type AgentPhase,
  type AgentRun,
  type HandoffState,
  type PhaseState,
  type SessionChatMessage,
} from '@dev-cockpit/shared';
import type { RoleKind } from './aidd-conventions.js';
import { OWN_TEAM, SESSION_PLUGIN } from './run-builder.js';
import { designRole, sessionRole } from './roles.js';

/**
 * The sample data of design/prototype/Agents.dc.html: the runs of the AIDD plugins.
 * The five runs of the dashboard's own agents are seeded by own-runs.demo.ts and merged in by the service.
 */

const MINUTE = 60_000;
const MODELS: Record<RoleKind, string> = {
  lead: 'Opus 5.5',
  design: 'Opus 5.5',
  dev: 'Sonnet 5.5',
  qa: 'Sonnet 5.5',
};

/** "20/11" + "09:42" → ISO timestamp in 2026 (local time). */
function at(date: string, time: string): string {
  const [day, month] = date.split('/').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(2026, (month ?? 1) - 1, day, hour, minute).toISOString();
}

interface DemoPhase {
  role: RoleKind;
  st: PhaseState;
  start?: string;
  minutes?: number;
  tokens?: number;
  cost?: number;
  ctx?: number;
  rounds?: number;
  out?: string[];
}
interface DemoHandoff {
  st: HandoffState;
  at?: string;
  files: string[];
}
interface DemoRun {
  id: string;
  lead?: boolean;
  manual?: number;
  team: string;
  plugin: string;
  parent?: string;
  key: string;
  title: string;
  type: string;
  date: string;
  end: string;
  doneAt?: string;
  loops?: { from: number; to: number; at: string; note: string }[];
  phases: DemoPhase[];
  handoffs: DemoHandoff[];
}

const ph = (role: RoleKind, st: PhaseState, detail: Omit<DemoPhase, 'role' | 'st'> = {}): DemoPhase => ({
  role,
  st,
  ...detail,
});
const ho = (st: HandoffState, time = '', files: string[] = []): DemoHandoff => ({ st, at: time, files });
const GAME = { team: 'Team Game', plugin: 'aidd-game' };
const PLATFORM = { team: 'Team Platform', plugin: 'aidd-platform' };

const RUNS: DemoRun[] = [
  {
    id: 'p140',
    lead: true,
    ...GAME,
    key: 'PROJ-140',
    title: 'Lobby realtime v2',
    type: 'Story',
    date: '20/11',
    end: 'Rã thành 4 sub-task',
    doneAt: '08:11',
    phases: [
      ph('lead', 'done', {
        start: '07:55',
        minutes: 16,
        tokens: 120_000,
        cost: 1.15,
        ctx: 21,
        out: ['requirement.md', 'tasks.md', '4 sub-task Jira: PROJ-142, 147, 149, 152'],
      }),
    ],
    handoffs: [],
  },
  {
    id: 'r1',
    ...GAME,
    parent: 'PROJ-140',
    key: 'PROJ-142',
    title: 'Refactor lobby socket handlers',
    type: 'Sub-task',
    date: '20/11',
    end: 'PR #221 · CI đang chạy',
    phases: [
      ph('design', 'done', {
        start: '09:42',
        minutes: 22,
        tokens: 210_000,
        cost: 2.05,
        ctx: 31,
        out: ['design.md'],
      }),
      ph('dev', 'running', {
        start: '10:05',
        minutes: 18,
        tokens: 412_000,
        cost: 3.84,
        ctx: 38,
        out: ['PR #221 (đang làm)'],
      }),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('done', '10:05', ['design.md']), ho('pending', '', ['PR #221', 'diff'])],
  },
  {
    id: 'r2',
    ...GAME,
    parent: 'PROJ-140',
    key: 'PROJ-147',
    title: 'Migration bảng sessions',
    type: 'Sub-task',
    date: '20/11',
    end: 'Chưa có PR',
    phases: [
      ph('design', 'waiting', {
        start: '08:45',
        minutes: 19,
        tokens: 168_000,
        cost: 1.62,
        ctx: 27,
        out: ['design.md', 'migration-plan.md'],
      }),
      ph('dev', 'pending'),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('waiting', '', ['design.md', 'migration-plan.md']), ho('pending')],
  },
  {
    id: 'r3',
    ...GAME,
    parent: 'PROJ-140',
    key: 'PROJ-149',
    title: 'E2E test lobby',
    type: 'Sub-task',
    date: '20/11',
    end: 'PR #219 · CI lỗi E2E',
    phases: [
      ph('design', 'skipped'),
      ph('dev', 'done', {
        start: '08:15',
        minutes: 26,
        tokens: 301_000,
        cost: 1.71,
        ctx: 33,
        out: ['PR #219'],
      }),
      ph('qa', 'failed', {
        start: '09:48',
        minutes: 15,
        tokens: 233_000,
        cost: 1.2,
        ctx: 27,
        out: ['test-report.md (3/24 fail)'],
      }),
    ],
    handoffs: [ho('skip'), ho('done', '09:48', ['PR #219'])],
  },
  {
    id: 'r11',
    ...GAME,
    parent: 'PROJ-140',
    key: 'PROJ-152',
    title: 'Chặn join khi phòng đầy',
    type: 'Sub-task',
    date: '20/11',
    end: 'Chưa có PR',
    phases: [ph('design', 'pending'), ph('dev', 'pending'), ph('qa', 'pending')],
    handoffs: [ho('pending'), ho('pending')],
  },
  {
    id: 'p146',
    lead: true,
    manual: 1,
    ...GAME,
    key: 'PROJ-146',
    title: 'Màn hình kết quả ván chơi',
    type: 'Story',
    date: '20/11',
    end: 'Rã thành 3 sub-task',
    doneAt: '09:32',
    phases: [
      ph('lead', 'done', {
        start: '09:20',
        minutes: 12,
        tokens: 81_000,
        cost: 0.78,
        ctx: 15,
        out: ['requirement.md', 'tasks.md', '3 sub-task Jira: PROJ-148, 154, 144 (bạn làm)'],
      }),
    ],
    handoffs: [],
  },
  {
    id: 'r4',
    ...GAME,
    parent: 'PROJ-146',
    key: 'PROJ-148',
    title: 'UI bảng kết quả cuối ván',
    type: 'Sub-task',
    date: '20/11',
    end: 'Chưa có PR',
    phases: [
      ph('design', 'running', {
        start: '09:55',
        minutes: 20,
        tokens: 150_000,
        cost: 1.44,
        ctx: 22,
        out: ['design.md (đang viết)'],
      }),
      ph('dev', 'pending'),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('pending'), ho('pending')],
  },
  {
    id: 'r12',
    ...GAME,
    parent: 'PROJ-146',
    key: 'PROJ-154',
    title: 'API lưu kết quả ván',
    type: 'Sub-task',
    date: '20/11',
    end: 'PR #223 · nháp',
    phases: [
      ph('design', 'skipped'),
      ph('dev', 'running', {
        start: '10:20',
        minutes: 8,
        tokens: 90_000,
        cost: 0.52,
        ctx: 12,
        out: ['PR #223 (đang làm)'],
      }),
      ph('qa', 'pending'),
    ],
    handoffs: [ho('skip'), ho('pending')],
  },
  {
    id: 'r5',
    ...GAME,
    loops: [{ from: 3, to: 2, at: '08:31', note: '2 test reconnect fail' }],
    key: 'PROJ-138',
    title: 'Fix reconnect khi mất mạng',
    type: 'Bug',
    date: '19/11',
    end: 'PR #212 đã merge',
    phases: [
      ph('lead', 'done', {
        start: '07:40',
        minutes: 9,
        tokens: 58_000,
        cost: 0.55,
        ctx: 12,
        out: ['tasks.md'],
      }),
      ph('design', 'skipped'),
      ph('dev', 'done', {
        start: '07:50',
        minutes: 31,
        tokens: 640_000,
        cost: 5.95,
        ctx: 52,
        rounds: 2,
        out: ['PR #212'],
      }),
      ph('qa', 'done', {
        start: '08:22',
        minutes: 12,
        tokens: 110_000,
        cost: 0.64,
        ctx: 16,
        rounds: 2,
        out: ['test-report.md (18/18 pass)'],
      }),
    ],
    handoffs: [ho('skip'), ho('done', '07:50', ['tasks.md']), ho('done', '08:22', ['PR #212'])],
  },
  {
    id: 'r8',
    ...GAME,
    key: 'PROJ-131',
    title: 'Bộ đếm thời gian lượt chơi',
    type: 'Story',
    date: '10/11',
    end: 'PR #205 đã merge',
    phases: [
      ph('lead', 'done', { start: '09:00', minutes: 10, tokens: 70_000, cost: 0.66, ctx: 13 }),
      ph('design', 'done', { start: '09:15', minutes: 18, tokens: 140_000, cost: 1.35, ctx: 21 }),
      ph('dev', 'done', { start: '09:40', minutes: 40, tokens: 520_000, cost: 2.9, ctx: 41 }),
      ph('qa', 'done', { start: '10:25', minutes: 14, tokens: 120_000, cost: 0.7, ctx: 17 }),
    ],
    handoffs: [
      ho('done', '09:15', ['requirement.md', 'tasks.md']),
      ho('done', '09:40', ['design.md']),
      ho('done', '10:25', ['PR #205']),
    ],
  },
  {
    id: 'r9',
    ...PLATFORM,
    key: 'PROJ-125',
    title: 'Lỗi hiển thị vai trò khi reload',
    type: 'Bug',
    date: '03/11',
    end: 'PR #198 đã merge',
    phases: [
      ph('lead', 'done', { start: '14:00', minutes: 6, tokens: 40_000, cost: 0.38, ctx: 9 }),
      ph('design', 'skipped'),
      ph('dev', 'done', { start: '14:08', minutes: 17, tokens: 190_000, cost: 1.05, ctx: 24 }),
      ph('qa', 'done', { start: '14:30', minutes: 9, tokens: 80_000, cost: 0.45, ctx: 12 }),
    ],
    handoffs: [ho('skip'), ho('done', '14:08', ['tasks.md']), ho('done', '14:30', ['PR #198'])],
  },
  {
    id: 'r10',
    ...GAME,
    key: 'PROJ-120',
    title: 'Lobby realtime cơ bản',
    type: 'Story',
    date: '28/10',
    end: 'PR #190 đã merge',
    phases: [
      ph('lead', 'done', { start: '10:00', minutes: 15, tokens: 100_000, cost: 0.95, ctx: 19 }),
      ph('design', 'done', { start: '10:20', minutes: 25, tokens: 230_000, cost: 2.2, ctx: 33 }),
      ph('dev', 'done', { start: '10:50', minutes: 55, tokens: 700_000, cost: 3.9, ctx: 55 }),
      ph('qa', 'done', { start: '11:50', minutes: 20, tokens: 160_000, cost: 0.9, ctx: 22 }),
    ],
    handoffs: [
      ho('done', '10:20', ['requirement.md', 'tasks.md']),
      ho('done', '10:50', ['design.md']),
      ho('done', '11:50', ['PR #190']),
    ],
  },
];

function toRun(run: DemoRun): AgentRun {
  const [day, month] = run.date.split('/');
  const phases: AgentPhase[] = run.phases.map((phase) => ({
    role: designRole(phase.role, MODELS[phase.role]),
    st: phase.st,
    startedAt: phase.start ? at(run.date, phase.start) : null,
    durationMs: phase.minutes === undefined ? null : phase.minutes * MINUTE,
    tokens: phase.tokens ?? null,
    costUsd: phase.cost ?? null,
    contextPercent: phase.ctx ?? null,
    rounds: phase.rounds ?? 1,
    out: phase.out ?? [],
    error: null,
    sessionId: null,
    settledAt: null,
  }));
  const handoffs: AgentHandoff[] = run.handoffs.map((handoff) => ({
    st: handoff.st,
    at: handoff.at ? at(run.date, handoff.at) : null,
    files: handoff.files,
  }));
  return {
    id: run.id,
    lead: run.lead ?? false,
    manual: run.manual ?? 0,
    team: run.team,
    plugin: run.plugin,
    parent: run.parent ?? null,
    key: run.key,
    job: null,
    title: run.title,
    type: run.type,
    date: `2026-${month}-${day}`,
    end: run.end,
    doneAt: run.doneAt ? at(run.date, run.doneAt) : null,
    loops: (run.loops ?? []).map((loop) => ({ ...loop, at: at(run.date, loop.at) })),
    phases,
    handoffs,
  };
}

export const DEMO_AIDD_RUNS: AgentRun[] = RUNS.map(toRun);

/** The run of a ticket given to a plain Claude Code session ("Giao cho agent"): it stopped and waits for the user. */
export const DEMO_SESSION_RUNS: AgentRun[] = [
  {
    id: 'cc1',
    lead: false,
    manual: 0,
    team: OWN_TEAM,
    plugin: SESSION_PLUGIN,
    parent: null,
    key: 'PROJ-151',
    job: null,
    title: 'Cập nhật tài liệu deploy',
    type: 'Task',
    date: '2026-11-20',
    end: 'Chưa có PR',
    doneAt: null,
    loops: [],
    phases: [
      {
        role: sessionRole('Opus 5.5'),
        st: 'waiting',
        startedAt: at('20/11', '09:30'),
        durationMs: 6 * MINUTE,
        tokens: 95_000,
        costUsd: 0.48,
        contextPercent: 11,
        rounds: 1,
        out: ['deploy-guide.md'],
        error: null,
        sessionId: null,
        settledAt: null,
      },
    ],
    handoffs: [],
  },
];

/** Subject under which demo mode stores the approval of a sample phase. */
export const demoReviewSubject = (runId: string, phaseIndex: number): string => `demo:${runId}:${phaseIndex}`;

/** Demo mode: a sample phase the user approved shows as done. */
export function withDemoApprovals(run: AgentRun, approvals: ReadonlyMap<string, string>): AgentRun {
  let changed = false;
  const phases = run.phases.map((phase, index) => {
    if (
      phase.st !== 'waiting' ||
      run.handoffs[index]?.st === 'waiting' ||
      !approvals.has(demoReviewSubject(run.id, index))
    )
      return phase;
    changed = true;
    return { ...phase, st: 'done' as const };
  });
  return changed ? { ...run, phases } : run;
}

/** "Token hôm nay" and "Chi phí hôm nay" as the design shows them. */
export const DEMO_TODAY = { tokens: 2_410_000, costUsd: 15.52 };

/**
 * The sample conversation the design shows for a phase, built from the run exactly as the
 * prototype's renderVals() does.
 */
export function demoChat(runs: readonly AgentRun[], runId: string, phaseIndex: number): SessionChatMessage[] {
  const run = runs.find((candidate) => candidate.id === runId);
  const phase = run?.phases[phaseIndex];
  if (!run || !phase || phase.st === 'pending' || phase.st === 'skipped') return [];
  const role = phase.role;
  const up = run.parent
    ? runs.find((candidate) => candidate.lead && candidate.key === run.parent)
    : undefined;
  const previous = phaseIndex > 0 ? (run.handoffs[phaseIndex - 1]?.files ?? []) : [];
  const folder = `.planning/${run.key}/`;

  const chat: SessionChatMessage[] = [
    {
      kind: 'from',
      text:
        phaseIndex === 0
          ? up
            ? `Sub-task ${run.key}: ${run.title} · nhận bàn giao từ ${run.parent} · Team Lead: requirement.md, tasks.md`
            : `Ticket ${run.key}: ${run.title}`
          : `Nhận bàn giao: ${previous.join(', ') || '—'}`,
    },
    { kind: 'assistant', text: `Mình là agent ${role.name}, nhiệm vụ ${role.task} cho ${run.key}.` },
    {
      kind: 'tool',
      text: `Read ${phaseIndex === 0 ? `Jira ${run.key}` : folder + (previous[0] || 'tasks.md')}`,
    },
  ];
  if (phase.out.length) {
    chat.push({
      kind: 'tool',
      text: `Write ${phase.out.map((file) => (file.startsWith('PR') ? file : folder + file)).join(', ')}`,
    });
  }
  if (phase.rounds > 1) {
    chat.push({
      kind: 'from',
      text: 'Lượt 2 · phase được chạy lại sau khi QA trả về · tiếp tục trong cùng session này',
    });
  }
  if (phase.st === 'done' || phase.st === 'waiting') {
    chat.push({
      kind: 'result',
      text: `Đã xong phase ${role.name}. Bàn giao: ${phase.out.join(', ') || '—'}`,
    });
  }
  if (phase.st === 'running') {
    chat.push({
      kind: 'assistant',
      text: `Đang làm… (${formatPhaseDuration(phase.durationMs)}, ${formatTokenCount(phase.tokens)} token)`,
    });
  }
  if (phase.st === 'failed')
    chat.push({ kind: 'error', text: phase.out[0] || 'Có lỗi, xem log trong session.' });
  return chat;
}

/** What the prototype appends when a message is sent: the message and the agent's acknowledgement. */
export function demoReply(run: AgentRun, phaseIndex: number, text: string): SessionChatMessage[] {
  const role = run.phases[phaseIndex]?.role;
  return [
    { kind: 'user', text },
    {
      kind: 'assistant',
      text: `Đã nhận. Mình sẽ xử lý trong session ${role ? sessionNameOf(run, role) : run.job || run.key}.`,
    },
  ];
}

import type { BoardPhase, BoardPhaseState, BoardRun, TicketWork, WorkStatus } from '@dev-cockpit/shared';

const MINUTE = 60_000;

function phase(
  name: string,
  model: string,
  state: BoardPhaseState,
  minutes?: number,
  tokens?: number,
  costUsd?: number,
  error?: string,
): BoardPhase {
  const ran = state !== 'pending';
  return {
    name,
    model,
    state,
    durationMs: ran && minutes ? minutes * MINUTE : null,
    tokens: ran ? (tokens ?? null) : null,
    costUsd: ran ? (costUsd ?? null) : null,
    error: error ?? null,
    sessionId: ran ? `demo-${name.toLowerCase().replace(/\s+/g, '-')}` : null,
  };
}

const OPUS = 'Opus 5.5';
const SONNET = 'Sonnet 5.5';
const aidd = (design: BoardPhase, develop: BoardPhase, qa: BoardPhase): BoardPhase[] => [design, develop, qa];

/** Agent runs of design/prototype/Jira.dc.html, by ticket. */
const RUNS: [string, string, BoardPhase[]][] = [
  [
    'PROJ-153',
    '2026-11-18',
    [phase('Claude Code', OPUS, 'failed', 9, 412_000, 0.62, 'rate_limit · hết hạn mức tuần')],
  ],
  ['PROJ-140', '2026-11-20', [phase('Team Lead', OPUS, 'done', 14, 610_000, 1.1)]],
  [
    'PROJ-142',
    '2026-11-20',
    aidd(
      phase('Design', OPUS, 'done', 11, 520_000, 0.92),
      phase('Develop', SONNET, 'running', 18, 1_900_000, 3.84),
      phase('QA', SONNET, 'pending'),
    ),
  ],
  [
    'PROJ-147',
    '2026-11-20',
    aidd(
      phase('Design', OPUS, 'waiting', 19, 880_000, 1.62),
      phase('Develop', SONNET, 'pending'),
      phase('QA', SONNET, 'pending'),
    ),
  ],
  [
    'PROJ-149',
    '2026-11-20',
    aidd(
      phase('Design', OPUS, 'done', 12, 470_000, 0.84),
      phase('Develop', SONNET, 'done', 22, 1_100_000, 2.1),
      phase('QA', SONNET, 'failed', 15, 640_000, 1.2, '3/24 test fail · timeout socket'),
    ),
  ],
  ['PROJ-146', '2026-11-20', [phase('Team Lead', OPUS, 'done', 10, 540_000, 0.95)]],
  [
    'PROJ-148',
    '2026-11-20',
    aidd(
      phase('Design', OPUS, 'running', 20, 760_000, 1.44),
      phase('Develop', SONNET, 'pending'),
      phase('QA', SONNET, 'pending'),
    ),
  ],
  [
    'PROJ-154',
    '2026-11-20',
    aidd(
      phase('Design', OPUS, 'done', 9, 390_000, 0.71),
      phase('Develop', SONNET, 'running', 16, 1_200_000, 2.35),
      phase('QA', SONNET, 'pending'),
    ),
  ],
  [
    'PROJ-138',
    '2026-11-19',
    aidd(
      phase('Design', OPUS, 'done', 8, 350_000, 0.66),
      phase('Develop', SONNET, 'done', 25, 1_400_000, 2.8),
      phase('QA', SONNET, 'done', 11, 460_000, 0.9),
    ),
  ],
  ['PROJ-136', '2026-11-19', [phase('Claude Code', SONNET, 'done', 14, 600_000, 0.88)]],
  ['PROJ-151', '2026-11-20', [phase('Claude Code', OPUS, 'waiting', 6, 95_000, 0.48)]],
  [
    'PROJ-156',
    '2026-11-20',
    [phase('Develop', SONNET, 'running', 7, 310_000, 0.58), phase('QA', SONNET, 'pending')],
  ],
];

export const DEMO_BOARD_RUNS = new Map<string, BoardRun[]>(
  RUNS.map(([key, date, phases]) => [key, [{ id: `demo-${key}`, date, phases }]]),
);

/** Agent state per ticket as drawn in design/prototype/Jira.dc.html. */
const WORK: [string, WorkStatus, string][] = [
  ['PROJ-153', 'failed', 'Claude Code · lỗi'],
  ['PROJ-140', 'waiting', 'Team Lead ✓ · 1 chờ bạn · 1 lỗi'],
  ['PROJ-142', 'running', 'Develop · đang chạy'],
  ['PROJ-147', 'waiting', 'Chờ bạn xác nhận → Develop'],
  ['PROJ-149', 'failed', 'QA · lỗi 3/24 test'],
  ['PROJ-146', 'running', 'Team Lead ✓ · 2 đang chạy'],
  ['PROJ-148', 'running', 'Design · đang chạy'],
  ['PROJ-154', 'running', 'Develop · đang chạy'],
  ['PROJ-151', 'waiting', 'Claude Code xong · chờ bạn duyệt'],
  ['PROJ-144', 'you', 'Bạn làm · 11:30'],
  ['PROJ-145', 'you', 'Bạn review PR #218 · CI pass'],
  ['PROJ-138', 'done', 'QA pass · PR #212 đã merge'],
  ['PROJ-136', 'done', 'Xong · PR #210'],
  ['PROJ-131', 'done', 'Xong · PR #204'],
  ['PROJ-135', 'done', 'Xong · PR #207'],
  ['PROJ-133', 'done', 'Xong · PR #201'],
  ['PROJ-130', 'done', 'Xong · PR #198'],
  ['PROJ-129', 'done', 'Xong · PR #196'],
  ['PROJ-127', 'done', 'Xong · PR #193'],
  ['PROJ-156', 'running', 'Develop · đang chạy'],
  ['PROJ-134', 'done', 'Xong · PR #206'],
  ['PROJ-132', 'done', 'Xong · PR #202'],
  ['PROJ-128', 'done', 'Xong · PR #195'],
];

export const DEMO_BOARD_WORK = new Map<string, TicketWork>(
  WORK.map(([key, status, text]) => [key, { status, text }]),
);

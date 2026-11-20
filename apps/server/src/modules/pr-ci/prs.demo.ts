import type { PrCiState, PrReviewState, PullRequest } from '@dev-cockpit/shared';

const pr = (
  number: number,
  title: string,
  ticket: string,
  meta: string,
  ci: PrCiState,
  review: PrReviewState,
  author = 'toi',
): PullRequest => ({
  number,
  title,
  repo: 'gameboard/gameboard-api',
  url: `https://github.com/gameboard/gameboard-api/pull/${number}`,
  author,
  branch: '',
  ticket,
  ci,
  review,
  mergedAt: review === 'merged' ? new Date(2026, 10, 19, 16, 0).toISOString() : null,
  meta,
});

/** "PR & CI" as drawn in design/prototype/Main.dc.html. */
export const DEMO_PRS: PullRequest[] = [
  pr(
    218,
    'Thông báo realtime cho người chơi',
    'PROJ-145',
    'PROJ-145 · của Quang Huy · hạn review 15:00',
    'pass',
    'mine',
    'quanghuy',
  ),
  pr(
    221,
    'Refactor lobby socket handlers',
    'PROJ-142',
    'PROJ-142 · session PROJ-142 · Develop',
    'run',
    'draft',
  ),
  pr(219, 'E2E test lobby', 'PROJ-149', 'PROJ-149 · QA báo 3/24 test fail · timeout socket', 'fail', 'open'),
  pr(223, 'API lưu kết quả ván', 'PROJ-154', 'PROJ-154 · session PROJ-154 · Develop', 'none', 'draft'),
  pr(212, 'Fix reconnect khi mất mạng', 'PROJ-138', 'PROJ-138 · merge 19/11', 'pass', 'merged'),
];

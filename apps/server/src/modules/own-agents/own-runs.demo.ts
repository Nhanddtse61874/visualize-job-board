import type { OwnRun } from '@dev-cockpit/shared';
import type { OwnRunsService } from './own-runs.service.js';

const MINUTE = 60_000;
const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString();

type DemoRun = Pick<OwnRun, 'id' | 'agent' | 'kind' | 'key' | 'title' | 'job' | 'model' | 'effort'> &
  Pick<OwnRun, 'startedAt' | 'durationMs' | 'tokens' | 'costUsd' | 'contextPercent' | 'outputs' | 'end'>;

/** The dashboard-agent runs listed on design/prototype/Agents.dc.html. */
const DEMO_RUNS: DemoRun[] = [
  {
    id: 'as1',
    agent: 'assistant',
    kind: 'assist',
    key: 'ASSIST',
    job: 'Lịch hôm nay 20/11',
    title: 'Gợi ý khối tập trung và chuẩn bị 1:1',
    model: 'Haiku 5.5',
    effort: 'low',
    startedAt: at(20, 8, 0),
    durationMs: 1 * MINUTE,
    tokens: 22_000,
    costUsd: 0.02,
    contextPercent: 4,
    outputs: ['Khối tập trung 11:30 · PROJ-144', '3 điểm cho 1:1 với Team Lead'],
    end: 'Hiện trên Tổng quan',
  },
  {
    id: 'pl1',
    agent: 'planner',
    kind: 'plan',
    key: 'PLAN',
    job: 'Giảm thời gian vào lobby dưới 1 giây',
    title: 'Giảm thời gian vào lobby dưới 1 giây · đề xuất từ nhật ký 19/11',
    model: 'Sonnet 5.5',
    effort: 'medium',
    startedAt: at(19, 21, 1),
    durationMs: 4 * MINUTE,
    tokens: 58_000,
    costUsd: 0.47,
    contextPercent: 9,
    outputs: ['plan_lobby-load_20261119.md (v14)'],
    end: 'Bạn đã duyệt · plan v14',
  },
  {
    id: 'pl2',
    agent: 'planner',
    kind: 'plan',
    key: 'PLAN',
    job: 'Chuẩn hóa quy trình code review',
    title: 'Chuẩn hóa quy trình code review · đề xuất từ nhật ký 19/11',
    model: 'Sonnet 5.5',
    effort: 'medium',
    startedAt: at(19, 17, 36),
    durationMs: 3 * MINUTE,
    tokens: 48_000,
    costUsd: 0.41,
    contextPercent: 8,
    outputs: ['plan_code-review_20261119.md (v6)'],
    end: 'Bạn đã duyệt · plan v6',
  },
  {
    // Refreshed: the proposal of the 19/11 log was replaced by the run above (the one applied as v14).
    id: 'pl3',
    agent: 'planner',
    kind: 'plan',
    key: 'PLAN',
    job: 'Giảm thời gian vào lobby dưới 1 giây',
    title: 'Giảm thời gian vào lobby dưới 1 giây · đề xuất từ nhật ký 19/11',
    model: 'Sonnet 5.5',
    effort: 'medium',
    startedAt: at(19, 20, 48),
    durationMs: 4 * MINUTE,
    tokens: 55_000,
    costUsd: 0.44,
    contextPercent: 9,
    outputs: [],
    end: 'Đề xuất đã được thay',
  },
  {
    id: 'r6',
    agent: 'supervisor',
    kind: 'grade',
    key: 'GRADE',
    job: null,
    title: 'Đánh giá grade roles FY2026_2nd · lần #3',
    model: 'Opus 5.5',
    effort: 'high',
    startedAt: at(18, 21, 10),
    durationMs: 19 * MINUTE,
    tokens: 880_000,
    costUsd: 9.4,
    contextPercent: 44,
    outputs: ['grade_eval_FY2026_2nd_toi_20261118.md'],
    end: 'Kết quả đánh giá',
  },
  {
    id: 'r7',
    agent: 'scribe',
    kind: 'log',
    key: 'LOG',
    job: null,
    title: 'Log họp · Design review màn hình kết quả',
    model: 'Haiku 5.5',
    effort: 'low',
    startedAt: at(16, 15, 5),
    durationMs: 2 * MINUTE,
    tokens: 41_000,
    costUsd: 0.02,
    contextPercent: 6,
    outputs: [
      'meeting_design-review-man-hinh-ket-qua_20261116.md',
      'meeting_design-review-man-hinh-ket-qua_20261116_summary.md',
    ],
    end: 'Log đầy đủ + tóm tắt',
  },
];

export function seedDemoOwnRuns(runs: OwnRunsService): void {
  for (const run of DEMO_RUNS) runs.insert({ ...run, status: 'done', sessionId: null, error: null });
}

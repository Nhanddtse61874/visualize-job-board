import type { OverviewPhase, TicketWork, WorkStatus } from '@dev-cockpit/shared';
import type { DemoLlmClient } from '../../llm/demo-llm.client.js';
import type { AssistantService } from './assistant.service.js';
import type { OverviewSources } from './overview-sources.js';

const today = (hour: number, minute: number): string => new Date(2026, 10, 20, hour, minute).toISOString();

const phase = (
  task: string,
  agent: string,
  model: string,
  parent: string | null,
  title: string,
  status: WorkStatus,
  progress: number,
  step: string,
  time: string,
  cost: string,
  ctx: string,
): OverviewPhase => ({
  name: `${task} · ${agent}`,
  model: parent ? `${model} · sub-task của ${parent}` : model,
  task,
  title,
  status,
  handoff: status === 'waiting' && step.includes('bàn giao'),
  progress,
  step,
  time,
  cost,
  ctx,
});

const WORK: [string, WorkStatus, string][] = [
  ['PROJ-140', 'waiting', 'Team Lead ✓ · 1 chờ bạn · 1 lỗi'],
  ['PROJ-142', 'running', 'Develop · đang chạy'],
  ['PROJ-147', 'waiting', 'Chờ bạn xác nhận → Develop'],
  ['PROJ-149', 'failed', 'QA · lỗi 3/24 test'],
  ['PROJ-152', 'idle', 'Chưa chạy'],
  ['PROJ-151', 'waiting', 'Claude Code xong · chờ bạn duyệt'],
  ['PROJ-146', 'running', 'Team Lead ✓ · 2 đang chạy'],
  ['PROJ-148', 'running', 'Design · đang chạy'],
  ['PROJ-154', 'running', 'Develop · đang chạy'],
  ['PROJ-144', 'you', 'Bạn làm · 11:30'],
  ['PROJ-145', 'you', 'Bạn review PR #218 · CI pass'],
  ['PROJ-138', 'done', 'QA pass · PR #212 đã merge'],
  ['PROJ-153', 'failed', 'Claude Code · lỗi'],
];

const ONE_ON_ONE_NOTES = [
  'Ghi chú chuẩn bị cho 1:1 với Team Lead:',
  '1. Tiến độ PROJ-140: 1 sub-task chờ xác nhận, 1 sub-task lỗi test E2E.',
  '2. Đề xuất dùng endpoint bootstrap làm chuẩn cho các màn khác.',
  '3. Kế hoạch học system design mỗi thứ 6 cùng team.',
].join('\n');

/** The Overview exactly as drawn in design/prototype/Main.dc.html, for the parts owned by other modules. */
export const DEMO_OVERVIEW_SOURCES: OverviewSources = {
  phases: () => [
    phase(
      'PROJ-142',
      'Develop',
      'Sonnet 5.5',
      'PROJ-140',
      'Refactor lobby socket handlers',
      'running',
      66,
      'Phase 2/3 · đang chạy test',
      '18m',
      '$3.84',
      '38%',
    ),
    phase(
      'PROJ-147',
      'Design',
      'Opus 5.5',
      'PROJ-140',
      'Migration bảng sessions',
      'waiting',
      50,
      'Xong · chờ bạn xác nhận bàn giao → Develop',
      '19m',
      '$1.62',
      '27%',
    ),
    phase(
      'PROJ-148',
      'Design',
      'Opus 5.5',
      'PROJ-146',
      'UI bảng kết quả cuối ván',
      'running',
      40,
      'Phase 1/3 · đang viết design.md',
      '20m',
      '$1.44',
      '22%',
    ),
    phase(
      'PROJ-149',
      'QA',
      'Sonnet 5.5',
      'PROJ-140',
      'E2E test lobby',
      'failed',
      100,
      'Lỗi: 3/24 test fail · chờ trả về Develop',
      '15m',
      '$1.20',
      '27%',
    ),
    phase(
      'PROJ-151',
      'Claude Code',
      'Opus 5.5',
      null,
      'Cập nhật tài liệu deploy',
      'waiting',
      100,
      'Xong · chờ bạn duyệt kết quả',
      '6m',
      '$0.48',
      '11%',
    ),
  ],
  ticketWork: () => new Map(WORK.map(([key, status, text]): [string, TicketWork] => [key, { status, text }])),
  agentTimeline: () => [
    {
      at: today(8, 11),
      until: null,
      title: 'PROJ-140 · Team Lead rã thành 4 sub-task',
      meta: 'Bàn giao requirement.md, tasks.md cho Design của từng sub-task',
      kind: 'agent',
      action: null,
    },
    {
      at: today(11, 30),
      until: today(13, 0),
      title: 'Khối tập trung: PROJ-144 Thiết kế màn hình kết quả',
      meta: 'Sub-task của PROJ-146 · Trợ lý AI đề xuất · PROJ-148 · Design chạy song song',
      kind: 'focus',
      action: null,
    },
  ],
  deadlines: () => [
    {
      at: today(15, 0),
      until: null,
      title: 'Hạn chót: PROJ-145 Review PR thông báo',
      meta: 'PR #218 · CI pass · chờ bạn review',
      kind: 'deadline',
      action: null,
    },
  ],
  agentAttention: () => [
    {
      id: 'approve:demo-proj-147:0',
      kind: 'approve',
      when: '3 phút trước',
      title: 'PROJ-147 · Design xong, chờ bạn xác nhận bàn giao → Develop',
      action: { label: 'Mở session', link: '/agents' },
    },
    {
      id: 'approve:demo-proj-151:0',
      kind: 'approve',
      when: '39 phút trước',
      title: 'PROJ-151 · Claude Code xong, chờ bạn duyệt kết quả',
      action: { label: 'Xem kết quả', link: '/agents' },
    },
    {
      id: 'error:demo-proj-149:0',
      kind: 'error',
      when: '12 phút trước',
      title: 'PROJ-149 · QA: 3/24 test E2E fail (timeout socket)',
      action: { label: 'Xem session', link: '/agents' },
    },
  ],
  doneByAgentToday: () => 3,
  meetingsToday: () => [
    {
      id: 'standup',
      title: 'Daily standup',
      start: today(9, 0),
      end: today(9, 15),
      people: 7,
      joinUrl: null,
    },
    {
      id: 'sprint-review',
      title: 'Sprint Review',
      start: today(10, 30),
      end: today(11, 30),
      people: 8,
      joinUrl: 'https://teams.microsoft.com/l/meetup-join/demo',
    },
    {
      id: 'one-on-one',
      title: '1:1 với Team Lead',
      start: today(14, 0),
      end: today(14, 30),
      people: 2,
      joinUrl: null,
      note: 'trợ lý đã chuẩn bị 3 điểm cần nói',
      action: { label: 'Xem ghi chú', show: ONE_ON_ONE_NOTES },
    },
    {
      id: 'tech-sync',
      title: 'Tech sync · Kiến trúc thông báo',
      start: today(16, 0),
      end: today(17, 0),
      people: 6,
      joinUrl: null,
      note: 'có tài liệu RFC đính kèm',
    },
  ],
  todos: () => [
    {
      text: 'Gửi báo cáo tuần cho trưởng phòng',
      tag: 'Hạn 21/11 · Phòng Kỹ thuật · việc đơn',
      done: false,
      hot: true,
    },
    {
      text: 'Học system design 30 phút: Sharding',
      tag: 'Hằng ngày · Phát triển bản thân · PDCA Do',
      done: false,
      hot: false,
    },
    {
      text: 'Lazy-load lịch sử ván',
      tag: 'Giảm thời gian vào lobby dưới 1 giây · PDCA Do',
      done: false,
      hot: false,
    },
    {
      text: 'Liệt kê màn hình cần QA',
      tag: 'Chuẩn bị kế hoạch release v2 · checklist 1/3',
      done: false,
      hot: false,
    },
    {
      text: 'Ý tưởng: cache leaderboard bằng Redis',
      tag: 'Ghi chú nhanh · lưu vào logs/inbox/',
      done: false,
      hot: false,
    },
    {
      text: 'Chốt ngày freeze code với PM',
      tag: 'Chuẩn bị kế hoạch release v2 · đã xong',
      done: true,
      hot: false,
    },
  ],
  taskCounts: () => ({ open: 7, groups: 3, nearestDue: '1 việc hạn 21/11', doneToday: 4 }),
  addTask: null,
};

/** The exchange shown in the assistant panel of the design, and canned answers for demo mode. */
export function seedDemoAssistant(assistant: AssistantService, llm: DemoLlmClient): void {
  assistant.say('user', 'Giao PROJ-150 cho một agent mới, chạy sau Sprint Review.');
  assistant.say('assistant', '', {
    ticket: 'PROJ-150',
    repo: 'gameboard-api',
    branch: 'feature/PROJ-150-rate-limit',
    startAt: '11:30',
    note: 'sau Sprint Review',
    steps: [
      'Thêm middleware rate limit cho /auth/login',
      'Viết test cho giới hạn 5 lần/phút',
      'Mở PR và gắn link vào ticket',
    ],
    state: 'proposed',
  });
  llm.register('assistant.chat', () => ({
    output: {
      reply: 'Đây là dữ liệu mẫu của design: ở chế độ demo, trợ lý không gọi Claude.',
      dispatch: null,
    },
    costUsd: 0.02,
    tokens: 22_000,
    durationMs: 60_000,
    contextPercent: 4,
  }));
}

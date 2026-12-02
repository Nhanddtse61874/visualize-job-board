import type {
  GroupKind,
  Pdca,
  PdcaItem,
  PdcaPhase,
  PlanFields,
  PlanTemplate,
  TaskCheck,
  TaskStatus,
} from '@dev-cockpit/shared';
import type { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { PROPOSE_TASK, demoPlannerAnswer } from './planner.js';
import type { TasksPlanStore } from './tasks-plan.store.js';

/** The sample data of design/prototype/Tasks.dc.html (its constructor state), in the same order. */

let itemCount = 0;
const it = (text: string, st: TaskStatus): PdcaItem => ({ id: `i${++itemCount}`, text, st, isNew: false });
/** An item with a fixed id, so the ids of the other items stay as the design numbers them. */
const xt = (id: string, text: string, st: TaskStatus): PdcaItem => ({ id, text, st, isNew: false });
/** Local time in November 2026, as an ISO timestamp. */
const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString();

interface DemoPlan {
  template: PlanTemplate;
  cycle: number;
  phase: PdcaPhase;
  version: number;
  file: string;
  fields: PlanFields;
  pdca: Pdca;
  /** Newest first, as on the screen. */
  logs: { date: string; text: string; by: string; changes: string[] }[];
  /** Newest first: version, time, who, label. */
  history: [number, string, string, string][];
}

interface DemoTask {
  id: string;
  title: string;
  due: string | null;
  st: TaskStatus;
  note?: string;
  checks?: TaskCheck[];
  /** Last change of a "việc đơn"; a task with a plan takes the time of its newest version. */
  updatedAt?: string;
  plan: DemoPlan | null;
}

interface DemoGroup {
  id: string;
  name: string;
  kind: GroupKind;
  color: string;
  tasks: DemoTask[];
}

const APPROVED = 'Planner · bạn duyệt';
const APPROVED_LOG = 'PLANNER · BẠN ĐÃ DUYỆT';
const YOU = 'Bạn';

function demoGroups(): DemoGroup[] {
  itemCount = 0;
  return [
    {
      id: 'g1',
      name: 'Phòng Kỹ thuật',
      kind: 'Department',
      color: '#7FB2FF',
      tasks: [
        {
          id: 't1',
          title: 'Chuẩn hóa quy trình code review',
          due: '2026-11-30',
          st: 'active',
          plan: {
            template: 'problem',
            cycle: 1,
            phase: 'C',
            version: 6,
            file: 'plan_code-review_20261119.md',
            fields: {
              problem: 'PR chờ review trung bình 2,5 ngày, nhiều PR phải sửa lại nhiều vòng.',
              current: 'Chờ review 2,5 ngày\n41% PR sửa từ 3 vòng trở lên',
              causes: [
                'Không có checklist review chung',
                'Người review không cố định',
                'PR quá lớn (trung bình 600 dòng)',
              ],
              target: 'Chờ review dưới 1 ngày, PR sửa từ 3 vòng dưới 15% trước 31/12',
            },
            pdca: {
              P: [
                it('Viết checklist review 10 mục', 'done'),
                it('Luân phiên người review theo tuần', 'done'),
                it('Giới hạn PR tối đa 400 dòng', 'done'),
                xt(
                  'x1',
                  'Thống nhất mẫu mô tả PR: mục tiêu, ảnh chụp màn hình, cách test và rủi ro khi release',
                  'done',
                ),
              ],
              D: [
                it('Áp dụng checklist cho team (11/11)', 'done'),
                it('Bật bot nhắc review sau 24h', 'done'),
                xt(
                  'x2',
                  'Tách PR thanh toán 1.200 dòng thành 4 PR nhỏ (model, API, màn hình, test) để thử giới hạn 400 dòng',
                  'done',
                ),
                xt(
                  'x3',
                  'Hướng dẫn 2 bạn mới tự review theo checklist trước khi gửi PR, kèm 3 PR mẫu làm tốt và chưa tốt',
                  'done',
                ),
              ],
              C: [
                it('Chờ review: 2,5 → 1,3 ngày', 'done'),
                it('PR sửa ≥ 3 vòng: 41% → 22%', 'active'),
                xt(
                  'x4',
                  'So sánh số bình luận trên mỗi PR trước và sau khi dùng checklist để biết checklist có giúp review nhanh hơn không',
                  'todo',
                ),
              ],
              A: [it('Đưa checklist vào template PR', 'todo')],
            },
            logs: [
              {
                date: '2026-11-19',
                text: 'Tổng hợp số liệu 2 tuần áp dụng checklist.\nChờ review còn 1,3 ngày, PR sửa từ 3 vòng còn 22%.',
                by: APPROVED_LOG,
                changes: ['+ Check: chờ review còn 1,3 ngày', '→ Chuyển pha sang Check'],
              },
            ],
            history: [
              [6, at(19, 17, 40), APPROVED, 'Áp dụng 2 thay đổi từ nhật ký 19/11'],
              [5, at(15, 10, 2), YOU, 'Thêm mục Do: Bật bot nhắc review sau 24h'],
            ],
          },
        },
        {
          id: 't2',
          title: 'Onboarding 2 bạn mới tháng 12',
          due: '2026-12-05',
          st: 'active',
          plan: {
            template: 'purpose',
            cycle: 1,
            phase: 'P',
            version: 2,
            file: 'plan_onboarding_20261118.md',
            fields: {
              purpose: 'Giúp 2 bạn mới tự tin nhận task thật sau 2 tuần.',
              beneficiary: 'Thành viên mới và team lead',
              outcome: 'Mỗi bạn có 1 PR nhỏ được merge trong tuần thứ 2',
              criteria: 'Khảo sát cuối tuần 2 đạt từ 4/5\nSetup môi trường không quá 1 ngày',
            },
            pdca: {
              P: [
                it('Soạn tài liệu setup môi trường', 'active'),
                it('Chọn 4 task “good first issue”', 'todo'),
                it('Phân công buddy', 'todo'),
              ],
              D: [],
              C: [],
              A: [],
            },
            logs: [],
            history: [
              [2, at(18, 14, 20), YOU, 'Sửa mục Plan: Phân công buddy'],
              [1, at(18, 14, 5), APPROVED, 'Khởi tạo plan Purpose-driven'],
            ],
          },
        },
        {
          id: 't7',
          title: 'Gửi báo cáo tuần cho trưởng phòng',
          due: '2026-11-21',
          st: 'todo',
          note: 'Tóm tắt tiến độ 3 task chính và rủi ro.',
          updatedAt: at(16, 9, 0),
          plan: null,
        },
      ],
    },
    {
      id: 'g2',
      name: 'Mission: Ra mắt v2 trước Tết',
      kind: 'Mission',
      color: '#B3A6FF',
      tasks: [
        {
          id: 't3',
          title: 'Giảm thời gian vào lobby dưới 1 giây',
          due: '2026-12-15',
          st: 'active',
          plan: {
            template: 'problem',
            cycle: 2,
            phase: 'D',
            version: 14,
            file: 'plan_lobby-load_20261119.md',
            fields: {
              problem: 'Thời gian vào lobby trung bình 2,8s; 18% người chơi thoát trước khi vào ván.',
              current: 'p50 2,8s · p95 5,1s · tỉ lệ thoát 18%',
              causes: [
                'Tải toàn bộ lịch sử ván khi vào phòng',
                '6 request gọi tuần tự',
                'Chưa cache danh sách vai trò',
              ],
              target: 'p50 dưới 1s và tỉ lệ thoát dưới 8% trước 15/12',
            },
            pdca: {
              P: [
                it('Gộp 6 request thành 1 endpoint bootstrap', 'done'),
                it('Cache danh sách vai trò bằng Redis', 'done'),
                it('Lazy-load lịch sử ván', 'active'),
                it('Đo p50/p95 sau mỗi thay đổi', 'active'),
              ],
              D: [
                it('Viết endpoint /lobby/bootstrap (18/11)', 'done'),
                it('Thêm cache vai trò, TTL 1h (19/11)', 'done'),
                it('Lazy-load lịch sử ván', 'active'),
              ],
              C: [
                it('p50: 2,8s → 1,4s', 'done'),
                it('p95: 5,1s → 2,6s', 'done'),
                it('Tỉ lệ thoát: 18% → 11%', 'active'),
              ],
              A: [
                it('Dùng endpoint bootstrap làm chuẩn cho các màn khác', 'todo'),
                it('Chu kỳ 3: thử prefetch khi hover nút “Vào phòng”', 'todo'),
              ],
            },
            logs: [
              {
                date: '2026-11-19',
                text: 'Đã thêm cache danh sách vai trò bằng Redis, TTL 1 giờ. p50 còn 1,4s.',
                by: APPROVED_LOG,
                changes: [
                  '+ Do: thêm cache vai trò (Redis)',
                  '+ Check: p50 2,8s → 1,4s',
                  '+ Act: đề xuất lazy-load lịch sử ván',
                ],
              },
              {
                date: '2026-11-18',
                text: 'Viết xong endpoint /lobby/bootstrap gộp 6 request.',
                by: APPROVED_LOG,
                changes: ['+ Do: endpoint bootstrap', '~ Plan: đánh dấu xong mục gộp request'],
              },
            ],
            history: [
              [14, at(19, 21, 5), APPROVED, 'Áp dụng 3 thay đổi từ nhật ký 19/11'],
              [13, at(19, 9, 12), YOU, 'Sửa mục Act: Chu kỳ 3: thử prefetch khi hover nút “Vào phòng”'],
              [12, at(18, 22, 30), YOU, 'Thêm mục Plan: Đo p50/p95 sau mỗi thay đổi'],
              [11, at(18, 18, 44), APPROVED, 'Áp dụng 2 thay đổi từ nhật ký 18/11'],
            ],
          },
        },
        {
          id: 't4',
          title: 'Chuẩn bị kế hoạch release v2',
          due: '2026-12-20',
          st: 'active',
          note: 'Chốt ngày freeze code, checklist QA và kế hoạch rollback.',
          checks: [
            { id: 'k1', text: 'Chốt ngày freeze code với PM', done: true },
            { id: 'k2', text: 'Liệt kê màn hình cần QA', done: false },
            { id: 'k3', text: 'Viết kế hoạch rollback', done: false },
          ],
          updatedAt: at(17, 16, 30),
          plan: null,
        },
      ],
    },
    {
      id: 'g3',
      name: 'Phát triển bản thân',
      kind: 'Cá nhân',
      color: '#5FD49C',
      tasks: [
        {
          id: 't5',
          title: 'Học system design 30 phút mỗi ngày',
          due: null,
          st: 'active',
          plan: {
            template: 'purpose',
            cycle: 3,
            phase: 'D',
            version: 9,
            file: 'plan_hoc-system-design_20261117.md',
            fields: {
              purpose: 'Đủ tự tin dẫn dắt thảo luận kiến trúc trong team.',
              beneficiary: 'Bản thân và team khi thiết kế tính năng mới',
              outcome: 'Hoàn thành 12 chủ đề, mỗi chủ đề có 1 bản tóm tắt',
              criteria: 'Tự trình bày 1 thiết kế trong Tech sync tháng 1',
            },
            pdca: {
              P: [it('12 chủ đề, mỗi tuần 1 chủ đề', 'done')],
              D: [it('Caching, Queue, Rate limit', 'done'), it('Sharding (đang học)', 'active')],
              C: [it('Đúng tiến độ 7/8 tuần', 'done')],
              A: [it('Chuyển giờ học sang buổi sáng', 'done')],
            },
            logs: [],
            history: [[9, at(17, 7, 30), YOU, 'Đổi trạng thái: Sharding → đang làm']],
          },
        },
        {
          id: 't6',
          title: 'Viết blog kỹ thuật mỗi tháng',
          due: null,
          st: 'todo',
          updatedAt: at(15, 20, 0),
          plan: null,
        },
      ],
    },
  ];
}

/** `plan_lobby-load_20261119.md` → `lobby-load` */
const stemOf = (file: string): string => file.replace(/^plan_/, '').replace(/_\d{8}\.md$/, '');

/** Fills the (in-memory) database with the design's groups, tasks, plans, logs and history. */
export function seedDemoTasksPlan(store: TasksPlanStore, llm: DemoLlmClient): void {
  for (const group of demoGroups()) {
    store.insertGroup({ id: group.id, name: group.name, kind: group.kind, color: group.color });
    for (const task of group.tasks) {
      store.insertTask({
        id: task.id,
        groupId: group.id,
        title: task.title,
        due: task.due,
        status: task.st,
        note: task.note ?? '',
        checks: task.checks ?? [],
        updatedAt: task.plan?.history[0]?.[1] ?? task.updatedAt ?? at(15, 9, 0),
      });
      const plan = task.plan;
      if (!plan) continue;
      store.insertPlan({
        taskId: task.id,
        template: plan.template,
        cycle: plan.cycle,
        phase: plan.phase,
        version: plan.version,
        stem: stemOf(plan.file),
        file: plan.file,
        fields: plan.fields,
        pdca: plan.pdca,
      });
      // Stored oldest first so the newest entry is the last one inserted. None can be undone, as in the design.
      for (const [version, time, who, label] of [...plan.history].reverse()) {
        store.insertVersion({ taskId: task.id, version, at: time, who, label, snapshot: null });
      }
      [...plan.logs].reverse().forEach((log, index) => {
        store.insertLog({ id: `${task.id}-log${index + 1}`, taskId: task.id, ...log });
      });
    }
  }
  // "Gửi cho session" answers with the proposal the prototype generates.
  llm.register(PROPOSE_TASK, demoPlannerAnswer);
}

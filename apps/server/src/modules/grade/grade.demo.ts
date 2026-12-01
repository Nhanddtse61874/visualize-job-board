import {
  GRADE_TAB_IDS,
  gradeReqKey,
  type GradeEvidence,
  type GradePhase,
  type GradeReqResult,
  type GradeReqStatus,
  type GradeReviewState,
  type GradeSourceType,
  type LogCategoryId,
} from '@dev-cockpit/shared';
import type { DemoLlmClient } from '../../llm/demo-llm.client.js';
import type { LogsService } from '../logs/logs.service.js';
import { SAMPLE_CRITERIA, isGenericRequirement } from './grade.criteria.js';
import { fileNamesIn, readTag, type ClassifyInboxOutput, type EvaluateOutput } from './grade.jobs.js';
import type { GradeRepo, StepInput } from './grade.repo.js';
import { ME_ID, type DemoSource, type GradeService } from './grade.service.js';

/** The sample state of design/prototype/Grade.dc.html, and the canned agent answers of demo mode. */

function hs(text: string): number {
  let x = 7;
  for (let i = 0; i < text.length; i++) x = (x * 31 + text.charCodeAt(i)) % 1000003;
  return x;
}

const ev = (file: string, date: string, quote: string): GradeEvidence => ({ file, date, quote });

const BASE: Record<string, [GradeReqStatus, GradeEvidence[]]> = {
  'o1|PE2|0': [
    'met',
    [
      ev(
        'meeting_sprint-review-22_20261113.md',
        '13/11',
        'Điều phối 3 team thống nhất API lobby trước buổi demo.',
      ),
    ],
  ],
  'o1|PE2|1': [
    'met',
    [ev('plan_lobby-load_20261119.md', '19/11', 'Cập nhật tiến độ và số liệu p50 cho QA và PM mỗi ngày.')],
  ],
  'o2|PE2|0': [
    'met',
    [ev('1on1_minh-anh_20261105.md', '05/11', 'Hỗ trợ Minh Anh setup môi trường và review PR đầu tiên.')],
  ],
  'o3|PE2|0': [
    'met',
    [
      ev(
        'plan_code-review_20261119.md',
        '19/11',
        'Đề xuất checklist review 10 mục, chờ review giảm 2,5 → 1,3 ngày.',
      ),
    ],
  ],
  'p1|PE1+|0': ['met', [ev('tool_jira-activity_20261120.md', '20/11', 'Mọi PR trong kỳ đều kèm test.')]],
  'p1|PE2+|0': [
    'met',
    [ev('tool_jira-activity_20261120.md', '20/11', 'Viết 18 test cho reconnect, 0 lỗi sau release.')],
  ],
  'p1|PE2+|1': ['unmet', []],
  'p2|PE2+|0': [
    'met',
    [
      ev(
        'meeting_design-review-endpoint-bootstrap_20261110.md',
        '10/11',
        'Thiết kế endpoint bootstrap được review chấp thuận.',
      ),
    ],
  ],
  'p2|PE2+|1': [
    'weak',
    [
      ev(
        'plan_lobby-load_20261119.md',
        '19/11',
        'Có ghi chú thiết kế trong plan, chưa có tài liệu chính thức.',
      ),
    ],
  ],
  'p3|PE1+|0': [
    'met',
    [ev('meeting_lookback-sprint-22_20261106.md', '06/11', 'Ghi nhận 3 vấn đề của sprint 22.')],
  ],
  'p3|PE2+|0': [
    'met',
    [ev('plan_lobby-load_20261119.md', '19/11', 'Tìm 3 nguyên nhân gốc, p50 giảm 2,8s → 1,4s.')],
  ],
  'p3|PE2+|1': [
    'weak',
    [ev('meeting_lookback-sprint-22_20261106.md', '06/11', 'Có danh sách 5 action, mới xong 2.')],
  ],
  'p4|PE1+|0': [
    'met',
    [ev('plan_hoc-system-design_20261117.md', '17/11', 'Học caching, queue, rate limit theo kế hoạch.')],
  ],
  'p4|PE2+|0': [
    'met',
    [
      ev(
        'plan_hoc-system-design_20261117.md',
        '17/11',
        'Đề xuất giải pháp rate limit (token bucket) cho PROJ-150 trong buổi security review.',
      ),
    ],
  ],
  'p4|PE2+|1': [
    'weak',
    [
      ev(
        'plan_hoc-system-design_20261117.md',
        '17/11',
        'Đã rủ team học chung mỗi thứ 6, mới diễn ra 1 buổi.',
      ),
    ],
  ],
};

const SUMMARY: Record<string, string[]> = {
  'o1|PE2|0': [
    'Đã điều phối team backend, mobile và QA thống nhất API lobby trước Sprint Review',
    'Đã chốt lịch demo chung cho 3 team và theo dõi đến khi demo xong',
  ],
  'o1|PE2|1': [
    'Đã cập nhật tiến độ và số liệu p50 hằng ngày cho QA và PM',
    'Đã báo sớm rủi ro chậm tiến độ PROJ-142 cho PM',
  ],
  'o2|PE2|0': [
    'Đã hỗ trợ Minh Anh setup môi trường ngay ngày đầu',
    'Đã review PR đầu tiên và hướng dẫn quy trình review',
  ],
  'o3|PE2|0': [
    'Đã đề xuất checklist review 10 mục và được team áp dụng',
    'Đã đo lại kết quả: thời gian chờ review giảm từ 2,5 xuống 1,3 ngày',
  ],
  'p1|PE1+|0': ['Đã viết test kèm theo cho mọi PR trong kỳ'],
  'p1|PE2+|0': ['Đã thiết kế 18 test cho luồng reconnect', 'Đã release mà không phát sinh lỗi nào sau đó'],
  'p2|PE2+|0': [
    'Đã thiết kế endpoint /lobby/bootstrap gộp 6 request thành 1',
    'Đã trình bày trong buổi design review và được chấp thuận',
  ],
  'p2|PE2+|1': ['Đã ghi chú quyết định thiết kế trong plan (chưa thành tài liệu chính thức)'],
  'p3|PE1+|0': ['Đã ghi nhận 3 vấn đề của mình trong lookback sprint 22'],
  'p3|PE2+|0': ['Đã tìm ra 3 nguyên nhân gốc làm chậm lobby', 'Đã giảm p50 từ 2,8s xuống 1,4s'],
  'p3|PE2+|1': ['Đã lập danh sách 5 action sau lookback, hoàn thành 2'],
  'p4|PE1+|0': ['Đã học caching, queue, rate limit theo kế hoạch'],
  'p4|PE2+|0': [
    'Đã lập kế hoạch học system design 12 chủ đề',
    'Đã áp dụng kiến thức rate limit vào PROJ-150',
  ],
  'p4|PE2+|1': ['Đã rủ team học chung mỗi thứ 6, mới diễn ra 1 buổi'],
};

const EVF = [
  'meeting_sprint-review-22_20261113.md',
  'plan_lobby-load_20261119.md',
  'sharing_aidd_20261112.md',
  'tool_jira-activity_20261120.md',
  'meeting_tech-sync-kien-truc-realtime_20261106.md',
  'plan_code-review_20261119.md',
];

/** What the Supervisor proposes after "Chạy đánh giá" in the design. */
const AGENT: Record<string, { score: number; confidence: number; reason: string }> = {
  o1: {
    score: 4,
    confidence: 72,
    reason:
      'Đạt đủ 2 yêu cầu PE2. Buổi AIDD, việc rủ team học chung và note của bạn cho thấy đã kết nối nhiều team, vượt mức level hiện tại.',
  },
  o4: {
    score: 3,
    confidence: 61,
    reason: 'Topic này chỉ có yêu cầu từ PE3. Buổi AIDD là evidence tốt cho chia sẻ tri thức liên team.',
  },
  p2: {
    score: 4,
    confidence: 58,
    reason: 'Thiết kế endpoint bootstrap được chấp thuận. Phần tài liệu hóa quyết định thiết kế còn thiếu.',
  },
};

/** Status of one requirement as the design draws it. */
function sampleResult(key: string, explicit: boolean): GradeReqResult {
  const base = BASE[key];
  if (base) return { status: base[0], evidence: base[1], summary: SUMMARY[key] ?? [] };
  if (explicit) return { status: 'unmet', evidence: [], summary: [] };
  const h = hs(key) % 10;
  const f1 = EVF[h % EVF.length] ?? '';
  const f2 = EVF[(h + 2) % EVF.length] ?? '';
  if (h < 6)
    return {
      status: 'met',
      evidence: [ev(f1, `${10 + h}/11`, 'Ý chính trích từ log (dữ liệu mẫu).')],
      summary: [`(Mẫu) Đã có hoạt động đáp ứng yêu cầu, ghi nhận trong ${f1}`],
    };
  if (h < 8)
    return {
      status: 'weak',
      evidence: [ev(f2, `${10 + h}/11`, 'Có liên quan nhưng chưa đủ rõ (dữ liệu mẫu).')],
      summary: [`(Mẫu) Đã có hoạt động liên quan trong ${f2}, nhưng chưa đủ để kết luận`],
    };
  return { status: 'unmet', evidence: [], summary: [] };
}

const FIXED_SCORES: Record<string, [number, number]> = {
  o1: [3, 4],
  o2: [3, 4],
  o3: [4, 4],
  o4: [2, 3],
  p1: [3, 4],
  p2: [3, 4],
  p3: [4, 4],
  p4: [3, 4],
};

const MEMBERS = [
  { id: ME_ID, name: 'Tôi', track: 'Dev', level: 'PE2', full: true, color: '#5B9BFF' },
  { id: 'm1', name: 'Minh Anh', track: 'Dev', level: 'PE2+', full: false, color: '#B3A6FF' },
  { id: 'm2', name: 'Quang Huy', track: 'BSE', level: 'PE1+', full: false, color: '#F2B33D' },
];

type Review = [string, GradeReviewState];
const ONE_ON_ONES: Record<
  string,
  { date: string; file: string; review: Review[]; next: string[]; notes: string[] }[]
> = {
  m1: [
    {
      date: '2026-11-19',
      file: '1on1_minh-anh_20261119.md',
      review: [
        ['Hoàn thành tài liệu API lobby', 'done'],
        ['Review chéo 2 PR mỗi tuần', 'active'],
      ],
      next: ['Dẫn buổi sharing về testing trong tháng 12', 'Làm reviewer chính cho module result'],
      notes: ['Muốn thử vai trò mentor', 'Đang hơi quá tải vì 2 dự án song song'],
    },
    {
      date: '2026-11-05',
      file: '1on1_minh-anh_20261105.md',
      review: [['Làm quen codebase lobby', 'done']],
      next: ['Hoàn thành tài liệu API lobby', 'Review chéo 2 PR mỗi tuần'],
      notes: ['Tiến bộ nhanh ở phần backend'],
    },
  ],
  m2: [
    {
      date: '2026-11-12',
      file: '1on1_quang-huy_20261112.md',
      review: [
        ['Tổng hợp yêu cầu khách hàng cho bản v2', 'done'],
        ['Dịch spec sang tiếng Nhật', 'active'],
      ],
      next: ['Chủ trì buổi Q&A với khách hàng tuần sau', 'Lập bảng theo dõi thay đổi yêu cầu'],
      notes: ['Giao tiếp với khách hàng tốt', 'Cần hỗ trợ thêm về kiến thức kỹ thuật'],
    },
  ],
};

type DemoStep = [id: string, phase: GradePhase, text: string, cite: string, topic: string | null];
interface DemoAction {
  id: string;
  name: string;
  srcType: GradeSourceType;
  src: string;
  steps: DemoStep[];
}

const LINKS: Record<string, DemoAction[]> = {
  FY2026_2nd: [
    {
      id: 'a5',
      name: 'Lookback sprint 22',
      srcType: 'log',
      src: 'meeting_lookback-sprint-22_20261106.md',
      steps: [
        [
          'a5s1',
          '•',
          'Dẫn buổi lookback sprint 22',
          'meeting_lookback-sprint-22_20261106.md › 00:00:20',
          'o6',
        ],
        [
          'a5s2',
          '•',
          'Tìm nguyên nhân: team thiếu kiến thức thiết kế hệ thống',
          'meeting_lookback-sprint-22_20261106.md › 00:18:45',
          'p3',
        ],
        [
          'a5s3',
          '•',
          'Action: lập kế hoạch học system design',
          'meeting_lookback-sprint-22_20261106_summary.md › Action › mục 1',
          'p4',
        ],
      ],
    },
    {
      id: 'a3',
      name: 'Học system design 30 phút mỗi ngày',
      srcType: 'plan',
      src: 'plan_hoc-system-design_20261117.md',
      steps: [
        [
          'a3s1',
          'P',
          'Lập lộ trình 12 chủ đề, mỗi tuần 1 chủ đề',
          'plan_hoc-system-design_20261117.md › Plan › mục 1',
          'p4',
        ],
        [
          'a3s2',
          'D',
          'Rủ cả team học chung mỗi thứ 6',
          'plan_hoc-system-design_20261117.md › Do › mục 3',
          'o1',
        ],
        [
          'a3s3',
          'D',
          'Đăng tóm tắt mỗi chủ đề thành note cho team',
          'note_tom-tat-system-design_20261115.md › 15/11',
          'o4',
        ],
      ],
    },
    {
      id: 'a4',
      name: 'Buổi sharing AIDD',
      srcType: 'log',
      src: 'sharing_aidd_20261112.md',
      steps: [
        ['a4s1', '•', 'Trình bày AIDD cho khoảng 30 người', 'sharing_aidd_20261112.md › 00:02:10', 'o4'],
        [
          'a4s2',
          '•',
          'Hỏi đáp và chốt quy trình dùng chung với các phòng ban',
          'sharing_aidd_20261112.md › 00:41:05',
          'o11',
        ],
      ],
    },
    {
      id: 'a1',
      name: 'Giảm thời gian vào lobby dưới 1 giây',
      srcType: 'plan',
      src: 'plan_lobby-load_20261119.md',
      steps: [
        [
          'a1s1',
          'P',
          'Phân tích 3 nguyên nhân gốc làm chậm lobby',
          'plan_lobby-load_20261119.md › Problem › Nguyên nhân gốc',
          'p3',
        ],
        [
          'a1s2',
          'D',
          'Thiết kế endpoint /lobby/bootstrap gộp 6 request',
          'meeting_design-review-endpoint-bootstrap_20261110.md › 00:07:30',
          'p2',
        ],
        [
          'a1s3',
          'D',
          'Thêm cache danh sách vai trò bằng Redis',
          'plan_lobby-load_20261119.md › Do › mục 2',
          'p8',
        ],
        [
          'a1s4',
          'C',
          'Đo lại p50 2,8s → 1,4s, báo số liệu cho QA và PM hằng ngày',
          'plan_lobby-load_20261119.md › Check › mục 1',
          'o5',
        ],
        [
          'a1s5',
          'A',
          'Đề xuất dùng bootstrap làm chuẩn cho các màn khác',
          'plan_lobby-load_20261119.md › Act › mục 1',
          null,
        ],
      ],
    },
    {
      id: 'a2',
      name: 'Chuẩn hóa quy trình code review',
      srcType: 'plan',
      src: 'plan_code-review_20261119.md',
      steps: [
        ['a2s1', 'P', 'Viết checklist review 10 mục', 'plan_code-review_20261119.md › Plan › mục 1', 'p6'],
        [
          'a2s2',
          'D',
          'Áp dụng checklist cho cả team từ 11/11',
          'plan_code-review_20261119.md › Do › mục 1',
          'o3',
        ],
        [
          'a2s3',
          'C',
          'PR phải sửa từ 3 vòng giảm 41% → 22%',
          'plan_code-review_20261119.md › Check › mục 2',
          'p1',
        ],
        ['a2s4', 'A', 'Đưa checklist vào template PR', 'plan_code-review_20261119.md › Act › mục 1', null],
      ],
    },
    {
      id: 'a6',
      name: 'Onboarding 2 bạn mới tháng 12',
      srcType: 'plan',
      src: 'plan_onboarding_20261118.md',
      steps: [
        ['a6s1', 'P', 'Soạn tài liệu setup môi trường', 'plan_onboarding_20261118.md › Plan › mục 1', 'o7'],
        [
          'a6s2',
          'D',
          'Hỗ trợ Minh Anh review PR đầu tiên',
          '1on1_minh-anh_20261105.md › Review action',
          'o2',
        ],
      ],
    },
    {
      id: 'a7',
      name: 'Họp khách hàng: yêu cầu v2',
      srcType: 'note',
      src: 'meeting_hop-khach-hang-yeu-cau-v2_20261111.md',
      steps: [
        [
          'a7s1',
          '•',
          'Thống nhất ưu tiên màn hình kết quả với khách hàng',
          'meeting_hop-khach-hang-yeu-cau-v2_20261111.md › note',
          'p12',
        ],
        [
          'a7s2',
          '•',
          'Ước lượng lại phạm vi cho buổi demo 27/11',
          'meeting_hop-khach-hang-yeu-cau-v2_20261111.md › note',
          'p11',
        ],
      ],
    },
  ],
  FY2026_1st: [
    {
      id: 'b1',
      name: 'Viết test cho reconnect',
      srcType: 'plan',
      src: 'plan_reconnect_20260615.md',
      steps: [
        ['b1s1', 'P', 'Liệt kê 18 tình huống mất kết nối', 'plan_reconnect_20260615.md › Plan › mục 1', 'p3'],
        ['b1s2', 'D', 'Viết test tự động cho 18 tình huống', 'plan_reconnect_20260615.md › Do › mục 1', 'p7'],
        ['b1s3', 'C', '0 lỗi sau release', 'plan_reconnect_20260615.md › Check › mục 1', 'p1'],
      ],
    },
    {
      id: 'b2',
      name: 'Mentor intern hè',
      srcType: 'log',
      src: '1on1_intern_20260710.md',
      steps: [
        [
          'b2s1',
          '•',
          'Hướng dẫn intern hoàn thành 3 task nhỏ',
          '1on1_intern_20260710_summary.md › Review action',
          'o2',
        ],
        ['b2s2', '•', 'Viết tài liệu hướng dẫn cho intern', '1on1_intern_20260710.md › 00:12:30', 'o4'],
      ],
    },
  ],
};

type CatalogStep = [phase: GradePhase, text: string, cite: string];
const step = ([phase, text, cite]: CatalogStep): StepInput => ({ phase, text, cite });

/** The sources of "+ Thêm từ nguồn" in the design. The first two need no agent. */
const PARSED_SOURCES: { src: string; name: string; steps: CatalogStep[] }[] = [
  {
    src: 'agent_proj-149-e2e-test-lobby_20261120.md',
    name: 'Thêm test E2E cho lobby',
    steps: [
      ['P', 'Liệt kê 24 kịch bản E2E', 'agent_proj-149-e2e-test-lobby_20261120.md › Team Lead · tasks.md'],
      [
        'D',
        'Viết test Playwright cho lobby',
        'agent_proj-149-e2e-test-lobby_20261120.md › Develop · PR #219',
      ],
      [
        'C',
        '3/24 test fail do timeout socket',
        'agent_proj-149-e2e-test-lobby_20261120.md › QA · test-report.md',
      ],
    ],
  },
  {
    src: 'note_ke-hoach-release-v2_20261120.md',
    name: 'Chuẩn bị kế hoạch release v2',
    steps: [
      ['•', 'Chốt ngày freeze code với PM', 'note_ke-hoach-release-v2_20261120.md › Checklist › mục 1'],
      ['•', 'Viết kế hoạch rollback', 'note_ke-hoach-release-v2_20261120.md › Checklist › mục 3'],
    ],
  },
];

/** Sources whose steps the Assistant extracts; the canned answer is keyed by file name. */
const EXTRACTED_SOURCES: {
  type: GradeSourceType;
  src: string;
  name: string;
  steps: { text: string; where: string; fromSummary: boolean }[];
}[] = [
  {
    type: 'log',
    src: 'meeting_incident-mat-ket-noi-lobby_20261103.md',
    name: 'Xử lý sự cố mất kết nối',
    steps: [
      { text: 'Phát hiện cảnh báo và khoanh vùng sự cố', where: '00:01:10', fromSummary: false },
      { text: 'Khôi phục dịch vụ trong 40 phút', where: '00:38:40', fromSummary: false },
      { text: 'Viết báo cáo sau sự cố', where: 'Action', fromSummary: true },
    ],
  },
  {
    type: 'log',
    src: 'meeting_security-review-api-dang-nhap_20261117.md',
    name: 'Rà soát bảo mật API đăng nhập',
    steps: [
      { text: 'Phát hiện thiếu rate limit ở /auth/login', where: '00:09:15', fromSummary: false },
      { text: 'Tạo ticket PROJ-150 và theo dõi', where: 'Action', fromSummary: true },
    ],
  },
  {
    type: 'note',
    src: 'note_rui-ro-release_20261119.md',
    name: 'Ghi chú rủi ro release v2',
    steps: [
      { text: 'Liệt kê 4 rủi ro chính của release', where: 'mục 1', fromSummary: false },
      { text: 'Đề xuất phương án rollback', where: 'mục 2', fromSummary: false },
    ],
  },
];

const DEMO_SOURCES: DemoSource[] = [
  ...PARSED_SOURCES.map((source): DemoSource => ({
    type: 'plan',
    src: source.src,
    name: source.name,
    steps: source.steps.length,
    parsed: source.steps.map(step),
  })),
  ...EXTRACTED_SOURCES.map((source): DemoSource => ({
    type: source.type,
    src: source.src,
    name: source.name,
    steps: source.steps.length,
  })),
];

/** Files the sample state refers to. They live in the in-memory logs folder of demo mode. */
const LOG_FILES: [LogCategoryId, string, string][] = [
  [
    'meeting',
    'meeting_sprint-review-22_20261113.md',
    '# Sprint Review 22\n\nĐiều phối 3 team thống nhất API lobby.\n',
  ],
  [
    'meeting',
    'meeting_design-review-endpoint-bootstrap_20261110.md',
    '# Design review · endpoint bootstrap\n\n00:07:30 Thiết kế endpoint /lobby/bootstrap gộp 6 request.\n',
  ],
  [
    'meeting',
    'meeting_lookback-sprint-22_20261106.md',
    '# Lookback sprint 22\n\n00:00:20 Dẫn buổi lookback.\n00:18:45 Nguyên nhân: thiếu kiến thức thiết kế hệ thống.\n',
  ],
  [
    'meeting',
    'meeting_lookback-sprint-22_20261106_summary.md',
    '# Lookback sprint 22 · tóm tắt\n\n## Action\n1. Lập kế hoạch học system design\n',
  ],
  [
    'meeting',
    'meeting_tech-sync-kien-truc-realtime_20261106.md',
    '# Tech sync · Kiến trúc realtime\n\nThống nhất hướng kiến trúc realtime.\n',
  ],
  [
    'meeting',
    'meeting_incident-mat-ket-noi-lobby_20261103.md',
    '# Incident · mất kết nối lobby\n\n00:01:10 Phát hiện cảnh báo.\n00:38:40 Khôi phục dịch vụ.\n',
  ],
  [
    'meeting',
    'meeting_incident-mat-ket-noi-lobby_20261103_summary.md',
    '# Incident · mất kết nối lobby · tóm tắt\n\n## Action\n1. Viết báo cáo sau sự cố\n',
  ],
  [
    'meeting',
    'meeting_security-review-api-dang-nhap_20261117.md',
    '# Security review · API đăng nhập\n\n00:09:15 Thiếu rate limit ở /auth/login.\n',
  ],
  [
    'meeting',
    'meeting_security-review-api-dang-nhap_20261117_summary.md',
    '# Security review · API đăng nhập · tóm tắt\n\n## Action\n1. Tạo ticket PROJ-150 và theo dõi\n',
  ],
  ['sharing', 'sharing_aidd_20261112.md', '# Sharing AIDD\n\n00:02:10 Trình bày AIDD cho khoảng 30 người.\n'],
  ['oneonone', '1on1_minh-anh_20261105.md', '# 1on1 · Minh Anh · 05/11\n\nLàm quen codebase lobby.\n'],
  ['oneonone', '1on1_minh-anh_20261119.md', '# 1on1 · Minh Anh · 19/11\n\nHoàn thành tài liệu API lobby.\n'],
  ['oneonone', '1on1_minh-anh_20261120.md', '# 1on1 · Minh Anh · 20/11\n\nChuẩn bị review giữa kỳ.\n'],
  ['oneonone', '1on1_quang-huy_20261112.md', '# 1on1 · Quang Huy · 12/11\n\nTổng hợp yêu cầu khách hàng.\n'],
  ['oneonone', '1on1_quang-huy_20261120.md', '# 1on1 · Quang Huy · 20/11\n\nChuẩn bị review giữa kỳ.\n'],
  [
    'plan',
    'plan_lobby-load_20261119.md',
    '# Giảm thời gian vào lobby dưới 1 giây\n\n### Do (Thực hiện)\n- [x] Viết endpoint /lobby/bootstrap\n- [x] Thêm cache danh sách vai trò bằng Redis\n',
  ],
  [
    'plan',
    'plan_code-review_20261119.md',
    '# Chuẩn hóa quy trình code review\n\n### Plan (Lập kế hoạch)\n- [x] Viết checklist review 10 mục\n',
  ],
  [
    'plan',
    'plan_hoc-system-design_20261117.md',
    '# Học system design 30 phút mỗi ngày\n\n### Plan (Lập kế hoạch)\n- [x] Lập lộ trình 12 chủ đề\n',
  ],
  [
    'plan',
    'plan_onboarding_20261118.md',
    '# Onboarding 2 bạn mới tháng 12\n\n### Plan (Lập kế hoạch)\n- [ ] Soạn tài liệu setup môi trường\n',
  ],
  [
    'note',
    'note_rui-ro-release_20261119.md',
    '# Rủi ro release v2\n\n1. Liệt kê 4 rủi ro chính\n2. Phương án rollback\n',
  ],
  [
    'note',
    'note_ke-hoach-release-v2_20261120.md',
    '# Chuẩn bị kế hoạch release v2\n\n## Checklist\n1. Chốt ngày freeze code với PM\n2. Liệt kê màn hình cần QA\n3. Viết kế hoạch rollback\n',
  ],
  [
    'agent',
    'agent_proj-149-e2e-test-lobby_20261120.md',
    '# PROJ-149 · E2E test lobby\n\nQA: 3/24 test fail.\n',
  ],
  ['tool', 'tool_jira-activity_20261120.md', '# Jira activity\n\nMọi PR trong kỳ đều kèm test.\n'],
  ['grade', 'grade_eval_FY2026_2nd_toi_20261118.md', '# Đánh giá grade roles FY2026_2nd · lần #3\n'],
];

/** Adds the sample files to the logs folder while keeping the folder counts of the design. */
function seedLogFiles(logs: LogsService): void {
  for (const [category, name, content] of LOG_FILES) {
    const stem = name.replace(/^[^_]+_/, '').replace(/_\d{8}(_summary)?\.md$/, '');
    const date = name.match(/_(\d{4})(\d{2})(\d{2})(?:_summary)?\.md$/);
    if (!date) continue;
    const iso = `${date[1]}-${date[2]}-${date[3]}`;
    if (name.endsWith('_summary.md')) continue;
    const summary = LOG_FILES.find(([, other]) => other === name.replace(/\.md$/, '_summary.md'))?.[2];
    logs.write({ category, stem, date: iso, content, summary });
  }
  logs.rebaseDemo();
}

/** What the Supervisor mapped from the note of topic o1 into its first requirement, as the design shows. */
const MAPPED_NOTE_KEY = 'o1|PE2|0';
const MAPPED_NOTE = 'Tháng 11 đã kết nối team mobile và backend để thống nhất API lobby trước Sprint Review';

function seedState(repo: GradeRepo): void {
  const topicIds = GRADE_TAB_IDS.flatMap((tab) => SAMPLE_CRITERIA.tabs[tab].topics.map((topic) => topic.id));
  for (const member of MEMBERS) {
    repo.insertMember(member);
    for (const id of topicIds) {
      const cur = 2 + (hs(member.id + id) % 3);
      const fixed = member.id === ME_ID ? FIXED_SCORES[id] : undefined;
      repo.setScore(
        member.id,
        id,
        fixed
          ? { cur: fixed[0], target: fixed[1] }
          : { cur, target: Math.min(5, cur + (hs(id + member.id) % 2)) },
      );
    }
  }
  repo.setNote(
    ME_ID,
    'o1',
    'Tháng 11 đã kết nối team mobile và backend để thống nhất API lobby trước Sprint Review.',
  );

  repo.setReqNote(ME_ID, MAPPED_NOTE_KEY, MAPPED_NOTE, 'agent', '2026-11-18T14:30:00.000Z');

  repo.insertRun({
    id: 'demo-run-3',
    memberId: ME_ID,
    period: 'FY2026_2nd',
    number: 3,
    status: 'done',
    startedAt: new Date(2026, 10, 18, 21, 10).toISOString(),
    finishedAt: new Date(2026, 10, 18, 21, 30).toISOString(),
    file: 'grade_eval_FY2026_2nd_toi_20261118.md',
  });
  for (const tab of GRADE_TAB_IDS) {
    for (const topic of SAMPLE_CRITERIA.tabs[tab].topics) {
      for (const [level, texts] of Object.entries(topic.req)) {
        const explicit = !isGenericRequirement(level, texts);
        texts.forEach((_, index) => {
          const key = gradeReqKey(topic.id, level, index);
          repo.setResult(ME_ID, 'FY2026_2nd', key, sampleResult(key, explicit));
        });
      }
    }
  }

  for (const [memberId, entries] of Object.entries(ONE_ON_ONES)) {
    entries.forEach((entry, index) =>
      repo.insertOneOnOne(
        memberId,
        {
          id: `${memberId}-oo${index}`,
          date: entry.date,
          file: entry.file,
          review: entry.review.map(([text, state]) => ({ text, state })),
          next: entry.next,
          notes: entry.notes,
        },
        `${entry.date}T12:00:00.000Z`,
      ),
    );
  }

  for (const [period, actions] of Object.entries(LINKS)) {
    for (const action of actions) {
      repo.insertAction({
        id: action.id,
        period,
        name: action.name,
        srcType: action.srcType,
        src: action.src,
        extracting: false,
      });
      repo.setSteps(
        action.id,
        null,
        action.steps.map(([, phase, text, cite, topic]) => ({ phase, text, cite, topic })),
        1,
      );
    }
  }
}

function registerAnswers(llm: DemoLlmClient): void {
  llm.register('supervisor.evaluate', () => {
    const topics: EvaluateOutput['topics'] = Object.entries(AGENT).map(([topicId, proposal]) => ({
      topicId,
      ...proposal,
      // The design keeps every requirement as it was; the requirements already met are confirmed.
      requirements: Object.entries(BASE)
        .filter(([key, [status]]) => key.startsWith(`${topicId}|`) && status === 'met')
        .map(([key, [status, evidence]]) => ({
          key,
          status,
          summary: SUMMARY[key] ?? [],
          evidence: evidence.map((item) => ({ file: item.file, quote: item.quote })),
          note: key === MAPPED_NOTE_KEY ? [MAPPED_NOTE] : [],
        })),
    }));
    return { output: { topics }, costUsd: 9.1, tokens: 860_000, durationMs: 18 * 60_000, contextPercent: 43 };
  });

  llm.register('supervisor.discuss', (request) => {
    const mapping = readTag(request.prompt, 'mode') === 'map';
    const file = readTag(request.prompt, 'evidence_file') ?? '';
    return {
      output: mapping
        ? {
            reply: `Đã map theo yêu cầu của bạn. Evidence lưu thành ${file}.`,
            map: { summary: [], evidence: [] },
          }
        : {
            reply:
              'Đã ghi nhận. Mình chưa map vào yêu cầu này. Khi bạn muốn, bấm “Yêu cầu agent map evidence này”.',
            map: null,
          },
      costUsd: 0.3,
      tokens: 40_000,
      durationMs: 60_000,
      contextPercent: 5,
    };
  });

  llm.register('assistant.extract-1on1', (request) => {
    const previous = JSON.parse(readTag(request.prompt, 'previous_next_actions') ?? '[]') as string[];
    return {
      output: {
        review: previous.map((text, index) => ({ text, state: index === 0 ? 'active' : 'done' })),
        next: ['Chuẩn bị nội dung cho buổi review giữa kỳ', 'Thử nhận 1 task thiết kế nhỏ'],
        notes: ['Cần thêm thời gian cho việc học trong tháng 12'],
      },
      costUsd: 0.02,
      tokens: 18_000,
      durationMs: 40_000,
      contextPercent: 3,
    };
  });

  llm.register('assistant.classify-inbox', (request) => {
    const today = request.prompt.match(/Hôm nay: (\d{4}-\d{2}-\d{2})/)?.[1] ?? '2026-11-20';
    const files: ClassifyInboxOutput['files'] = fileNamesIn(request.prompt, 'inbox_file').map((name) => {
      if (name === 'Ghi am hop 18-11.vtt')
        return { name, category: 'meeting', description: 'Ghi âm họp', date: '2026-11-18' };
      if (name === 'export_jira_nov.csv')
        return { name, category: 'tool', description: 'export jira nov', date: today };
      return { name, category: 'note', description: name.replace(/\.[^.]+$/, ''), date: today };
    });
    return { output: { files }, costUsd: 0.01, tokens: 9_000, durationMs: 20_000, contextPercent: 2 };
  });

  llm.register('assistant.extract-steps', (request) => {
    const file = fileNamesIn(request.prompt, 'log_file')[0];
    const source = EXTRACTED_SOURCES.find((candidate) => candidate.src === file);
    return {
      output: source
        ? { name: source.name, steps: source.steps }
        : {
            name: 'Dữ liệu mẫu',
            steps: [{ text: 'Bước mẫu của design', where: 'mục 1', fromSummary: false }],
          },
      costUsd: 0.02,
      tokens: 16_000,
      durationMs: 30_000,
      contextPercent: 3,
    };
  });
}

export function seedDemoGrade(
  grade: GradeService,
  repo: GradeRepo,
  logs: LogsService,
  llm: DemoLlmClient,
): void {
  seedLogFiles(logs);
  seedState(repo);
  grade.useDemoSources(DEMO_SOURCES);
  registerAnswers(llm);
}

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gradeCriteriaSchema, type GradeCriteria, type GradeTopic } from '@dev-cockpit/shared';

export const CRITERIA_FILE_NAME = 'grade-criteria.json';

const LEVELS = ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'];
const SCOPE: Record<string, string> = {
  'PE1+': 'Làm tốt phần việc được giao liên quan tới',
  PE2: 'Chủ động trong phạm vi công việc của mình về',
  'PE2+': 'Tạo ảnh hưởng tích cực tới team về',
  PE3: 'Dẫn dắt team về',
  'PE3+': 'Tạo ảnh hưởng tới nhiều team về',
  PE4: 'Định hướng ở cấp phòng ban về',
};

/** A level without its own requirement gets the general one of that level, as in the design. */
function topic(
  id: string,
  name: string,
  desc: string,
  levels: string[],
  explicit: Record<string, string[]> = {},
): GradeTopic {
  const req: Record<string, string[]> = {};
  for (const level of levels) req[level] = explicit[level] ?? [`${SCOPE[level]} ${name.toLowerCase()}`];
  return { id, name, desc, req };
}

/** True for the general requirement text of a level (the sample statuses of the design depend on it). */
export function isGenericRequirement(level: string, texts: readonly string[]): boolean {
  const scope = SCOPE[level];
  return texts.length === 1 && scope !== undefined && texts[0]?.indexOf(scope) === 0;
}

const OL = ['PE2', 'PE3', 'PE4'];
const PL = ['PE1+', 'PE2+', 'PE3+'];

/** The criteria of design/prototype/Grade.dc.html ("nội dung tiêu chí đang là mẫu"). */
export const SAMPLE_CRITERIA: GradeCriteria = {
  levels: LEVELS,
  tracks: ['Dev', 'BSE'],
  tabs: {
    org: {
      name: 'Organization',
      levels: OL,
      principle:
        'Đánh giá mức độ ảnh hưởng tới tổ chức theo phạm vi (bản thân → team → nhiều team → phòng ban) và tính chủ động.\nMỗi topic có một điểm chung 1–5, xét theo yêu cầu của các level trong cửa sổ đánh giá.\nEvidence phải nằm trong kỳ và chỉ rõ nguồn (file log).',
      topics: [
        topic('o1', 'Gắn kết & phối hợp', 'Phối hợp với các bên và tạo sự gắn kết giữa mọi người.', OL, {
          PE2: [
            'Chủ động phối hợp với thành viên trong team để hoàn thành công việc chung',
            'Chia sẻ thông tin kịp thời cho các bên liên quan',
          ],
          PE3: ['Kết nối nhiều team để cùng giải quyết vấn đề chung'],
        }),
        topic('o2', 'Phát triển người khác', 'Hỗ trợ, mentor và giúp thành viên khác trưởng thành.', OL, {
          PE2: ['Hỗ trợ thành viên mới khi được yêu cầu'],
          PE3: ['Mentor ít nhất 1 thành viên và có kết quả rõ ràng'],
        }),
        topic('o3', 'Cải tiến quy trình', 'Phát hiện và cải tiến cách làm việc, có số liệu chứng minh.', OL, {
          PE2: ['Đề xuất cải tiến trong phạm vi công việc của mình'],
        }),
        topic('o4', 'Chia sẻ tri thức', 'Ghi lại và lan tỏa kiến thức trong tổ chức.', ['PE3', 'PE4'], {
          PE3: ['Chia sẻ tri thức cho nhiều team qua sharing hoặc tài liệu chung'],
        }),
        topic('o5', 'Giao tiếp & báo cáo', 'Truyền đạt rõ ràng, báo cáo đúng lúc cho các bên.', OL),
        topic('o6', 'Dẫn dắt cuộc họp', 'Chuẩn bị, điều phối và chốt kết luận cuộc họp.', OL),
        topic('o7', 'Tuyển dụng & onboarding', 'Tham gia tuyển dụng và giúp người mới hòa nhập.', OL),
        topic('o8', 'Văn hóa đội nhóm', 'Đóng góp vào bầu không khí và văn hóa của team.', OL),
        topic('o9', 'Quản lý rủi ro', 'Nhận diện rủi ro sớm và có phương án xử lý.', OL),
        topic('o10', 'Lan tỏa mục tiêu tổ chức', 'Giúp mọi người hiểu và hướng tới mục tiêu chung.', [
          'PE3',
          'PE4',
        ]),
        topic('o11', 'Hỗ trợ liên phòng ban', 'Phối hợp và hỗ trợ các phòng ban khác.', OL),
      ],
    },
    prod: {
      name: 'Production',
      levels: PL,
      principle:
        'Đánh giá chất lượng và độ lớn của kết quả công việc: độ phức tạp, mức độ tự chủ và tác động lên sản phẩm.\nMỗi topic có một điểm chung 1–5.',
      topics: [
        topic('p1', 'Chất lượng sản phẩm', 'Đảm bảo và nâng cao chất lượng phần mình phụ trách.', PL, {
          'PE1+': ['Tự test kỹ phần mình làm trước khi review'],
          'PE2+': [
            'Thiết kế test cho tính năng phức tạp, giảm lỗi sau release',
            'Đặt tiêu chuẩn chất lượng cho module mình phụ trách',
          ],
        }),
        topic(
          'p2',
          'Thiết kế kỹ thuật',
          'Thiết kế giải pháp phù hợp và tài liệu hóa quyết định.',
          ['PE2+', 'PE3+'],
          {
            'PE2+': [
              'Thiết kế giải pháp cấp module, được review chấp thuận',
              'Tài liệu hóa quyết định thiết kế',
            ],
          },
        ),
        topic(
          'p3',
          'Lookback & giải quyết vấn đề',
          'Nhìn lại, tìm nguyên nhân gốc và theo dõi action cải thiện.',
          PL,
          {
            'PE1+': ['Tham gia lookback và ghi nhận vấn đề của mình'],
            'PE2+': [
              'Dẫn dắt lookback, tìm nguyên nhân gốc có số liệu',
              'Theo dõi action sau lookback tới khi hoàn thành',
            ],
          },
        ),
        topic(
          'p4',
          'Học tập & nâng cao năng lực',
          'Chủ động học và áp dụng kiến thức mới vào công việc.',
          PL,
          {
            'PE1+': ['Tự học kiến thức cần cho task được giao'],
            'PE2+': [
              'Có kế hoạch học tập rõ ràng và áp dụng vào công việc',
              'Lan tỏa việc học tới người khác',
            ],
          },
        ),
        topic('p5', 'Tốc độ & ownership', 'Chủ động nhận việc, hoàn thành đúng hạn.', PL),
        topic('p6', 'Code review', 'Chất lượng và tốc độ review code.', PL),
        topic('p7', 'Kiểm thử & tự động hóa', 'Viết test và tự động hóa kiểm thử.', PL),
        topic('p8', 'Hiệu năng hệ thống', 'Đo đạc và tối ưu hiệu năng.', ['PE2+', 'PE3+']),
        topic('p9', 'Bảo mật', 'Nhận diện và xử lý rủi ro bảo mật.', ['PE2+', 'PE3+']),
        topic('p10', 'Vận hành & giám sát', 'Giám sát, cảnh báo và xử lý sự cố.', PL),
        topic('p11', 'Ước lượng & lập kế hoạch', 'Ước lượng công việc và lập kế hoạch thực tế.', PL),
        topic('p12', 'Hiểu nghiệp vụ', 'Hiểu yêu cầu nghiệp vụ và người dùng.', PL),
      ],
    },
  },
};

export interface LoadedCriteria {
  criteria: GradeCriteria;
  /** True while the content is the bundled sample. */
  isSample: boolean;
}

const sameAsSample = (criteria: GradeCriteria): boolean =>
  JSON.stringify(criteria) === JSON.stringify(SAMPLE_CRITERIA);

/**
 * Reads the criteria from `<home>/grade-criteria.json`. The first run writes the sample there so the
 * user can replace it; an unreadable or invalid file falls back to the sample. Demo mode writes nothing.
 */
export function loadCriteria(home: string, demo: boolean): LoadedCriteria {
  if (demo) return { criteria: SAMPLE_CRITERIA, isSample: true };
  const file = path.join(home, CRITERIA_FILE_NAME);
  if (!existsSync(file)) {
    try {
      writeFileSync(file, `${JSON.stringify(SAMPLE_CRITERIA, null, 2)}\n`);
    } catch {
      // The sample is used anyway; the file is written on a later start.
    }
    return { criteria: SAMPLE_CRITERIA, isSample: true };
  }
  try {
    const parsed = gradeCriteriaSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    if (parsed.success) return { criteria: parsed.data, isSample: sameAsSample(parsed.data) };
  } catch {
    // not JSON: fall through to the sample
  }
  return { criteria: SAMPLE_CRITERIA, isSample: true };
}

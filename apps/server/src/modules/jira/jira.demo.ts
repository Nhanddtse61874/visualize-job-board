import type { JiraIssue, JiraPriority, JiraStatusCategory } from '@dev-cockpit/shared';

const SITE = 'https://gameboard.atlassian.net';
const TODAY = '2026-11-20';

interface DemoIssue {
  key: string;
  title: string;
  type: string;
  priority: JiraPriority;
  status: string;
  category: JiraStatusCategory;
  parent?: string;
  due?: string;
  mine?: boolean;
  /** Local date the ticket was finished. */
  resolved?: string;
  assignee?: string;
}

const issue = (input: DemoIssue): JiraIssue => ({
  key: input.key,
  title: input.title,
  type: input.type,
  priority: input.priority,
  status: input.status,
  statusCategory: input.category,
  due: input.due ?? null,
  parentKey: input.parent ?? null,
  resolvedAt: input.resolved ? new Date(`${input.resolved}T16:00:00`).toISOString() : null,
  sprint: input.resolved ? null : 'Sprint 23',
  url: `${SITE}/browse/${input.key}`,
  mine: input.mine ?? true,
  assignee: input.assignee ?? 'Bạn',
  created: null,
});

const todo = (key: string, title: string, priority: JiraPriority, due?: string): JiraIssue =>
  issue({ key, title, type: 'Task', priority, status: 'To Do', category: 'todo', due });
const sub = (
  key: string,
  title: string,
  parent: string,
  due: string | undefined,
  change: Partial<DemoIssue> = {},
): JiraIssue =>
  issue({
    key,
    title,
    type: 'Sub-task',
    priority: 'TB',
    status: 'In Progress',
    category: 'doing',
    parent,
    due,
    mine: false,
    ...change,
  });
const done = (
  key: string,
  title: string,
  type: string,
  priority: JiraPriority,
  resolved: string,
  assignee?: string,
) =>
  issue({
    key,
    title,
    type,
    priority,
    status: 'Done',
    category: 'done',
    resolved,
    assignee,
    mine: !assignee,
  });

/**
 * "Task Jira của tôi" as drawn in design/prototype/Main.dc.html (7 tickets and 7 sub-tasks), with the
 * due dates and the tickets finished in the last 14 days of design/prototype/Jira.dc.html.
 * The Overview only shows what `JiraService.list()` keeps: nothing finished before today.
 */
export const DEMO_JIRA_ISSUES: JiraIssue[] = [
  todo('PROJ-150', 'Thêm rate limit cho API đăng nhập', 'Cao', TODAY),
  todo('PROJ-153', 'Nâng cấp thư viện socket', 'TB', '2026-11-18'),
  todo('PROJ-151', 'Cập nhật tài liệu deploy', 'Thấp'),
  issue({
    key: 'PROJ-140',
    title: 'Lobby realtime v2',
    type: 'Story',
    priority: 'Cao',
    status: 'In Progress',
    category: 'doing',
    due: '2026-11-25',
  }),
  sub('PROJ-142', 'Refactor lobby socket handlers', 'PROJ-140', '2026-11-22'),
  sub('PROJ-147', 'Migration bảng sessions', 'PROJ-140', '2026-11-21'),
  sub('PROJ-149', 'E2E test lobby', 'PROJ-140', '2026-11-21', { priority: 'Cao' }),
  sub('PROJ-152', 'Chặn join khi phòng đầy', 'PROJ-140', undefined, {
    priority: 'Thấp',
    status: 'To Do',
    category: 'todo',
  }),
  issue({
    key: 'PROJ-146',
    title: 'Màn hình kết quả ván chơi',
    type: 'Story',
    priority: 'TB',
    status: 'In Progress',
    category: 'doing',
    due: '2026-11-28',
  }),
  sub('PROJ-148', 'UI bảng kết quả cuối ván', 'PROJ-146', '2026-11-26'),
  sub('PROJ-154', 'API lưu kết quả ván', 'PROJ-146', '2026-11-27'),
  sub('PROJ-144', 'Thiết kế màn hình kết quả', 'PROJ-146', '2026-11-24', { mine: true }),
  issue({
    key: 'PROJ-145',
    title: 'Review PR thông báo · hạn 15:00',
    type: 'Task',
    priority: 'Cao',
    status: 'In Review',
    category: 'doing',
    due: TODAY,
  }),
  issue({
    key: 'PROJ-138',
    title: 'Fix reconnect khi mất mạng',
    type: 'Bug',
    priority: 'Cao',
    status: 'In Review',
    category: 'doing',
    due: '2026-11-19',
  }),
  done('PROJ-136', 'Tối ưu ảnh avatar', 'Task', 'Thấp', '2026-11-19'),
  done('PROJ-131', 'Đăng nhập bằng Google', 'Story', 'Cao', '2026-11-18'),
  done('PROJ-135', 'Thêm log cho matchmaking', 'Task', 'TB', '2026-11-17'),
  done('PROJ-133', 'Sửa crash khi rời phòng', 'Bug', 'Cao', '2026-11-14'),
  done('PROJ-130', 'Chuẩn hóa mã lỗi API', 'Task', 'TB', '2026-11-12'),
  done('PROJ-129', 'Màn hình tạo phòng', 'Story', 'TB', '2026-11-12'),
  done('PROJ-127', 'Cấu hình CI cho e2e', 'Task', 'Thấp', '2026-11-10'),
];

/** Tickets of the team in design/prototype/Jira.dc.html, shown with "Cả project". */
export const DEMO_TEAM_ISSUES: JiraIssue[] = [
  issue({
    key: 'PROJ-155',
    title: 'Tối ưu query bảng xếp hạng',
    type: 'Task',
    priority: 'TB',
    status: 'To Do',
    category: 'todo',
    due: '2026-11-27',
    mine: false,
    assignee: 'Minh Anh',
  }),
  issue({
    key: 'PROJ-156',
    title: 'Âm thanh không phát trên Safari',
    type: 'Bug',
    priority: 'Cao',
    status: 'In Progress',
    category: 'doing',
    due: '2026-11-21',
    mine: false,
    assignee: 'Quang Huy',
  }),
  issue({
    key: 'PROJ-157',
    title: 'Trang thống kê người chơi',
    type: 'Story',
    priority: 'TB',
    status: 'In Review',
    category: 'doing',
    due: '2026-11-19',
    mine: false,
    assignee: 'Thu Trang',
  }),
  done('PROJ-134', 'Hiệu ứng thắng ván', 'Task', 'Thấp', '2026-11-19', 'Thu Trang'),
  done('PROJ-132', 'Nén gói tin socket', 'Task', 'TB', '2026-11-17', 'Quang Huy'),
  done('PROJ-128', 'Trang hồ sơ người chơi', 'Story', 'TB', '2026-11-11', 'Minh Anh'),
];

/** Descriptions in the detail panel of design/prototype/Jira.dc.html. */
export const DEMO_DESCRIPTIONS: Record<string, string> = {
  'PROJ-149':
    'Viết test E2E cho luồng vào lobby: tạo phòng, mời bạn, vào phòng đầy, mất mạng rồi kết nối lại.\nChạy trên CI với Chromium và WebKit. Test phải ổn định khi chạy 3 lần liên tiếp.',
  'PROJ-140':
    'Làm lại lobby theo thời gian thực: danh sách phòng cập nhật ngay, trạng thái sẵn sàng của từng người chơi, tự kết nối lại khi mất mạng.',
  'PROJ-153': 'Nâng socket.io từ 4.6 lên 4.8. Kiểm tra lại các sự kiện đã đổi tên và cấu hình transport.',
  'PROJ-142':
    'Tách handler socket của lobby thành từng file theo sự kiện, thêm kiểm tra dữ liệu vào cho mọi sự kiện.',
};

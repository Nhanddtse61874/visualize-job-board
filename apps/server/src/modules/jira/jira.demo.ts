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
  resolvedAt: null,
  sprint: 'Sprint 23',
  url: `${SITE}/browse/${input.key}`,
  mine: input.mine ?? true,
});

const todo = (key: string, title: string, priority: JiraPriority, due?: string): JiraIssue =>
  issue({ key, title, type: 'Task', priority, status: 'To Do', category: 'todo', due });
const sub = (key: string, title: string, parent: string, mine = false): JiraIssue =>
  issue({
    key,
    title,
    type: 'Sub-task',
    priority: 'TB',
    status: 'In Progress',
    category: 'doing',
    parent,
    mine,
  });

/** "Task Jira của tôi" as drawn in design/prototype/Main.dc.html: 7 tickets and 7 sub-tasks. */
export const DEMO_JIRA_ISSUES: JiraIssue[] = [
  todo('PROJ-150', 'Thêm rate limit cho API đăng nhập', 'Cao', TODAY),
  todo('PROJ-153', 'Nâng cấp thư viện socket', 'TB'),
  todo('PROJ-151', 'Cập nhật tài liệu deploy', 'Thấp'),
  issue({
    key: 'PROJ-140',
    title: 'Lobby realtime v2',
    type: 'Story',
    priority: 'Cao',
    status: 'In Progress',
    category: 'doing',
  }),
  sub('PROJ-142', 'Refactor lobby socket handlers', 'PROJ-140'),
  sub('PROJ-147', 'Migration bảng sessions', 'PROJ-140'),
  sub('PROJ-149', 'E2E test lobby', 'PROJ-140'),
  sub('PROJ-152', 'Chặn join khi phòng đầy', 'PROJ-140'),
  issue({
    key: 'PROJ-146',
    title: 'Màn hình kết quả ván chơi',
    type: 'Story',
    priority: 'TB',
    status: 'In Progress',
    category: 'doing',
  }),
  sub('PROJ-148', 'UI bảng kết quả cuối ván', 'PROJ-146'),
  sub('PROJ-154', 'API lưu kết quả ván', 'PROJ-146'),
  sub('PROJ-144', 'Thiết kế màn hình kết quả', 'PROJ-146', true),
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
  }),
];

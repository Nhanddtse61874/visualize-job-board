# Tasks: Dev Cockpit

Thứ tự và phụ thuộc: `spec/capability-map.md`. Mỗi module xong khi test, typecheck, lint, build và e2e đều sạch, rồi commit.

## Xong

- [x] `foundation` — server, SQLite, realtime, khung giao diện, thành phần dùng chung
- [x] `settings` — màn hình Module & cài đặt, lưu trữ, team, chế độ demo

## Đang làm

- [x] `logs` — thư mục logs: cấu trúc mục, quy tắc tên file, inbox, đọc/ghi/tìm, thời gian giữ, xuất `.md`
- [x] `own-agents` — chạy Supervisor, Scribe, Planner, Assistant qua Claude Agent SDK; ghi nhận mỗi lần chạy

## Tiếp theo

- [ ] `tasks-plan` — màn hình Việc cá nhân & Plan
- [x] `jira` — MCP Atlassian (cần bạn đăng nhập một lần trên trình duyệt để kiểm chứng bước cuối)
- [x] `pr-ci` — GitHub qua `gh`
- [ ] `meetings` — màn hình Lịch họp; lịch từ Outlook, transcript tải tay hoặc qua Graph
- [ ] `grade` — màn hình Grade roles
- [ ] `sessions` — Claude Code hooks, đọc transcript `.jsonl`, mở session, nhắn cho agent
- [ ] `agent-runs` — màn hình Agent & phase (cần plugin AIDD thật)
- [ ] `overview` — màn hình và trợ lý đã xong với Jira, PR, thông báo; còn nối dữ liệu của agent-runs, meetings, tasks-plan
- [ ] `notifications` — lõi, kênh desktop/âm thanh, quy tắc PR và ticket đến hạn đã xong; còn nối quy tắc họp và phase
- [ ] `mcp-server` — ba công cụ đã chạy; còn nối việc cá nhân và plan từ tasks-plan

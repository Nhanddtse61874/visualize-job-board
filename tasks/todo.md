# Tasks: Dev Cockpit

Thứ tự và phụ thuộc: `spec/capability-map.md`. Mỗi module xong khi test, typecheck, lint, build và e2e đều sạch, rồi commit.

## Xong

- [x] `foundation` — server, SQLite, realtime, khung giao diện, thành phần dùng chung
- [x] `settings` — màn hình Module & cài đặt, lưu trữ, team, chế độ demo

## Đang làm

- [x] `logs` — thư mục logs: cấu trúc mục, quy tắc tên file, inbox, đọc/ghi/tìm, thời gian giữ, xuất `.md`
- [x] `own-agents` — chạy Supervisor, Scribe, Planner, Assistant qua Claude Agent SDK; ghi nhận mỗi lần chạy

## Tiếp theo

- [x] `tasks-plan` — màn hình Việc cá nhân & Plan (Planner chưa chạy thử với Claude thật)
- [x] `jira` — MCP Atlassian (cần bạn đăng nhập một lần trên trình duyệt để kiểm chứng bước cuối)
- [x] `pr-ci` — GitHub qua `gh`
- [ ] `meetings` — màn hình Lịch họp; lịch từ Outlook, transcript tải tay hoặc qua Graph
- [ ] `grade` — màn hình Grade roles
- [ ] `sessions` — Claude Code hooks, đọc transcript `.jsonl`, mở session, nhắn cho agent
- [ ] `agent-runs` — màn hình Agent & phase (cần plugin AIDD thật)
- [ ] `overview` — màn hình và trợ lý đã xong với Jira, PR, thông báo; đã nối tasks-plan; còn nối dữ liệu của agent-runs, meetings
- [ ] `notifications` — lõi, kênh desktop/âm thanh, quy tắc PR và ticket đến hạn đã xong; còn nối quy tắc họp và phase
- [x] `mcp-server` — ba công cụ, đã nối việc cá nhân và plan

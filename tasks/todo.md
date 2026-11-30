# Tasks: Dev Cockpit

Thứ tự và phụ thuộc: `spec/capability-map.md`. Mỗi module xong khi test, typecheck, lint, build và e2e đều sạch, rồi commit.

## Xong

- [x] `foundation` — server, SQLite, realtime, khung giao diện, thành phần dùng chung
- [x] `settings` — màn hình Module & cài đặt, lưu trữ, team, chế độ demo
- [x] `logs` — thư mục logs: cấu trúc mục, quy tắc tên file, inbox, đọc/ghi/tìm, thời gian giữ, xuất `.md`
- [x] `own-agents` — chạy Supervisor, Scribe, Planner, Assistant qua Claude Agent SDK; ghi nhận mỗi lần chạy
- [x] `tasks-plan` — màn hình Việc cá nhân & Plan
- [x] `jira` — MCP Atlassian
- [x] `pr-ci` — GitHub qua `gh`
- [x] `meetings` — màn hình Lịch họp; lịch từ Outlook đang mở, transcript tải tay
- [x] `grade` — màn hình Grade roles
- [x] `sessions` — Claude Code hooks, đọc transcript `.jsonl`, mở session, nhắn cho agent
- [x] `agent-runs` — màn hình Agent & phase
- [x] `overview` — màn hình Tổng quan và Trợ lý AI, nối đủ Jira, PR, việc cá nhân, lịch họp, agent & phase
- [x] `notifications` — kênh desktop/âm thanh; quy tắc phase, AIDD chờ xác nhận, họp, transcript, PR, ticket đến hạn
- [x] `mcp-server` — ba công cụ, nối việc cá nhân và plan
- [x] `assign` — "Giao cho agent" từ thẻ Jira và dòng PR ở Tổng quan
- [x] `modules` — bật/tắt từng tab lớn; Module & cài đặt thành thẻ module với popup cài đặt riêng (chi tiết: `tasks/todo-modules-chibi.md`)
- [x] `chibi-theme` — theme Chibi song song theme mặc định: lớp vỏ pastel, nhân vật, cảnh hoạt động, mệt sau 90 phút

## Đã chạy thật với Claude (một lần mỗi việc, 21/11/2026)

- Planner đề xuất cập nhật plan từ nhật ký
- Trợ lý trả lời câu hỏi có đọc log; gợi ý buổi sáng
- Scribe tạo log họp và bản tóm tắt từ transcript tải tay
- Supervisor đánh giá grade roles

## Đã chạy thật với dịch vụ ngoài

- Jira (22/11/2026): đăng nhập Atlassian qua trình duyệt, đọc ticket của bạn qua Atlassian MCP v2. Chưa gặp ticket có sub-task hay sprint thật; cách đọc sprint trong `customFields` là phỏng đoán.
- PR & CI (22/11/2026): ba lệnh tìm của `gh` chạy được (tài khoản chưa có PR nào).

## Đã chạy trên bản clone sạch (27/11/2026, KAN-4)

- `SETUP.md` bước 3, 4, 5 và 9: clone, `npm install`, `npm run build`, chạy dữ liệu mẫu, chạy trên thư mục dữ liệu trống, cài và gỡ hook vào một thư mục Claude tạm. Node 24.
- Node 26 (bản `winget install OpenJS.NodeJS.LTS` đang cài): `npm install`, build, test, typecheck, lint và e2e đều sạch.
- Chưa chạy trên một máy Windows thật sự mới: bước 1, 2 và các bước đăng nhập (6, 7, 8, 11) chỉ được đối chiếu với code.

## Chưa kiểm chứng với dịch vụ thật

- [ ] Lịch họp: đọc Outlook đang mở và đã đăng nhập (người tạo, số người, link Teams)
- [ ] Claude Code hooks: `npm run hooks:install` vào `~/.claude` thật và nhận sự kiện từ một session thật
- [ ] Agent & phase với plugin AIDD thật: các giả định A1–A11 trong `spec/SPEC-agent-runs.md`
- [ ] Nhắn cho agent và "Mở session" với một session thật
- [ ] "Giao cho agent": bấm nút để mở cửa sổ terminal với session Claude Code thật, và chạy một agent của dashboard với Claude thật
- [ ] Kênh âm thanh của thông báo
- [ ] Ba việc của Assistant trên Grade roles (trích 1on1, phân loại inbox, trích bước) và "Trao đổi với agent"

## Để sau

- "Giao cho agent" từ Việc cá nhân, Lịch họp và "Cần bạn xử lý"; danh sách và huỷ việc đã hẹn giờ
- Lấy transcript Teams tự động qua Microsoft Graph (cần app registration)
- "Xuất báo cáo" trên Grade roles (design ghi "chưa có template")
- Tên thật của bạn cho Supervisor: log gọi bạn bằng tên, màn hình gọi là "Tôi", nên Supervisor đánh dấu evidence là "yếu"

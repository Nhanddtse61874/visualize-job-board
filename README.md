# Dev Cockpit

Bảng điều khiển cá nhân chạy trên máy của bạn: ticket Jira, PR & CI, lịch họp, các agent của Claude Code, việc cá nhân, grade roles. Dữ liệu chỉ lưu local.

## Yêu cầu

- Windows 10/11, Git, Node.js 24 trở lên
- Claude Code đã đăng nhập (dashboard gọi Claude bằng chính đăng nhập này, không cần API key)
- GitHub CLI (`gh`) đã đăng nhập, nếu dùng mục PR & CI
- Outlook classic, nếu dùng lịch họp

## Chạy

```
npm install
npm run build
npm start
```

Mở `http://127.0.0.1:4000`. Server chỉ nhận kết nối từ chính máy này.

Cài trên máy mới, từng bước kèm cách kiểm tra: `SETUP.md`.

Muốn xem giao diện với dữ liệu mẫu của bản thiết kế: tạo file `.env` có dòng `DEMO=1` rồi chạy lại `npm start`. Chế độ này không đọc, không ghi dữ liệu thật và không gọi dịch vụ ngoài.

## Cấu hình

Sao chép `.env.example` thành `.env`. Mọi dòng đều tùy chọn; thiếu phần nào thì chỉ nguồn đó báo "Chưa cấu hình" ở màn hình Module & cài đặt.

| Nguồn                                     | Cần làm gì                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude (4 agent của dashboard, Trợ lý AI) | Không cần gì thêm ngoài Claude Code đã đăng nhập                                                                                                           |
| PR & CI                                   | `gh auth login` một lần                                                                                                                                    |
| Jira                                      | Lần đầu bật Jira, trình duyệt mở trang đăng nhập Atlassian; đăng nhập xong là dùng được. Hoặc điền `ATLASSIAN_EMAIL` và `ATLASSIAN_API_TOKEN` trong `.env` |
| Lịch họp                                  | Mở Outlook classic (đã đăng nhập tài khoản công ty) trong lúc dùng dashboard. Dashboard không tự mở Outlook; Outlook đóng thì lịch báo "Chưa cấu hình"     |
| Claude Code hooks                         | `npm run hooks:install` một lần (thêm hook vào `~/.claude/settings.json`, có sao lưu)                                                                      |

## Cho session Claude Code tra cứu dashboard

Dashboard có một MCP server chỉ đọc (`list_tasks`, `get_plan`, `search_logs`). Kết nối một lần:

```
claude mcp add --transport http --scope user dev-cockpit http://127.0.0.1:4000/mcp
```

## Dữ liệu nằm ở đâu

Mặc định trong `~/dev-cockpit/`: `data.db` (SQLite), `logs/`, `exports/`. Đổi vị trí từng phần bằng nút "Đổi thư mục" ở Module & cài đặt, hoặc đổi cả thư mục gốc bằng `DEV_COCKPIT_HOME` trong `.env`.

## Phát triển

```
npm run dev          # server :4000 và Vite :5173
npm test             # test unit, API và component
npm run test:e2e     # test trên trình duyệt (chạy npm run build trước)
npm run typecheck
npm run lint
```

Lần đầu chạy `npm run test:e2e` trên một máy, tải trình duyệt của Playwright trước: `npx playwright install chromium`.

`.npmrc` tắt install script của mọi thư viện (`ignore-scripts=true`); lý do ghi trong file đó. Khi thêm một thư viện cần install script, chạy riêng cho nó: `npm rebuild <tên gói> --ignore-scripts=false`.

Test không bao giờ gọi dịch vụ ngoài: test unit dùng bản giả, server của test trình duyệt chạy với `DEV_COCKPIT_OFFLINE=1` (không Claude, GitHub, Atlassian, Outlook, thông báo, và không đọc `.env`).

Cấu trúc mã nguồn và quy ước: `CLAUDE.md`. Phạm vi và quyết định của từng phần: thư mục `spec/`. Việc còn phải kiểm chứng với dịch vụ thật: `tasks/todo.md`.

# Tasks: foundation

- [x] **T1 Scaffold workspace** — root scripts, tsconfig, eslint, prettier, `.gitignore`, `.env.example`; `GET /api/health`; trang web trống.
  - Acceptance: `npm install`, `npm run build`, `npm test`, `npm run typecheck`, `npm run lint` đều chạy; health trả 200.
- [x] **T2 Config + thư mục dữ liệu** — đọc `.env` bằng zod, `DEV_COCKPIT_HOME`, `PORT`, `DEMO`; tạo `data.db`, `logs/`, `exports/`.
  - Acceptance: không có `.env` vẫn chạy; test dùng thư mục tạm.
- [x] **T3 SQLite + migration** — chạy file `.sql` theo số, mỗi file một lần.
  - Acceptance: chạy hai lần không lặp migration; dữ liệu còn sau khi mở lại.
- [x] **T4 Settings API** — `GET/PATCH /api/settings`, mặc định theo design (không có `chApp`), dạng lỗi chung.
  - Acceptance: PATCH lưu qua lần mở lại; body sai trả 400 đúng dạng lỗi.
- [x] **T5 Realtime** — `/ws`, event bus, `settings.changed`, `GET /api/sync-status`.
  - Acceptance: client WebSocket nhận sự kiện sau PATCH.
- [x] **T6 Phục vụ giao diện** — chỉ nghe 127.0.0.1, static + SPA fallback.
  - Acceptance: `npm start` hiện app; đường dẫn lạ trả `index.html`; `/api/khong-co` trả 404 JSON.

### Checkpoint A: server
- [x] test, typecheck, lint sạch

- [x] **T7 Khung giao diện** — tokens, layout, thanh điều hướng 7 mục, 6 route có tiêu đề, chân trạng thái đồng bộ ở Tổng quan.
  - Acceptance: tiêu chí 5 và 6 của spec.
- [x] **T8 Client realtime** — `api` client, `useEvent`, tự kết nối lại.
  - Acceptance: tiêu chí 7 và 8 của spec.
- [x] **T9 Thành phần dùng chung** — Icon, StatusPill/Dot, IconTile, Toggle, Pager, DateRangeFilter, Tabs, JumpNav.
  - Acceptance: mỗi thành phần có test, dùng được bằng bàn phím.
- [x] **T10 E2E** — Playwright: đi 6 trang, hai tab nhận cùng thay đổi, kết nối lại.

### Checkpoint B: foundation xong
- [x] 10 tiêu chí của spec đạt · commit

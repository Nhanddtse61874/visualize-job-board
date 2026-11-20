# Implementation Plan: Dev Cockpit · foundation

Source spec: `spec/SPEC-foundation.md` (module map: `spec/capability-map.md`)

## Overview
Server local Fastify tại 127.0.0.1:4000 + SQLite + WebSocket, và khung giao diện React đúng design. Các module sau cắm vào `apps/server/src/modules/<id>` và `apps/web/src/pages/<id>`.

## Architecture Decisions
- npm workspaces: `packages/shared` (kiểu + zod schema), `apps/server`, `apps/web`. Shared build trước.
- `createApp(options)` trả về Fastify instance chưa listen, để test dùng `inject` với thư mục tạm.
- Cài đặt lưu theo nhóm (`on`, `models`, `efforts`, `logs`), mỗi nhóm một dòng JSON trong bảng `settings`; mặc định nằm trong `packages/shared`.
- Realtime: một event bus trong process; route WebSocket chỉ chuyển tiếp sự kiện của bus.
- Style: giá trị lấy nguyên từ prototype, gom màu vào `tokens.css`, component dùng CSS Modules.

## Task List
Xem `tasks/todo.md`.

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| `better-sqlite3` không có bản build sẵn cho Node 24 trên Windows | High | Thử ngay ở Task 1; nếu lỗi thì dùng `node:sqlite` có sẵn trong Node 24 |
| Không có ảnh gốc của design | Med | So giá trị style với mã prototype, chụp Playwright để xem lại |
| Cổng 4000 đang bị chiếm | Low | `PORT` trong `.env`; test dùng cổng ngẫu nhiên |

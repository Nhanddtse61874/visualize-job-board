# Implementation Plan: `modules` + `chibi-theme`

Source specs: `spec/SPEC-modules.md`, `spec/SPEC-chibi-theme.md` (map: `spec/capability-map.md`)
Branch: `refactor/modularize-features`
Task list: `tasks/todo-modules-chibi.md` (tách khỏi `tasks/todo.md`, vốn là sổ theo dõi chung của dự án)

## Overview

Đợt này làm hai việc nối tiếp nhau.

1. Mỗi tab lớn thành một module bật/tắt được. Trang Module & cài đặt đổi sang dạng thẻ module, mỗi thẻ có popup cài đặt riêng.
2. Thêm theme Chibi: lớp vỏ pastel cho mọi trang, nhân vật chibi theo trạng thái, cảnh hoạt động khi agent đang chạy, biến thể mệt khi chạy quá 90 phút.

Bắt đầu bằng việc chép design đã duyệt từ canvas vào `design/prototype/`, vì CLAUDE.md yêu cầu code bám đúng các file này.

## Architecture Decisions

- **Cài đặt:** thêm hai nhóm mới vào `Settings` (`packages/shared/src/settings.ts`), là `modules` và `appearance`. Hai nhóm đi qua `SettingsService`, `PATCH /api/settings` và sự kiện `settings.changed` như các nhóm cũ. Dữ liệu đã lưu thiếu hai nhóm này thì dùng giá trị mặc định: mọi module bật, theme mặc định.
- **Dừng job nền khi tắt module:** chặn ngay tại task của từng job. `Poller` vốn đã để task tự kiểm tra cài đặt; thêm một hàm `whenModuleOn(id, task)` bọc quanh task. `SessionsBackground` và job của Lịch họp kiểm tra thêm `modules.<id>` cạnh `on.<nguồn>` mà chúng đang kiểm. Không phải khởi động lại server.
- **Ẩn giao diện:** danh sách module, kèm mục menu, các khung Tổng quan và dòng chân trang thuộc từng module, nằm ở một bảng duy nhất `apps/web/src/app/modules.ts`. Menu, router, Tổng quan và `SyncFooter` cùng đọc bảng này.
- **Popup cài đặt:** một component `ModuleSettingsDialog`, nhận các nhóm đã dựng sẵn từ `settings.view.ts`. Các hàm dựng hàng (nguồn, log, agent, team) tái dùng code đang có, chỉ chia lại theo module.
- **Theme:** `css()` thay màu hex, `rgba(...)`, `font-family` và `border-radius` bằng `var(--dc-…, <giá trị gốc>)`.
  - Theme mặc định không khai báo biến nào, nên giao diện giữ nguyên.
  - Theme Chibi là một bảng thay thế duy nhất trong `apps/web/src/styles/theme-chibi.css`, áp lên `:root[data-theme="chibi"]`.
  - Chuỗi style của prototype vẫn giữ nguyên văn.
- **Nhân vật và cảnh:** chép từ `Chibi.dc.html` và `ChibiScene.dc.html` sang React SVG.
  - Hình vẽ của từng lớp tóc, mắt, phụ kiện… viết thành hàm thuần (`chibi-parts.ts`) để test được.
  - Animation dùng SVG SMIL (`<animate>`, `<animateTransform>`), không thêm thư viện.
  - SMIL không nghe media query CSS, nên khi `prefers-reduced-motion` bật thì component không render các phần tử animation.
- **Biến thể mệt:** view model tính từ `startedAt` của phase hoặc lần chạy và `Clock` phía web (`now()`). Lớn hơn 90 phút là mệt.

## Dependency Graph

```
T1 chép design
 ├─ T2 modules trong Settings (shared)
 │   ├─ T3 dừng job nền (server)
 │   ├─ T4 menu + router (web)
 │   │   └─ T5 Tổng quan + chân trang
 │   └─ T6 trang Settings: thẻ module + Dùng chung
 │       ├─ T7 bộ tiêu chí Grade (server + view)
 │       └─ T8 popup cài đặt
 │           └─ T9 e2e modules
 └─ T10 appearance + nút đổi theme
     └─ T11 css() → biến CSS (rủi ro cao, làm sớm)
         └─ T12 bảng màu Chibi + kiểm tương phản
T13 component Chibi ─ T14 ChibiScene (4 cảnh) ─ T15 ChibiScene (4 cảnh còn lại)
T12 + T13 + T14 + T15 ─ T16 gắn nhân vật vào Settings và Tổng quan ─ T17 gắn vào Agent & phase ─ T18 e2e chibi
```

## Task List

Chi tiết từng task: `tasks/todo-modules-chibi.md`.

- Phase 0: T1
- Phase 1, `modules`: T2–T9, checkpoint sau T5 và sau T9
- Phase 2, `chibi-theme`: T10–T18, checkpoint sau T12, sau T15 và sau T18

## Risks and Mitigations

| Rủi ro | Mức | Cách xử lý |
|---|---|---|
| Thay giá trị trong `css()` làm lệch theme mặc định (thứ tự cache, giá trị có nhiều màu như `box-shadow`, `linear-gradient`) | High | T11 làm ngay đầu Phase 2. Chụp ảnh e2e mọi trang trước khi sửa rồi so từng điểm ảnh sau khi sửa. Unit test cho chuỗi có nhiều màu |
| Chuỗi style dựng bằng template (`hexA()` sinh `rgba`) có màu không nằm trong bảng thay thế | Med | T12 có script liệt kê mọi màu `css()` gặp khi chạy e2e ở theme Chibi, màu nào thiếu trong bảng thì test fail |
| React không render đúng SMIL (tên thuộc tính camelCase) | Med | T13 làm một animation trước, kiểm bằng Playwright rằng phần tử `animateTransform` có trong DOM và đang chạy |
| Trang Settings viết lại lớn, dễ rơi mất một thông số | Med | T6/T8: test liệt kê mọi khoá cài đặt (`on`, `models`, `efforts`, `logs`) và kiểm mỗi khoá có đúng một control trên trang mới |
| Popup và thẻ module làm hỏng e2e `settings.spec.ts` đang có | Low | Sửa spec e2e cùng task với phần giao diện tương ứng |
| Google Fonts không tải được (mạng nội bộ) | Low | Khai báo font dự phòng (`Nunito, system-ui`); theme vẫn dùng được |

## Open Questions

Không còn câu hỏi nào. Các quyết định đã ghi trong hai spec, mục "Quyết định (30/11/2026)".

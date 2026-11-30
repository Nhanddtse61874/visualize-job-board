# Tasks: `modules` + `chibi-theme`

Kế hoạch: `tasks/plan-modules-chibi.md`. Định nghĩa "xong" của mỗi task gồm: `npm test` (chạy từ PowerShell), `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e`, tất cả đều sạch, rồi mới commit.

## Phase 0: Design

- [x] **T1: Chép design đã duyệt vào `design/prototype/`** (mock của canvas chép thành `ModulesMock.dc.html` vì `Main.dc.html` là Tổng quan; các khối bên trong popup giữ markup của bản cũ)
  - Acceptance:
    - `Settings.dc.html` theo A1/A2/A3: thẻ module, phần Dùng chung, popup. Giữ nguyên sơ đồ Luồng dữ liệu của bản cũ, đặt cuối trang, node của module tắt hiện nét đứt.
    - Thêm `Chibi.dc.html`, `ChibiScene.dc.html`, `Cast.dc.html`, `Effects.dc.html`, `AgentsChibi.dc.html`.
    - `canvas.json` có đủ các board mới.
    - Ngưỡng mệt ghi 90 phút.
  - Verify: `node scripts/dc-to-jsx.mjs design/prototype/Settings.dc.html` chạy không lỗi; mỗi chữ trên canvas có trong file.
  - Files: `design/prototype/Settings.dc.html`, 5 file `.dc.html` mới, `design/prototype/canvas.json`
  - Scope: M (chủ yếu là chép)

## Phase 1: `modules`

- [x] **T2: Nhóm cài đặt `modules`**
  - Acceptance:
    - Thêm `MODULE_IDS` (`agents`, `tasks`, `grade`, `jira`, `git`, `meetings`) và nhóm `modules` vào `settingsSchema`, `settingsPatchSchema`, `DEFAULT_SETTINGS` (mặc định tất cả `true`) và `applySettingsPatch`.
    - Dữ liệu đã lưu thiếu nhóm này thì coi như tất cả bật.
    - `PATCH /api/settings` với `{ modules: { grade: false } }` lưu lại và phát `settings.changed`.
  - Verify: `npx vitest run packages/shared/src/settings.test.ts apps/server/src/modules/settings`
  - Files: `packages/shared/src/settings.ts`, `packages/shared/src/settings.test.ts`, test của settings phía server
  - Scope: S

- [x] **T3: Dừng job nền của module đang tắt**
  - Acceptance:
    - Có `whenModuleOn(settings, id, task)`.
    - Poller Jira, poller nhắc ticket đến hạn, poller PR, job Lịch họp, `SessionsBackground` và việc làm mới lần chạy chỉ chạy khi module của nó bật.
    - Bật lại thì chạy tiếp ngay.
    - Thông báo thuộc module đang tắt không được gửi.
  - Verify: test với nguồn giả đếm số lần gọi: tắt `jira` thì nguồn Jira không bị gọi ở tick sau, nguồn PR vẫn bị gọi; bật lại thì gọi ngay.
  - Files: `apps/server/src/app.ts`, `apps/server/src/background/module-gate.ts` (mới) kèm test, `apps/server/src/modules/sessions/sessions-background.ts`, `apps/server/src/modules/meetings/calendar-sync.ts`, `apps/server/src/modules/notifications/notification-rules.ts`
  - Scope: M

- [x] **T4: Menu và router theo module**
  - Acceptance:
    - Bảng `apps/web/src/app/modules.ts` liệt kê module, mục menu, đường dẫn, các khung Tổng quan và dòng chân trang của từng module.
    - Mục menu của module tắt bị ẩn.
    - Cuối menu hiện dòng "N module đang tắt: …. Bật lại ở Module & cài đặt."
    - Mở URL của module tắt thì chuyển về `/`.
  - Verify: test component cho `AppLayout`: tắt `grade` thì không còn link "Grade roles"; điều hướng tới `/grade` thì về `/`.
  - Files: `apps/web/src/app/modules.ts` (mới), `apps/web/src/app/nav-items.tsx`, `apps/web/src/app/AppLayout.tsx`, `apps/web/src/app/App.tsx`, `apps/web/src/app/AppLayout.test.tsx`
  - Scope: M

- [x] **T5: Tổng quan và chân trang theo module**
  - Acceptance:
    - Khung của module tắt bị ẩn, cùng mục tương ứng trong "Đi tới mục":
      - `jira` → "Task Jira"
      - `git` → "PR & CI"
      - `agents` → "Phase đang chạy", "Dòng thời gian hôm nay"
      - `tasks` → "Việc cá nhân"
    - Dòng Jira và PR ở `SyncFooter` ẩn theo module.
  - Verify: test view model của Tổng quan với từng module tắt; `npx vitest run apps/web/src/pages/overview`.
  - Files: `apps/web/src/pages/overview/overview.view.ts` kèm test, `OverviewContent.tsx`, `OverviewPage.tsx`, `apps/web/src/app/SyncFooter.tsx`
  - Scope: M

- [x] **T5b: Màn Jira (`/jira`, từ `spec/SPEC-jira-board.md`, session khác làm) theo module**
  - Cần trước: session kia commit màn Jira lên `refactor/modularize-features`; merge vào `feat/modules-chibi`.
  - Acceptance: route `/jira` bọc `ModuleRoute module="jira"`; mục menu "Jira" mở `/jira`, thuộc module `jira`; link "Mở Jira →" trên Tổng quan ẩn khi module tắt; poller "Cả project" chỉ chạy khi module bật.
  - Verify: test `AppLayout` (tắt `jira` thì `/jira` về `/`); e2e `jira.spec.ts` vẫn qua.
  - Files: `apps/web/src/app/App.tsx`, `nav-items.tsx`, `OverviewContent.tsx`, `apps/server/src/app.ts`
  - Scope: S

### Checkpoint A (sau T2–T5)

- [x] Đủ định nghĩa "xong". Tắt và bật từng module trên app thật (`npm run dev`), menu, Tổng quan và job nền đổi đúng.

- [x] **T6: Trang Settings, thẻ module và phần Dùng chung**
  - Acceptance:
    - Lưới 6 thẻ module theo A1: chip, dòng tóm tắt, công tắc, nút "Cài đặt"; thẻ của module tắt có nét đứt.
    - Phần Dùng chung: Agent dùng chung (Assistant), Lưu trữ local, Thư mục logs & MCP, Kênh thông báo, Log dùng chung, Luồng dữ liệu.
    - Thẻ Giao diện chưa làm ở task này.
    - Chữ copy nguyên văn từ design.
  - Verify: test `settings.view` cho thẻ module và cho việc chia thông số; test liệt kê mọi khoá cài đặt thuộc phần Dùng chung.
  - Files: `apps/web/src/pages/settings/settings.view.ts` kèm test, `SettingsContent.tsx`, `SettingsPage.tsx`
  - Scope: M

- [x] **T7: Thông tin bộ tiêu chí Grade và "Mở file tiêu chí"**
  - Acceptance:
    - `GET /api/grade/criteria-file` trả đường dẫn file, danh sách bậc và cờ "đang dùng nội dung mẫu".
    - `POST /api/grade/criteria-file/open` mở file qua `SystemBridge` (thêm `openPath`).
    - Chế độ demo và chế độ offline không mở gì.
  - Verify: test route với `SystemBridge` giả.
  - Files: `apps/server/src/modules/grade/grade.routes.ts`, `grade.criteria.ts`, `apps/server/src/system/system.ts`, test của grade, `packages/shared/src/grade.ts`
  - Scope: M

- [x] **T8: Popup cài đặt của module**
  - Acceptance:
    - `ModuleSettingsDialog` theo A2, các nhóm theo bảng trong spec:
      - Agent & phase: Plugin AIDD theo team
      - Grade roles: bộ tiêu chí
    - Đóng bằng "Xong", X hoặc Esc; focus trở về nút đã mở.
    - Mọi khoá `on`, `models`, `efforts`, `logs` của trang cũ có đúng một control, ở trang hoặc trong popup.
  - Verify: test component (mở, đóng, Esc, focus); test liệt kê đủ khoá.
  - Files: `apps/web/src/components/ModuleSettingsDialog.tsx` (mới) kèm test, `settings.view.ts`, `SettingsContent.tsx`, `SettingsPage.tsx`
  - Scope: M

- [x] **T9: E2E cho modules**
  - Acceptance:
    - Ảnh chụp toàn trang ở demo cho A1, A2 (popup Grade roles mở) và A3 (Grade roles và Lịch họp tắt), lưu vào `test-results/`.
    - Trên dữ liệu thật: tắt Grade roles thì tab biến mất, tải lại vẫn tắt, tab thứ hai thấy trong 1 giây, `/grade` chuyển về `/`.
    - Sửa `settings.spec.ts` theo bố cục mới.
  - Verify: `npm run build && npm run test:e2e`
  - Files: `e2e/settings.spec.ts`, `e2e/modules.spec.ts` (mới)
  - Scope: S

### Checkpoint B (sau T6–T9)

- [x] Đủ định nghĩa "xong". Đối chiếu các tiêu chí 1–8 của `SPEC-modules.md`. Commit. Gửi ảnh chụp cho bạn xem trước khi sang theme.

## Phase 2: `chibi-theme`

- [x] **T10: Cài đặt `appearance` và nút đổi theme**
  - Acceptance:
    - Thêm nhóm `appearance.theme`, mặc định `'default'`.
    - Nút "Giao diện: Mặc định / Chibi" ở cuối menu và thẻ "Giao diện" ở phần Dùng chung (hai ô xem trước).
    - `data-theme` trên `<html>` đổi ngay khi chọn.
    - Link Google Fonts thêm Baloo 2 và Nunito.
  - Verify: test shared cho schema; test component cho việc đổi `data-theme`.
  - Files: `packages/shared/src/settings.ts` kèm test, `apps/web/src/app/AppLayout.tsx`, `apps/web/index.html`, `settings.view.ts`, `SettingsContent.tsx`
  - Scope: M

- [x] **T11: `css()` chuyển giá trị thành biến CSS**
  - Acceptance:
    - Màu hex, `rgba(...)`, `font-family` và `border-radius` thành `var(--dc-…, <giá trị gốc>)`, kể cả khi nằm trong `box-shadow`, `linear-gradient` hay `border`.
    - Theme mặc định trông y như trước.
  - Verify:
    - Unit test cho từng dạng giá trị.
    - Chụp ảnh e2e mọi trang trước khi sửa (lưu làm mốc), sau khi sửa so từng điểm ảnh: không lệch.
  - Files: `apps/web/src/lib/css.ts`, `apps/web/src/lib/css.test.ts`, `e2e/theme-baseline.spec.ts` (mới)
  - Scope: S (ít file, rủi ro cao)

- [x] **T12: Bảng màu Chibi và kiểm tương phản** (làm khác kế hoạch: vài màu chính viết tay, còn lại theo một quy tắc trong `chibi-theme.ts`; mỗi biến `css()` gặp tự có quy tắc, nên không cần test "màu thiếu"; tương phản được kiểm trên mọi màu sáng trong mã nguồn)
  - Acceptance:
    - `theme-chibi.css` có giá trị thay thế cho mọi màu, font và bo góc mà `css()` gặp, kèm `global.css` (keyframes, thanh cuộn).
    - Không cặp màu chữ/nền nào dưới 4.5:1.
  - Verify:
    - Test gom mọi màu gặp khi chạy e2e ở Chibi: màu nào thiếu trong bảng thì fail.
    - Script tính tương phản cho bảng.
  - Files: `apps/web/src/styles/theme-chibi.css` (mới), `apps/web/src/styles/global.css`, `scripts/check-theme-contrast.mjs` (mới), một spec e2e
  - Scope: M

### Checkpoint C (sau T10–T12)

- [x] Đủ định nghĩa "xong". Mở mọi trang ở Chibi, không còn mảng tối sót lại. Chụp ảnh gửi bạn.

- [x] **T13: Component `Chibi`**
  - Acceptance:
    - Chép đúng `Chibi.dc.html`: 8 vai, 6 trạng thái, tư thế `stand`/`type`/`draw`, `tired`, chuyển động theo trạng thái.
    - Bật `prefers-reduced-motion` thì không có phần tử animation.
    - Có `role="img"` và nhãn tiếng Việt.
  - Verify:
    - Unit test cho `chibi-parts.ts` (lớp theo vai và trạng thái).
    - Test component cho nhãn và cho reduced motion.
  - Files: `apps/web/src/components/chibi/Chibi.tsx`, `chibi-parts.ts`, kèm test
  - Scope: M

- [x] **T14: `ChibiScene`, 4 cảnh code, plan, write, test**
  - Acceptance:
    - Cảnh code có biến thể mệt: cốc cà phê và đồng hồ ghi thời gian đã chạy.
    - Reduced motion thì cảnh đứng yên.
  - Verify: test component từng cảnh: nhãn, có hay không phần tử mệt.
  - Files: `apps/web/src/components/chibi/ChibiScene.tsx`, `scenes-a.tsx`, kèm test
  - Scope: M

- [x] **T15: `ChibiScene`, 4 cảnh grade, sort, breakdown, design**
  - Acceptance: đúng B4.
  - Verify: test component từng cảnh.
  - Files: `apps/web/src/components/chibi/scenes-b.tsx`, test
  - Scope: S

### Checkpoint D (sau T13–T15)

- [x] Đủ định nghĩa "xong". Trang xem thử nội bộ (chỉ ở `npm run dev`) hiện đủ bảng nhân vật B3 và các cảnh B4 để đối chiếu với canvas.

- [x] **T16: Gắn nhân vật vào Settings và Tổng quan**
  - Acceptance:
    - Ở Chibi:
      - thẻ module có agent riêng hiện nhân vật (module tắt thì `sleep`)
      - popup và Agent dùng chung hiện nhân vật của agent
      - "Phase đang chạy" trên Tổng quan hiện nhân vật nhỏ `working`
    - Theme mặc định không đổi.
  - Verify: test view model, `chibi` có hoặc không theo theme.
  - Files: `settings.view.ts`, `SettingsContent.tsx`, `overview.view.ts`, `OverviewContent.tsx`, kèm test
  - Scope: M

- [x] **T17: Gắn nhân vật vào Agent & phase**
  - Acceptance:
    - Mỗi phase hiện nhân vật theo trạng thái; phase đang chạy hiện cảnh của vai.
    - Chạy quá 90 phút thì mệt.
    - Khối "Cần bạn" hiện nhân vật `waiting` hoặc `error`.
  - Verify: test view model: ánh xạ trạng thái và cảnh; mốc 90 phút với đồng hồ giả (89, 90, 91 phút).
  - Files: `apps/web/src/pages/agents/agents.view.ts` kèm test, `AgentsContent.tsx`
  - Scope: M

- [x] **T17b: Nhân vật trên màn Jira**
  - Acceptance: ở Chibi, mỗi ô của pipeline phase trên `/jira` và tab Agent của panel chi tiết hiện nhân vật nhỏ theo vai và trạng thái (đang chạy, quá 90 phút thì mệt), như Agent & phase.
  - Verify: test `jira.view` cho nhân vật theo theme.
  - Files: `apps/web/src/pages/jira/jira.view.ts` kèm test, `JiraContent.tsx`
  - Scope: S

- [x] **T18: E2E cho chibi-theme**
  - Acceptance:
    - Ảnh chụp toàn trang ở Chibi cho Tổng quan, Agent & phase, Module & cài đặt (demo).
    - Theme còn nguyên sau khi tải lại.
    - Reduced motion: không có `animate`/`animateTransform` trong DOM.
    - Ảnh mốc của theme mặc định (T11) vẫn khớp.
  - Verify: `npm run build && npm run test:e2e`
  - Files: `e2e/chibi-theme.spec.ts` (mới)
  - Scope: S

### Checkpoint E (sau T16–T18)

- [x] Đủ định nghĩa "xong". Đối chiếu tiêu chí 1–7 của `SPEC-chibi-theme.md`.
- [x] Đổi `Status:` của hai spec thành `implemented`, cập nhật `spec/SPEC-settings.md`, thêm hai dòng vào mục "Xong" của `tasks/todo.md`.

## Ghi chú: những chỗ làm khác kế hoạch

- **Làm trong worktree riêng:** đợt này làm trên branch `feat/modules-chibi`, trong worktree `.claude/worktrees/modules-chibi`, vì một session khác cùng sửa thư mục chính. Màn Jira của session đó (`feat/jira-board`) đã được merge vào branch này.
- **Ảnh mốc theme mặc định (T11):** chỉ so một lần, trước và sau khi sửa `css()`, với cả 6 trang, không lệch điểm ảnh nào. Bộ ảnh mốc không được giữ trong repo, vì mỗi lần đổi design sẽ phải chụp lại.
- **Bảng màu Chibi (T12):** dùng quy tắc tính màu thay cho bảng thay thế viết tay (xem T12).
- **Nhân vật trên Tổng quan:** dữ liệu phase ở đây không có vai, nên vai được đọc từ tên agent ("PROJ-142 · Develop"). Không có biến thể mệt, vì Tổng quan không có giờ bắt đầu của phase.
- **Màn Jira:** mốc mệt tính theo `durationMs` của phase đang chạy.
- **Trang xem thử `/dev/chibi`:** chỉ có khi chạy `npm run dev`, dùng để so với `Cast.dc.html` và `Effects.dc.html`.

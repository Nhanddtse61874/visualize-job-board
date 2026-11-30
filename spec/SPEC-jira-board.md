# Spec: Dev Cockpit · `jira-board` — màn hình Jira riêng — V1

Status: implemented (30/11/2026)

## Objective

Hiện tại design không có màn hình Jira: mục "Jira" ở menu chỉ cuộn tới khung "Task Jira của tôi" trên Tổng quan (`Main.dc.html#jira-title`). Vì vậy bấm "Jira" ra y hệt Tổng quan, kể cả "Phase đang chạy" của các agent không dính tới ticket nào (Assistant, Planner…).

Người dùng muốn một màn hình chỉ dành cho Jira, nhìn được trực quan (yêu cầu 30/11/2026):

1. Bảng theo trạng thái, có bộ lọc.
2. Cây ticket → sub-task, mỗi ticket có pipeline phase của agent. Chỉ agent làm ticket, không có agent riêng của dashboard.
3. Biểu đồ tổng quan.
4. Dòng thời gian theo hạn.
5. Bấm một ticket thì mở panel chi tiết bên phải.
6. Phạm vi chọn bằng bộ lọc: "Của tôi" hoặc "Cả project".

## Design

Vẽ trên canvas trước (`Mz7iYZZtUjng7uvjyzZEjG`), artboard mới `Jira.dc.html`, cùng phong cách với `Main.dc.html` và `Agents.dc.html`. Dữ liệu mẫu tiếp nối dữ liệu của `Main.dc.html` (PROJ-138…PROJ-154, agent Design / Develop / QA) và có thêm vài ticket của đồng đội cho phạm vi "Cả project". Sau khi bạn duyệt canvas, bản sao vào `design/prototype/Jira.dc.html` là task đầu tiên của kế hoạch.

## Phạm vi chức năng

### Điều hướng

- Mục "Jira" ở menu mở route mới `/jira` thay cho `/#jira-title`. Điểm lệch số 29 trong `capability-map.md` (Jira sáng khi URL là `/#jira-title`) được thay bằng: "Jira" sáng ở `/jira`.
- Khung "Task Jira của tôi" trên Tổng quan giữ nguyên, thêm liên kết "Mở Jira →" ở tiêu đề khung, giống "Mở Agent & phase →".
- Theo `SPEC-modules.md`: khi module `jira` tắt, mục Jira và route `/jira` bị ẩn.

### Thanh lọc (áp dụng cho cả trang)

- **Phạm vi:** "Của tôi" (mặc định) · "Cả project" · danh sách người được giao (khi ở "Cả project").
- **Lọc:** loại (Story / Task / Bug / Sub-task), ưu tiên (Cao / TB / Thấp), trạng thái agent (Chưa chạy, Đang chạy, Chờ bạn, Lỗi, Xong, Bạn làm), hạn (Quá hạn, Hôm nay, 7 ngày tới, Chưa có hạn).
- **Tìm** theo mã hoặc tiêu đề.
- Bộ lọc nằm trên URL (`/jira?scope=project&type=Bug…`), nên tải lại trang hay chia sẻ link vẫn giữ.

### 1. Biểu đồ tổng quan (đầu trang)

- Chỉ số: ticket đang mở, sub-task, quá hạn, đến hạn hôm nay, đang có agent chạy, chờ bạn, lỗi.
- Ticket theo trạng thái Jira (thanh ngang chia theo nhóm To Do / Đang làm / Xong).
- Ticket theo ưu tiên.
- Trạng thái agent trên ticket đang mở.
- Ticket xong theo ngày trong 14 ngày gần nhất (theo ngày resolved).

Mọi biểu đồ tính trên danh sách đã lọc.

### 2. Bảng

- Cột theo trạng thái Jira như khung ở Tổng quan, rộng cả trang, cùng thẻ ticket (ưu tiên, loại, trạng thái agent, sub-task, nút "Giao cho agent" / "Giao lại cho agent" / "Giao review cho agent").
- Cột "Xong" chỉ hiện ticket xong trong 14 ngày.

### 3. Cây ticket + pipeline agent

- Mỗi dòng là một ticket cha, mở/gập được để hiện sub-task. Ticket không có cha và không có con là một dòng đơn.
- Bên phải mỗi dòng là pipeline phase của lần chạy agent gần nhất cho ticket đó: các ô theo thứ tự phase (Team Lead, Design, Develop, QA, hoặc một ô "Claude Code" cho session giao từ "Giao cho agent"). Mỗi ô có màu trạng thái, thời lượng, chi phí ước tính. Bấm một ô thì mở panel chi tiết ở tab Agent.
- Chỉ lấy lần chạy có mã ticket (`AgentRun.type` không thuộc Grade / Log / Plan / Assist).

### 4. Dòng thời gian theo hạn

- Trục ngày từ 7 ngày trước tới 14 ngày tới, có vạch "Hôm nay".
- Mỗi ticket có hạn là một điểm trên trục, màu theo trạng thái agent. Quá hạn mà chưa xong thì tô đỏ.
- Bên dưới là danh sách "Chưa có hạn" (số lượng và các mã).

### 5. Panel chi tiết

- Mở bên phải khi bấm một ticket ở bất kỳ phần nào. Esc hoặc nút X đóng panel, focus trở về chỗ vừa bấm. Ticket đang mở nằm trên URL (`&ticket=PROJ-142`).
- **Thông tin:** mã, loại, ưu tiên, trạng thái, người được giao, hạn, sprint, ticket cha, link "Mở trong Jira".
- **Mô tả:** đọc khi mở panel (công cụ `getJiraIssue` của Atlassian MCP), hiện dạng văn bản thuần, cắt ở 4.000 ký tự. Lưu tạm 10 phút.
- **Sub-task:** danh sách kèm trạng thái agent.
- **Agent:** mọi lần chạy của ticket, mới nhất trước. Mỗi phase có trạng thái, model, thời lượng, token, chi phí và nút "Mở session" (dùng `POST /api/sessions/:id/open` có sẵn).
- **Hành động:** "Giao cho agent" / "Giao lại cho agent", mở hộp thoại `assign` có sẵn.

## Dữ liệu và API

- **`jira` mở rộng** (`SPEC-jira.md` sẽ được cập nhật):
  - Thêm trường `assignee` (tên hiển thị, có thể null) và `created` vào `JiraIssue`.
  - Đọc thêm ticket xong trong 14 ngày (`resolved >= -14d`). Tổng quan vẫn chỉ hiện ticket xong trong hôm nay, nên khung Jira và chỉ số ở Tổng quan không đổi.
  - "Cả project": project lấy từ `.env`, biến `JIRA_PROJECT_URLS` (một hoặc nhiều link project, cách nhau bằng dấu phẩy, ví dụ `https://acme.atlassian.net/jira/software/projects/KAN/boards/1`). Server tách mã project từ link (`/projects/<KEY>/` hoặc `/browse/<KEY>-…`); mã phải khớp `[A-Z][A-Z0-9]+`. Câu JQL: `project in (<mã>) AND (statusCategory != Done OR resolved >= -14d)`, tối đa 200 ticket. Chỉ đọc khi trang Jira đang ở phạm vi "Cả project", nhớ 2 phút. Chưa cấu hình thì nút "Cả project" mờ, kèm dòng "Thêm JIRA_PROJECT_URLS vào .env".
  - `GET /api/jira/issues/:key/description` → mô tả. Key phải khớp dạng `[A-Z][A-Z0-9_]*-\d+`.
- **Màn hình:** `GET /api/jira-board?scope=mine|project` trả ticket đã ghép trạng thái agent và lần chạy của từng ticket. Phần lọc còn lại làm ở trình duyệt.
- **Trạng thái agent khi chưa có lần chạy** (giống Tổng quan): ticket xong → "Xong"; sub-task của bạn → "Bạn làm"; sub-task khác → "Chưa chạy"; còn lại → "Chưa chạy agent". Phase xong mà bàn giao đang chờ bạn hiện là "Chờ bạn"; phase bị bỏ qua hiện như chưa tới.
- **Cột của bảng và biểu đồ trạng thái:** mỗi trạng thái Jira một cột, xếp theo nhóm To Do → Đang làm → Xong (design vẽ 4 cột mẫu).
- **Realtime:** tải lại khi có `jira.changed` hoặc `agent-runs.changed`.
- **Demo:** seed từ dữ liệu mẫu của `Jira.dc.html`. Không gọi Atlassian; mô tả lấy từ seed.

## Cấu trúc code

- `apps/server/src/modules/jira-board/` — `jira-board.service.ts` (ghép `jira` với `agent-runs`), `jira-board.routes.ts`, `jira-board.demo.ts`, test bên cạnh.
- `apps/server/src/modules/jira/` — mở rộng source và service như trên.
- `packages/shared/src/jira-board.ts` — kiểu dữ liệu và schema zod.
- `apps/web/src/pages/jira/` — `JiraContent.tsx`, `jira.view.ts`, `JiraPage.tsx`, theo các bước "Porting a screen" trong `CLAUDE.md`.

## Testing

- **Unit (server):** ghép ticket với lần chạy (bỏ GRADE/LOG/PLAN/ASSIST), phạm vi mine/project, ticket xong 14 ngày không lọt vào Tổng quan, key sai dạng bị từ chối, mô tả bị cắt, chế độ demo không gọi ra ngoài.
- **Unit (web):** `buildJiraView` cho từng bộ lọc, dữ liệu biểu đồ, bucket hạn, cây ticket, panel.
- **E2E:** demo (ảnh chụp toàn trang vào `test-results/jira-demo.png`, lọc, mở/đóng panel bằng chuột và Esc, "Giao lại cho agent" từ panel); dữ liệu thật trống (mỗi phần một dòng trạng thái trống).

## Boundaries

- **Luôn:** đúng canvas đã duyệt; chữ trên màn hình bằng tiếng Việt; dữ liệu từ Atlassian coi là không tin cậy (chỉ đọc trường đã biết, kiểm tra key trước khi đưa vào JQL); không gửi token ra API, log hay realtime.
- **Hỏi trước:** thêm thư viện vẽ biểu đồ (mặc định vẽ bằng SVG/CSS như các màn khác); đổi câu JQL "Của tôi" hiện có.
- **Không bao giờ:** ghi gì vào Jira (V1 chỉ đọc); gọi Atlassian trong test.

## Success Criteria

1. Bấm "Jira" ở menu mở `/jira`. Trang không có "Phase đang chạy" của Assistant / Planner / Scribe / Supervisor.
2. Đổi "Của tôi" ↔ "Cả project", bộ lọc và ô tìm thì biểu đồ, bảng, cây và dòng thời gian cùng đổi theo; URL giữ bộ lọc khi tải lại.
3. Mỗi ticket có lần chạy hiện pipeline phase đúng trạng thái, thời lượng và chi phí như ở Agent & phase.
4. Panel chi tiết hiện mô tả lấy từ Jira, sub-task, các lần chạy agent; "Mở session" và "Giao lại cho agent" chạy được.
5. Khung Jira và chỉ số trên Tổng quan không đổi sau khi đọc thêm ticket xong 14 ngày.
6. Chế độ demo giống canvas đã duyệt.
7. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` sạch.

## Out of Scope (Deferred)

- Đổi trạng thái, giao người, bình luận trên Jira từ dashboard: cần quyền ghi và xác nhận, để V2.
- Burndown sprint: cách đọc sprint đang là phỏng đoán (`SPEC-jira.md`).
- Nhiều site Jira cùng lúc.
- Bình luận và tệp đính kèm trong panel.

## Quyết định (30/11/2026)

1. Project của "Cả project" đến từ cấu hình môi trường (`JIRA_PROJECT_URLS`), không suy ra từ ticket của bạn.
2. Ticket đã xong được giữ 14 ngày.
3. Làm ngay, song song với `modules` (session khác). Trước khi sửa file chung (menu, Tổng quan, `capability-map.md`), đọc lại bản mới nhất.

## Open Questions

1. Link project thật để điền `JIRA_PROJECT_URLS` vào `.env` của bạn (bạn gửi sau; không cần cho design và code).

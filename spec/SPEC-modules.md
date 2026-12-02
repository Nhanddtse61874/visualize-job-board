# Spec Delta: Dev Cockpit · `modules` — mỗi tab lớn là một module

Status: implemented (30/11/2026)

Design: canvas "Dev Cockpit · Module hóa & theme Chibi", hàng A (A1 Module & cài đặt, A2 Popup Grade roles, A3 Đã tắt Grade roles và Lịch họp), duyệt 30/11/2026. Bản sao vào `design/prototype/` là task đầu tiên của kế hoạch.

## Objective

Màn hình Module & cài đặt đang dồn mọi thông số vào một trang dài (`spec/SPEC-settings.md`), và các tính năng lớn như Grade roles không bật/tắt được. Người dùng muốn:

- Bật/tắt từng tab lớn. Tắt thì tab biến khỏi menu cho gọn.
- Trang cài đặt gọn lại: mỗi module là một thẻ có mô tả, công tắc và nút "Cài đặt". Bấm nút thì mở popup chứa thông số riêng của module đó.

## Current Behavior

- `Settings.on` chỉ có toggle của nguồn dữ liệu, agent và thông báo (`packages/shared/src/settings.ts`). Không có toggle cho tab.
- Menu trái luôn hiện đủ 7 mục (`apps/web/src/app/nav-items.tsx`).
- Trang Module & cài đặt có 7 mục liền nhau: Luồng dữ liệu, Lưu trữ local, Log theo mục, Plugin AIDD theo team, Agent của dashboard, Nguồn dữ liệu, Thông báo.

## New Behavior

### Danh sách module

| Module id | Tên trên màn hình | Tab / phần bị ẩn khi tắt | Job nền dừng khi tắt | Popup "Cài đặt" chứa |
|---|---|---|---|---|
| `agents` | Agent & phase | Tab Agent & phase (cả số phase đang chạy cạnh tên); trên Tổng quan: "Phase đang chạy", "Dòng thời gian hôm nay" | Theo dõi transcript session (`SessionsBackground`), làm mới lần chạy | Plugin AIDD theo team (thêm team, quét lại, mở session); nguồn: Claude Code hooks, đọc transcript session, Plugin AIDD; log "Lần chạy agent"; thông báo: phase xong, AIDD chờ xác nhận, phase lỗi |
| `tasks` | Việc cá nhân | Tab Việc cá nhân; trên Tổng quan: "Việc cá nhân" | — | Agent Planner; log Plan, Ghi chú |
| `grade` | Grade roles | Tab Grade roles | — | Agent Supervisor; bộ tiêu chí (trình sửa bậc, track, mục, topic, yêu cầu; trạng thái "nội dung mẫu"), template báo cáo; log "Đánh giá grade" |
| `jira` | Jira | Mục Jira trên menu và màn `/jira` (`SPEC-jira-board.md`); trên Tổng quan: "Task Jira" kèm "Mở Jira →"; dòng Jira ở chân trang | Polling Jira, nhắc ticket đến hạn | Nguồn Jira; thông báo "Ticket đến hạn" |
| `git` | PR & CI | Trên Tổng quan: "PR & CI"; dòng PR ở chân trang | Polling PR | Nguồn PR & CI; thông báo "PR chờ review / CI lỗi" |
| `meetings` | Lịch họp | Tab Lịch họp | Đồng bộ lịch Outlook, nhắc họp, nhắc tải transcript | Agent Scribe; nguồn: Lịch Teams / Outlook, Transcript Teams; log Họp, Sharing, 1on1; thông báo: họp sắp bắt đầu, cần tải transcript tay |

Tổng quan và Module & cài đặt luôn bật, không có công tắc.

### Màn hình Module & cài đặt

1. **Module:** lưới 6 thẻ theo design A1. Mỗi thẻ có biểu tượng, tên, chip "Đang bật"/"Đang tắt", mô tả, một dòng tóm tắt, công tắc và nút "Cài đặt". Thẻ của module đang tắt có viền nét đứt, dòng tóm tắt đổi thành "Ẩn khỏi menu · job nền dừng · dữ liệu giữ nguyên".
2. **Dùng chung:** Giao diện (thuộc `chibi-theme`; spec này chỉ để chỗ), Agent dùng chung (Assistant), Lưu trữ local, Thư mục logs & MCP, Kênh thông báo (Desktop, Âm thanh), Log dùng chung (Hoạt động công cụ), Luồng dữ liệu.
3. **Luồng dữ liệu:** giữ nguyên sơ đồ của design cũ, đặt cuối trang. Node của module đang tắt hiện nét đứt.
4. **Popup cài đặt** (design A2): công tắc module kèm ghi chú, rồi các nhóm Agent của module, nhóm riêng (bộ tiêu chí, plugin theo team), Nguồn dữ liệu, Log của module, Thông báo. Nhóm nào không có thì không hiện. Thay đổi lưu ngay như hiện nay. Nút "Xong" hoặc nút X đóng popup. Phím Esc cũng đóng, và focus trở về nút "Cài đặt" đã mở popup.
5. Mọi thông số đang có trên trang cũ vẫn chỉnh được, chỉ chuyển chỗ. Không thông số nào bị bỏ.

### Menu trái

- Mục của module đang tắt bị ẩn.
- Khi có module tắt, cuối menu hiện dòng "N module đang tắt: …. Bật lại ở Module & cài đặt." (design A3).
- Mở URL của module đang tắt thì chuyển về Tổng quan.

### Server

- `Settings` thêm nhóm `modules: Record<ModuleId, boolean>`, mặc định tất cả `true`, lưu và vá như các nhóm khác; sự kiện `settings.changed` mang theo nhóm này.
- Mỗi job nền thuộc một module chỉ chạy khi module bật. Tắt thì dừng ngay, bật thì chạy lại ngay, không cần khởi động lại server.
- Thông báo thuộc module đang tắt không được gửi.
- API đọc của module đang tắt vẫn trả dữ liệu. Trợ lý AI, MCP server và "Giao cho agent" vẫn dùng được dữ liệu đã có.
- Chế độ demo: mọi module bật, giống design.

## Success Criteria

1. Tắt Grade roles: tab biến khỏi menu ngay, tab thứ hai cũng thấy trong vòng 1 giây, còn nguyên sau khi tải lại trang. Bật lại thì dữ liệu Grade còn đủ.
2. Tắt Jira: menu không còn mục Jira, Tổng quan không còn khung "Task Jira" (cả mục tương ứng trong "Đi tới mục"), poller Jira không chạy (kiểm bằng nguồn giả đếm số lần gọi).
3. Tắt Lịch họp hoặc PR & CI dừng đúng job nền của module đó, các module khác vẫn chạy.
4. Mở `/grade` khi Grade roles tắt thì chuyển về `/`.
5. Mỗi thông số của trang cũ chỉnh được ở đúng một chỗ trên trang mới, và vẫn đổi được giá trị như trước.
6. Popup mở bằng nút "Cài đặt", đóng bằng "Xong", X hoặc Esc, focus trở về nút đã mở.
7. Chế độ demo hiện đúng design A1. A2 và A3 được kiểm trên dữ liệu demo bằng e2e (mở popup Grade roles, tắt Grade roles và Lịch họp), có ảnh chụp toàn trang trong `test-results/`.
8. Những gì không đổi: số liệu, chữ và hành vi bên trong từng tab; định dạng dữ liệu đã lưu (thiếu nhóm `modules` thì coi như tất cả bật).

## Boundaries (thay đổi so với spec gốc)

- **Luôn làm:** chữ trên màn hình copy nguyên từ design; mọi thay đổi cài đặt đi qua `PATCH /api/settings` như hiện nay.
- **Hỏi trước:** xoá hoặc đổi tên khoá cài đặt đang có (`on.*`, `models.*`, `efforts.*`, `logs.*`).
- **Không làm:** xoá dữ liệu khi tắt module; trả lỗi ở API đọc của module đang tắt.

## Out of Scope (Deferred)

- Cài module từ bên ngoài (plugin): chưa có nhu cầu.
- Tách mã nguồn thành gói riêng cho từng module: refactor nội bộ, làm sau nếu cần.
- Bật/tắt Tổng quan hoặc từng khung trên Tổng quan một cách riêng lẻ.

## Quyết định (30/11/2026)

1. Jira và PR & CI giữ cả hai công tắc: công tắc module (ẩn và dừng mọi thứ) và công tắc nguồn trong popup (chỉ ngắt kết nối, như hiện nay).
2. Tắt Agent & phase cũng ẩn "Phase đang chạy" và "Dòng thời gian hôm nay" trên Tổng quan.

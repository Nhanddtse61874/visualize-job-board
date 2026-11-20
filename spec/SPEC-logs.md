# Spec: Dev Cockpit · `logs` — V1

Thư mục logs là nơi chứa evidence cho Grade, log họp, plan đã duyệt và ghi chú. Module này không có màn hình riêng; các màn hình Grade, Lịch họp, Việc cá nhân, Tổng quan dùng nó.

## Phạm vi chức năng

- **Cấu trúc:** `inbox/` và 8 thư mục mục log (`meeting`, `sharing`, `1on1`, `plan`, `note`, `agent`, `tool`, `grade`), theo vị trí đang cài ở Module & cài đặt.
- **Quy tắc tên:** `<mục>_<mô tả>_yyyymmdd.md`, kèm `_summary` cho bản tóm tắt. Ghi lại cùng tên trong cùng ngày thì thay file cũ.
- **Inbox:** nhận file thả vào (tay hoặc tải lên), trùng tên thì thêm hậu tố số; phân loại là chuyển file sang mục theo quy tắc tên, giữ nguyên phần mở rộng.
- **Đọc, liệt kê, tìm:** liệt kê theo mục và khoảng ngày; tìm không phân biệt hoa thường và dấu tiếng Việt.
- **Thời gian giữ:** mỗi ngày xóa log cũ hơn mức "Giữ" của mục. "2 kỳ" giữ kỳ hiện tại và kỳ liền trước. File không có ngày trong tên thì không xóa.
- **Xuất `.md`:** lưu file vào thư mục xuất.
- **Realtime:** thả file vào inbox thì các màn hình thấy ngay.

## Quyết định

- Kỳ đánh giá là nửa năm tài chính: `FY2026_1st` = 04/2026–09/2026, `FY2026_2nd` = 10/2026–03/2027.
- Tên file nhận từ ngoài luôn bị từ chối nếu chứa dấu phân cách thư mục, để không đọc/ghi ra ngoài thư mục logs.
- Số log của một mục không tính file `_summary`.
- Chế độ demo giữ log trong bộ nhớ và cộng thêm số lượng của design.

## Success Criteria

1. Ghi log họp tạo đúng `meeting_<mô tả>_yyyymmdd.md` và `_summary.md`.
2. Tên file có `..` hoặc dấu `/`, `\` bị từ chối với mã 400.
3. Tìm "chot dung redis" ra dòng "Chốt dùng Redis…".
4. Với ngày 20/11/2026: "6 tháng" giữ từ 20/05/2026, "1 năm" từ 20/11/2025, "2 kỳ" từ 01/04/2026.
5. Đổi thư mục của một mục ở Cài đặt thì module đọc/ghi ở thư mục mới.

## Out of Scope (Deferred)

- Phân loại inbox bằng AI và tóm tắt log: module `own-agents` (Scribe, Assistant).

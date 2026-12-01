# Spec: Dev Cockpit · `settings` — V1

Màn hình "Module & cài đặt" (`design/prototype/Settings.dc.html`) chạy trên dữ liệu thật.

## Objective

Người dùng bật/tắt từng nguồn dữ liệu, agent và thông báo; xem dữ liệu local nằm ở đâu và đổi thư mục; khai báo team và plugin AIDD của team.

## Bố cục từ 30/11/2026

Trang không còn xếp 7 mục liền nhau. Theo `SPEC-modules.md`, đầu trang là 6 thẻ module, mỗi thẻ có popup cài đặt riêng. Bên dưới là phần "Dùng chung": Giao diện (`SPEC-chibi-theme.md`), Agent dùng chung (Assistant), Lưu trữ local, Thư mục logs & MCP, Kênh thông báo, Log dùng chung (Hoạt động công cụ), Luồng dữ liệu.

Mọi thông số trong bảng dưới vẫn chỉnh được như trước, chỉ đổi chỗ:

- Team và plugin AIDD, Supervisor, Scribe, Planner, các nguồn và thông báo thuộc một module, log của module: nằm trong popup của module đó.
- Những gì không thuộc module nào: ở phần "Dùng chung".

## Phạm vi chức năng

| Mục trên màn hình | Dữ liệu | Hành động |
|---|---|---|
| Luồng dữ liệu | 8 nguồn, 8 đầu ra từ cài đặt bật/tắt | Bấm node để bật/tắt |
| Lưu trữ local | Đường dẫn thật, dung lượng database, số file, số repo | "Đổi thư mục" mở popup "Chọn thư mục" ngay trong trang: ổ đĩa, thư mục con, gõ hoặc dán đường dẫn, tạo thư mục mới |
| Log theo mục | 8 mục log, thư mục thật của từng mục | Tự động, kèm _summary, thời gian giữ, "Đổi thư mục" |
| Plugin AIDD theo team | Team và agent đọc từ thư mục plugin | "+ Thêm team" chọn thư mục plugin trong cùng popup; "Quét lại plugin"; "Mở session để chỉnh" mở `claude` trong thư mục plugin |
| Agent của dashboard | 4 agent | Model, effort, bật/tắt |
| Nguồn dữ liệu | 9 nguồn | Bật/tắt; nguồn chưa cấu hình hiện "Chưa cấu hình", nguồn lỗi hiện "Lỗi kết nối" |
| Thông báo | 7 quy tắc, 2 kênh | Bật/tắt |

## Quyết định

- **Đổi thư mục:** chọn trong popup của trang (KAN-19). Server chỉ trả tên thư mục con, không trả file; đường dẫn trình duyệt gửi lên phải là đường dẫn đầy đủ trên ổ đĩa của máy (không UNC, không tương đối) và thư mục phải có thật. Không dùng hộp thoại của Windows: nó mở phía sau trình duyệt và giữ request tới khi đóng, bấm nhiều lần làm hết kết nối của trình duyệt.
- **Chuyển dữ liệu khi đổi thư mục:** file được chuyển sang thư mục mới, không ghi đè file đã có. Database được sao chép bằng `VACUUM INTO` rồi dùng tiếp ngay, vị trí mới ghi vào `location.json`.
- **Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ.**
- **Tên team** lấy từ tên plugin: `aidd-game` → "Team Game". Agent đọc từ `agents/*.md` (frontmatter `name`, `model`, `description`).
- **Trạng thái kết nối:** mỗi nguồn tự báo vào một sổ chung; nguồn chưa báo thì hiện nhãn của design.
- **Chỉ nhận yêu cầu từ máy này:** server từ chối yêu cầu có `Origin` hoặc `Host` không phải của chính dashboard (xem `SPEC-foundation.md`, mục Server), để trang web khác không gọi được vào `127.0.0.1`.
- **Chế độ demo:** database nằm trong bộ nhớ, không tạo gì trên đĩa, hiện đúng số liệu của design; các hành động đổi thư mục, thêm team, mở session không làm gì; popup chọn thư mục hiện cây thư mục mẫu của design, tạo thư mục không làm gì.

## Success Criteria

1. Chế độ demo hiện đủ 7 mục với số liệu của design, trừ các điểm lệch đã duyệt trong capability map.
2. Bật/tắt một module đổi cả sơ đồ lẫn danh sách, còn nguyên sau khi tải lại trang, và tab thứ hai thấy trong vòng 1 giây.
3. Đổi thư mục logs chuyển file sang thư mục mới; đổi thư mục database giữ nguyên dữ liệu và server tìm lại được sau khi khởi động lại.
4. Thêm team từ một thư mục plugin hiện đúng danh sách agent; quét lại cập nhật sau khi sửa plugin.
5. Yêu cầu từ `Origin` khác bị từ chối 403.
6. "Đổi thư mục" và "+ Thêm team" luôn mở popup trong trang; bấm nhiều lần không gửi request nào cho tới khi chọn, và dashboard không bị treo.

## Out of Scope (Deferred)

- `repos` và mô tả `flow` của team: chờ plugin AIDD thật (module `agent-runs`).
- Nội dung thư mục logs, phân loại inbox: module `logs`.

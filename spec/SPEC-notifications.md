# Spec: Dev Cockpit · `notifications` — V1

Bảy quy tắc thông báo và hai kênh (Desktop, Âm thanh) của màn hình Module & cài đặt, cùng chuông ở Tổng quan.

## Phạm vi chức năng

- **Quy tắc:** một sự kiện chỉ thành thông báo khi quy tắc của nó đang bật. Quy tắc tắt thì không ghi gì.
- **Chuông trong app:** danh sách thông báo mới nhất và số chưa đọc; bấm chuông đánh dấu đã đọc hết.
- **Kênh Desktop:** thông báo của Windows, hiện cả khi tab trình duyệt đang đóng (server gửi, không phải trình duyệt).
- **Kênh Âm thanh:** phát âm thanh hệ thống khi có thông báo.
- **Không báo lặp:** cùng một việc (vd một cuộc họp) chỉ báo một lần.

## Quy tắc đã nối

| Quy tắc | Khi nào báo |
|---|---|
| PR chờ review / CI lỗi | PR mới chuyển sang chờ bạn review; CI của PR mới chuyển sang lỗi. Những gì đã có sẵn lúc server khởi động thì không báo. |
| Ticket đến hạn | Mỗi ngày một lần, từ 9:00: mỗi ticket của bạn đến hạn hôm nay và chưa xong. |

Các quy tắc còn lại được nối khi module nguồn của chúng xong: họp sắp bắt đầu và cần tải transcript tay (`meetings`); phase hoàn thành (hoặc xong và chờ bạn duyệt: "Agent xong, chờ bạn duyệt"), chờ xác nhận, lỗi (`agent-runs`).

## Quyết định

- Thông báo Windows hiện dưới tên "Windows PowerShell", vì toast cần một ứng dụng đã đăng ký với Windows và app này không có bộ cài.
- Kênh hỏng (không hiện được toast) không làm hỏng việc đã gây ra thông báo.
- Design không định nghĩa bấm chuông làm gì; chọn nghĩa nhỏ nhất: đánh dấu đã đọc hết.
- Chỉ giữ 200 thông báo gần nhất.

## Đã kiểm chứng và chưa kiểm chứng

- **Đã chạy thật:** gửi một thông báo Windows, lệnh chạy không lỗi.
- **Chưa chạy thật:** kênh Âm thanh (chỉ test bằng bản giả để không phát tiếng khi đang làm).

# Spec: Dev Cockpit · `pr-ci` — V1

Danh sách PR và trạng thái CI cho mục "PR & CI" của Tổng quan.

## Phạm vi chức năng

- **Nguồn:** GitHub CLI (`gh`) với đăng nhập sẵn có trên máy; không cần token trong `.env`.
- **PR được lấy:** PR đang chờ bạn review, PR mở của chính bạn (agent mở PR dưới tài khoản của bạn), và PR của bạn đã merge trong 7 ngày gần nhất.
- **Trạng thái CI:** gộp mọi check của PR thành một trong bốn: pass, đang chạy, lỗi, chưa chạy.
- **Trạng thái review:** chờ bạn review, nháp, chưa review, đã merge.
- **Đồng bộ:** 5 phút một lần khi "PR & CI" đang bật; `POST /api/prs/refresh` để đọc lại ngay.
- **Lưu tạm:** danh sách gần nhất được lưu, nên màn hình có dữ liệu giữa hai lần đồng bộ và sau khi khởi động lại.

## Quyết định

- `gh` được gọi với danh sách tham số, không qua shell.
- Ticket Jira của PR lấy từ tiêu đề hoặc tên nhánh (dạng `PROJ-142`).
- Khi `gh` chưa cài hoặc chưa đăng nhập, nguồn "PR & CI" ở Cài đặt hiện "Chưa cấu hình" kèm lý do; danh sách cũ được giữ.
- Dòng mô tả dưới tiêu đề: PR chờ review ghi "<ticket> · của <tác giả>"; PR của bạn ghi "<ticket> · <nhánh>"; PR đã merge ghi "<ticket> · merge dd/MM". Phần "session … · Develop" sẽ có khi module `agent-runs` nối PR với lần chạy.

## Success Criteria

1. Một PR có check lỗi hiện "CI lỗi" dù các check khác pass.
2. Tắt "PR & CI" thì không còn lệnh `gh` nào được gọi.
3. `gh` chưa đăng nhập: không lỗi server, nguồn báo "Chưa cấu hình".
4. Chế độ demo hiện đúng 5 PR của design.

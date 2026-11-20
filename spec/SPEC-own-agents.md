# Spec: Dev Cockpit · `own-agents` — V1

Bốn agent của dashboard (Supervisor, Scribe, Planner, Assistant) và sổ ghi mỗi lần chạy. Module này không có màn hình riêng; Grade, Lịch họp, Việc cá nhân, Tổng quan gọi nó, và màn hình Agent & phase liệt kê các lần chạy.

## Phạm vi chức năng

- **Chạy một việc trên một agent:** dùng model và effort đang chọn ở Module & cài đặt; agent đang tắt thì từ chối và không ghi lần chạy.
- **Kết quả có cấu trúc:** mỗi việc khai báo dạng kết quả (zod); Claude phải trả JSON đúng dạng, sai dạng thì lần chạy bị đánh dấu lỗi.
- **Sổ lần chạy:** loại (GRADE, LOG, PLAN, ASSIST), tiêu đề, trạng thái, model, thời lượng, token, chi phí, % context, session, sản phẩm và kết quả cuối. `GET /api/own-runs` trả danh sách, mới nhất trước.
- **Lần chạy dở dang:** khi server khởi động lại, lần chạy còn "đang chạy" bị đánh dấu lỗi.

## Quyết định

- **Gọi Claude qua Claude Agent SDK**, chạy bằng đăng nhập Claude Code sẵn có trên máy. Dashboard không đọc và không lưu API key. Đã gọi thử thật một lần với Haiku 5.5: trả đúng JSON, chi phí khoảng $0.0005.
- **Cô lập:** phiên của agent không nạp settings, hooks, plugin hay MCP server của người dùng.
- **Quyền của agent:** mặc định không có công cụ nào. Việc cần đọc log thì được ba công cụ chỉ đọc (Read, Glob, Grep) trong đúng một thư mục; không có công cụ ghi, chạy lệnh hay truy cập mạng. Transcript và log là dữ liệu không tin cậy, nên giới hạn này chặn việc nội dung của chúng điều khiển agent làm việc khác.
- **Model:** Fable 5.2 → `claude-fable-5-2`, Opus 5.5 → `claude-opus-5-5`, Sonnet 5.5 → `claude-sonnet-5-5`, Haiku 5.5 → `claude-haiku-5-5`.
- **Chế độ demo:** không gọi Claude; mỗi module đăng ký câu trả lời mẫu của design cho từng việc.

## Success Criteria

1. Một việc chạy xong tạo một lần chạy "done" với model, effort, token, chi phí đúng.
2. Đổi model ở Cài đặt thì lần chạy kế tiếp dùng model mới.
3. Agent tắt: từ chối, không có lần chạy nào được ghi, Claude không bị gọi.
4. Claude lỗi hoặc trả sai dạng: lần chạy "failed" kèm lý do.
5. Chế độ demo liệt kê đúng 5 lần chạy của design.

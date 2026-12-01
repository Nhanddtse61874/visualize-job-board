# Spec: Dev Cockpit · `own-agents` — V1

Bốn agent của dashboard (Supervisor, Scribe, Planner, Assistant) và sổ ghi mỗi lần chạy. Module này không có màn hình riêng; Grade, Lịch họp, Việc cá nhân, Tổng quan gọi nó, và màn hình Agent & phase liệt kê các lần chạy.

## Phạm vi chức năng

- **Chạy một việc trên một agent:** dùng model và effort đang chọn ở Module & cài đặt; agent đang tắt thì từ chối và không ghi lần chạy.
- **Kết quả có cấu trúc:** mỗi việc khai báo dạng kết quả (zod); Claude phải trả JSON đúng dạng, sai dạng thì lần chạy bị đánh dấu lỗi.
- **Sổ lần chạy:** loại (GRADE, LOG, PLAN, ASSIST), tiêu đề, trạng thái, model, thời lượng, token, chi phí, % context, session, sản phẩm và kết quả cuối. `GET /api/own-runs` trả danh sách, mới nhất trước.
- **Lần chạy dở dang:** khi server khởi động lại, lần chạy còn "đang chạy" bị đánh dấu lỗi.
- **Dùng lại session** (bạn yêu cầu 22/11/2026): một việc có thể tiếp tục session Claude của lần trước cùng khóa thay vì mở session mới, nên agent nhớ những gì đã trao đổi. Session mới được mở khi context đã dùng chạm ngưỡng (300k token, hoặc 70% cửa sổ của model nếu cửa sổ nhỏ hơn), khi đổi model, hoặc khi sang ngày mới (nếu việc yêu cầu). Session cũ không tiếp tục được (file đã bị xóa, thư mục log đã dời) thì trả lời lại trong một session mới, lần chạy cũ giữ nguyên.
  - **Trợ lý AI (chat):** một session cho mỗi ngày, và mọi câu trả lời của session đó cộng vào một lần chạy, nên Agent & phase có một dòng ASSIST cho mỗi session thay vì mỗi câu hỏi. Tiêu đề lần chạy là câu hỏi đầu tiên.
  - **Planner:** mỗi task một session (không theo ngày), nên Planner nhớ các đề xuất trước của task đó; mỗi đề xuất vẫn là một lần chạy PLAN như design.
  - Gợi ý buổi sáng, Scribe, Supervisor và các việc nhỏ của Assistant vẫn mở session mới mỗi lần.

## Quyết định

- **Gọi Claude qua Claude Agent SDK**, chạy bằng đăng nhập Claude Code sẵn có trên máy. Dashboard không đọc và không lưu API key. Đã gọi thử thật một lần với Haiku 5.5: trả đúng JSON, chi phí khoảng $0.0005.
- **Hạn chờ (KAN-31):** mỗi lần gọi Claude có `AbortController` và hai hạn: 10 phút không có tin nhắn nào từ SDK (mỗi tin nhắn, kể cả sự kiện streaming từng phần nhờ `includePartialMessages`, đặt lại đồng hồ, nên một lượt sinh dài hay một lần nén context không bị cắt; `INACTIVITY_TIMEOUT_MS`) và 2 giờ tổng cộng (`MAX_REQUEST_MS`), nên một lần đánh giá Grade dài nhưng vẫn đang làm việc (mẫu 19 phút) không bị cắt, còn agent treo thì không giữ lần chạy mở hàng giờ. Hết hạn thì agent bị dừng và lần chạy lỗi "Agent không phản hồi trong 10 phút" hoặc "Agent chạy quá 2 giờ nên bị dừng", nên cờ "đang chạy" luôn được nhả. Lỗi hết hạn (`LlmTimeoutError`) không được chạy lại trong session mới (chỉ lỗi "không tiếp tục được session" mới chạy lại). Session Claude Code thật của người dùng (nhắn cho agent ở Agent & phase) không bị giới hạn.
- **Đề xuất đang chờ (KAN-29):** lần chạy của Planner (và của Supervisor khi có đề xuất điểm) ở trạng thái `waiting` / "Chờ bạn" cho tới khi đề xuất được áp dụng, bỏ, thay bằng lần chạy mới hoặc xử lý hết, rồi "Hoàn tất".
- **Cô lập:** phiên của agent không nạp settings, hooks, plugin hay MCP server của người dùng.
- **Quyền của agent:** mặc định không có công cụ nào. Việc cần đọc log thì được ba công cụ chỉ đọc (Read, Glob, Grep) trong đúng một thư mục; không có công cụ ghi, chạy lệnh hay truy cập mạng. Transcript và log là dữ liệu không tin cậy, nên giới hạn này chặn việc nội dung của chúng điều khiển agent làm việc khác.
- **Model mặc định:** Supervisor Opus 5.5 (đổi từ Fable 5.2 theo yêu cầu của bạn, 22/11/2026), Scribe Haiku 5.5, Planner Sonnet 5.5, Assistant Haiku 5.5. Một việc có thể dùng model và effort riêng cho lần đó ("Giao cho agent").
- **Model:** Fable 5.2 → `claude-fable-5-2`, Opus 5.5 → `claude-opus-5-5`, Sonnet 5.5 → `claude-sonnet-5-5`, Haiku 5.5 → `claude-haiku-5-5`.
- **Chế độ demo:** không gọi Claude; mỗi module đăng ký câu trả lời mẫu của design cho từng việc.

## Success Criteria

1. Một việc chạy xong tạo một lần chạy "done" với model, effort, token, chi phí đúng.
2. Đổi model ở Cài đặt thì lần chạy kế tiếp dùng model mới.
3. Agent tắt: từ chối, không có lần chạy nào được ghi, Claude không bị gọi.
4. Claude lỗi hoặc trả sai dạng: lần chạy "failed" kèm lý do.
5. Chế độ demo liệt kê đúng 5 lần chạy của design.
6. Hai câu hỏi chat trong cùng ngày dùng một session và một lần chạy; sang ngày mới, chạm ngưỡng context hoặc đổi model thì mở session mới.

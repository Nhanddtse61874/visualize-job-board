# Spec: Dev Cockpit · `tasks-plan` — V1

Màn hình "Việc cá nhân & Plan" (`design/prototype/Tasks.dc.html`) chạy trên dữ liệu thật, lưu trong SQLite. Agent Planner đọc nhật ký hằng ngày và đề xuất thay đổi cho plan; người dùng duyệt từng dòng.

## Phạm vi chức năng

- **Group và task:** tạo group (tên, loại Department / Mission / Cá nhân / Khác), thêm task vào group. Mỗi group 4 task một trang; ô "Sắp xếp" chung: "Cần làm trước" (mặc định: chưa xong theo hạn gần nhất, không hạn sau, đã xong cuối) / "Thứ tự thêm"; group mở ở trang có task đang chọn.
- **Việc đơn** (task chưa có plan): trạng thái, ghi chú, checklist; tạo plan từ template Purpose-driven hoặc Problem-driven. Template không đổi sau khi tạo.
- **Plan:** 4 mục khung của template, vòng PDCA (đổi trạng thái, sửa, xóa, thêm mục), chu kỳ, pha, hạn, tiến độ, phiên bản. Mỗi thay đổi là một phiên bản trong lịch sử. "Hoàn tác" chỉ áp dụng cho phiên bản mới nhất, và bản hoàn tác không hoàn tác được nữa.
- **Nhật ký hằng ngày:** gửi nhật ký thì lưu ngay, rồi Planner chạy nền và trả về một đề xuất. Màn hình nhận đề xuất qua kênh realtime.
- **Đề xuất:** chọn / bỏ chọn từng dòng, sửa nội dung và pha, thêm dòng, bỏ dòng, dòng chuyển pha, cảnh báo khi plan đã đổi sau lúc đề xuất ("Làm mới đề xuất"), "Bỏ đề xuất", áp dụng. "Mở chu kỳ mới" tạo đề xuất từ các mục Act chưa xong, không gọi agent.
- **File plan:** mỗi phiên bản mới ghi plan dạng markdown vào mục log `plan` (`plan_<mô tả>_yyyymmdd.md`) khi mục này đang bật "Tự động". Đề xuất còn chờ thì lần chạy của Planner "Chờ bạn" (END "Chờ bạn duyệt"); duyệt thì lần chạy ghi thêm tên file và "Bạn đã duyệt · plan vN", bỏ đề xuất thì "Bạn đã bỏ đề xuất", cả hai đều "Hoàn tất".
- **Xuất `.md`:** xem bản markdown, "Sao chép" vào clipboard, "Tải về máy (.md)" lưu vào thư mục xuất và tải về qua trình duyệt.
- **Lọc theo ngày và phân trang** cho nhật ký (3 mục một trang) và lịch sử phiên bản (4 mục một trang), sắp xếp "Mới nhất trước" (mặc định) / "Cũ nhất trước"; tạo phiên bản hay áp dụng đề xuất thì mở trang có mục mới nhất. "7 ngày", "Tháng này", "Kỳ này" tính từ ngày hiện tại.
- **Cho module khác:** `listTasks()`, `getPlan(taskId)` (cho MCP server), `todoList()`, `counts()` (cho Tổng quan).

## Quyết định

- **Planner chạy nền:** yêu cầu gửi nhật ký trả lời ngay với trạng thái "đang đọc nhật ký…"; khi Planner xong, server phát sự kiện `tasks.changed`. Mỗi bảng dữ liệu mang số `rev` tăng dần để màn hình bỏ qua câu trả lời đến sau một sự kiện mới hơn.
- **Planner tắt hoặc lỗi:** nhật ký vẫn được lưu và hiện trong danh sách, không kèm khung "PLANNER · BẠN ĐÃ DUYỆT". Màn hình quay về "sẵn sàng" như design; lần chạy lỗi nằm ở trang Agent & phase.
- **Nhật ký đang chờ duyệt** chưa hiện trong danh sách (giống design: nhật ký chỉ xuất hiện sau khi áp dụng). Bỏ đề xuất thì nhật ký hiện ra, không kèm thay đổi.
- **Mỗi task một đề xuất**, lưu trong database; sửa dòng được lưu ngay nên còn nguyên sau khi tải lại trang. Design chỉ giữ một đề xuất cho cả màn hình vì nó không có nơi lưu.
- **Mục khung còn trống:** design ghi "nhập nhật ký để session đề xuất nội dung", nên Planner được phép đề xuất nội dung cho mục khung đang trống. Dòng này dùng đúng kiểu dòng "Cập nhật" có sẵn; hoàn tác trả lại cả nội dung khung.
- **Hoàn tác** trả lại PDCA, pha, chu kỳ và nội dung khung. Nhật ký đã ghi không bị xóa, như design.
- **Ghi file plan ở mọi phiên bản**, không chỉ khi duyệt đề xuất, để file luôn khớp với plan. Tên file lấy từ tiêu đề task; hai task trùng tiêu đề được thêm hậu tố số.
- **Task được chọn khi mở màn hình** là task thay đổi gần nhất.
- **Planner không có công cụ nào:** nó chỉ nhận plan và nhật ký dưới dạng JSON, và câu trả lời phải đúng dạng đã khai báo.
- **Model của session** lấy từ Module & cài đặt (design ghi cứng "Sonnet 5.5").
- **Chế độ demo:** dữ liệu mẫu của design; "Gửi cho session" trả về đúng đề xuất mà design tạo ra.

## Success Criteria

1. Chế độ demo hiện 3 group, 7 task, plan v14 của "Giảm thời gian vào lobby dưới 1 giây" với khung, PDCA, 2 nhật ký và 4 phiên bản như design.
2. Tạo group, thêm task, đổi trạng thái, ghi chú, checklist: còn nguyên sau khi tải lại trang và sau khi khởi động lại server.
3. Thêm, sửa, đổi trạng thái, xóa mục PDCA: mỗi lần tăng một phiên bản với nhãn của design; hoàn tác trả lại plan và ghi "Hoàn tác vN".
4. Gửi nhật ký: yêu cầu trả lời ngay; đề xuất xuất hiện mà không tải lại trang; áp dụng tạo một phiên bản, một mục nhật ký "PLANNER · BẠN ĐÃ DUYỆT" và file `plan_<mô tả>_yyyymmdd.md`.
5. Sửa plan khi đang có đề xuất thì hiện cảnh báo "Plan đã thay đổi (vA → vB)"; "Làm mới đề xuất" cho đề xuất mới trên bản mới nhất.
6. Tắt Planner hoặc Planner lỗi: nhật ký vẫn được lưu, không có đề xuất, Claude không bị gọi khi Planner tắt.
7. Tab thứ hai thấy thay đổi trong vòng 2 giây.

## Out of Scope (Deferred)

- Sửa hạn của task và nội dung khung bằng tay: design không có chỗ nhập. API nhận `due` để module khác dùng.
- Xóa, đổi tên, kéo thả sắp xếp lại group và task bằng tay: design không có.
- "Chat trong session →" chỉ dẫn sang màn hình Agent & phase; trò chuyện với session thuộc module `sessions`.
- Danh sách việc cá nhân trên Tổng quan và công cụ `list_tasks`, `get_plan` của MCP server: module `overview`, `mcp-server`.

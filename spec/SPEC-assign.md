# Spec: Dev Cockpit · `assign` — V1

"Giao cho agent": từ một ticket Jira hoặc một PR ở Tổng quan, chỉnh model cho lần đó và bắt đầu một session Claude. Design: `design/prototype/Assign.dc.html`, và các nút trên thẻ Jira, dòng PR trong `Main.dc.html`.

## Phạm vi chức năng

- **Mở từ đâu:**
  - Thẻ Jira chưa có agent nào chạy: nút "Giao cho agent". Thẻ bạn đang review ("Review PR …"): nút "Giao review cho agent".
  - Thẻ Jira có agent dừng vì lỗi: nút "Giao lại cho agent", mở cùng hộp thoại; session mới cùng mã ticket nên gộp vào dòng cũ ở Agent & phase. Thêm vào canvas ngày 30/11/2026.
  - Dòng PR chờ review hoặc chưa review: "Review bằng agent". Dòng PR có CI lỗi: "Sửa CI bằng agent".
- **Hộp thoại điền sẵn** (`GET /api/assign/draft?source=jira|pr&ref=…`): việc, loại việc, repo, branch, hướng dẫn, và mốc "Sau <cuộc họp> · HH:mm" lấy từ cuộc họp đang diễn ra hoặc sắp tới trong hôm nay.
- **Ai nhận việc:** một danh sách, không chia nhóm.
  - **Claude Code · đọc và ghi repo:** mở một session Claude Code trong một repo của Workspace AIDD. Session tự biết cách làm theo hướng dẫn và theo plugin, skill đã cài trong Claude Code (ví dụ plugin AIDD của team); dashboard không chọn team, agent hay lệnh của plugin. Được chọn sẵn khi workspace có repo.
  - **Supervisor, Scribe, Planner, Assistant · chỉ đọc** (những agent đang bật).
- **Model và effort:** Claude Code mặc định Opus 5.5 · high; agent của dashboard theo Module & cài đặt. Đổi trong hộp thoại chỉ áp dụng cho lần giao này.
- **Repo:** các repo trong Workspace AIDD; repo của PR được xếp trước.
- **Bắt đầu** (`POST /api/assign`): "Ngay", sau cuộc họp, hoặc giờ tự chọn trong hôm nay. Việc hẹn giờ được lưu và bắt đầu khi tới giờ (kiểm tra mỗi phút), kể cả sau khi server khởi động lại.

## Cách chạy

- **Claude Code:** mở một cửa sổ PowerShell mới trong thư mục repo và chạy `claude --model <model> --effort <effort> --name "<KEY>" "<việc và hướng dẫn>"`. Tin nhắn đầu gồm loại việc, mã và tiêu đề, link tới ticket hoặc PR, branch, rồi hướng dẫn của bạn. Tên session là mã ticket (PR có mã ticket thì dùng mã ticket, không thì `PR #<số>`). Đây là session Claude Code bình thường của bạn: quyền ghi, hook, plugin và skill theo cấu hình Claude Code của bạn, và Claude Code hỏi bạn trước mỗi thao tác ghi theo quyền đó.
- **Agent của dashboard:** chạy nền qua `own-agents`, chỉ đọc thư mục `logs/`, không ghi file, không chạy lệnh. Kết quả hiện trong hội thoại Trợ lý AI và là một lần chạy ở Agent & phase.

## Quyết định

- Repo phải là một repo trong Workspace AIDD; tên repo không bao giờ tự thành đường dẫn, và yêu cầu nêu repo khác bị từ chối. Branch chỉ nhận chữ, số và `. _ / -`.
- Mọi giá trị đưa vào dòng lệnh (model, effort, tên session, hướng dẫn) đi qua biến môi trường, không bao giờ được shell diễn giải. Tên session và tin nhắn đầu chứa tiêu đề từ Jira và GitHub, nên được escape để tới `claude` thành đúng một tham số (PowerShell 5.1 không tự escape dấu `"`), và tin nhắn đầu đứng sau `--` để không phần nào của nó bị đọc thành tùy chọn của `claude`.
- Review PR: hướng dẫn mặc định yêu cầu viết nhận xét nháp và không tự gửi lên GitHub.
- Chế độ demo: hộp thoại dùng dữ liệu và repo mẫu; "Mở session" báo đã mở mà không mở terminal; agent của dashboard trả lời bằng câu mẫu.
- Offline và test: không mở terminal; test truyền bản giả (`agentSessions`).
- Đã bỏ (theo yêu cầu của bạn, 22/11/2026): agent Develop riêng của dashboard; chọn team AIDD, agent của team hay lệnh của plugin trong hộp thoại.

## Khác design

- "Chọn giờ" hiện thêm một ô nhập giờ (design chỉ vẽ nút).
- Khi Workspace AIDD chưa có repo: hộp thoại chọn sẵn một agent chỉ đọc, và chọn Claude Code thì hiện một dòng chỉ sang Module & cài đặt.
- Nút bắt đầu mờ đi khi thiếu hướng dẫn, thiếu repo hoặc chưa chọn giờ; lỗi từ server hiện ngay trên nút.

## Chưa kiểm chứng

- Agent của dashboard nhận việc từ hộp thoại, với Claude thật.
- Việc hẹn giờ, với một session thật.

## Đã chạy thật (27/11/2026)

- Bấm "Mở session Claude Code" cho ticket KAN-4: cửa sổ terminal mở, session tên `KAN-4` chạy trong repo đã chọn.
- Session đó hiện ở Agent & phase (xem dưới) sau khi cài hook.

## Hiển thị ở Agent & phase

Session mở từ đây không phải phase của plugin một team, nên nó hiện thành một lần chạy riêng: nhóm "Cá nhân", một phase "Claude Code" kèm model, trạng thái, token và chi phí lấy từ session. Điều kiện để một session được nhận là tên của nó chứa mã ticket Jira hoặc có dạng `PR #<số>`; chỉ tên branch thì không đủ. Nhiều session cho cùng một ticket gộp thành một lần chạy: session mới nhất là phase, các session trước tính là vòng chạy lại. Session khớp một agent của team (`<KEY> · <agent>`) vẫn thuộc lần chạy của team đó.

## Để sau

- Giao việc từ Việc cá nhân, Lịch họp và "Cần bạn xử lý".
- Danh sách và huỷ các việc đã hẹn giờ.

## Success Criteria

1. Ticket chưa có agent mở hộp thoại với Claude Code được chọn sẵn và repo đầu tiên của workspace.
2. "Mở session Claude Code" mở đúng một session trong đúng repo, với model, effort, tên session và hướng dẫn đã chọn.
3. Đổi model trong hộp thoại không đổi mặc định ở Module & cài đặt.
4. Giao cho agent của dashboard không mở terminal; kết quả hiện ở Trợ lý AI.
5. Việc hẹn giờ không bắt đầu trước giờ, và chỉ bắt đầu một lần.

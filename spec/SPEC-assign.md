# Spec: Dev Cockpit · `assign` — V1

"Giao cho agent": từ một ticket Jira hoặc một PR ở Tổng quan, chọn agent, chỉnh model cho lần đó và bắt đầu một session Claude. Design: `design/prototype/Assign.dc.html`, và các nút trên thẻ Jira, dòng PR trong `Main.dc.html`.

## Phạm vi chức năng

- **Mở từ đâu:**
  - Thẻ Jira chưa có agent nào chạy: nút "Giao cho agent". Thẻ bạn đang review ("Review PR …"): nút "Giao review cho agent".
  - Dòng PR chờ review hoặc chưa review: "Review bằng agent". Dòng PR có CI lỗi: "Sửa CI bằng agent".
- **Hộp thoại điền sẵn** (`GET /api/assign/draft?source=jira|pr&ref=…`): việc, loại việc, agent gợi ý, repo, branch, hướng dẫn, và mốc "Sau <cuộc họp> · HH:mm" lấy từ cuộc họp đang diễn ra hoặc sắp tới trong hôm nay.
- **Hai nhóm agent:**
  - **Team AIDD · đọc và ghi repo:** agent của từng team, lấy từ plugin đã thêm ở Module & cài đặt, theo thứ tự phase. Việc viết code chỉ giao được cho nhóm này. Dashboard không có agent viết code của riêng nó.
  - **Agent của dashboard · chỉ đọc:** Supervisor, Scribe, Planner, Assistant (những agent đang bật).
- **Gợi ý agent:** ticket → Team Lead (bắt đầu luồng của plugin); review PR → agent có tên chứa "review", nếu không có thì Develop; sửa CI → Develop. Team có repo của PR được xếp trước.
- **Plugin không theo khuôn AIDD** (ví dụ `agent-skills`: chỉ có các agent review và audit) vẫn thêm được làm team và giao việc được. Plugin không ghi model cho agent thì hộp thoại gợi ý Sonnet 5.5 và nói rõ đó không phải model của plugin.
- **Model và effort** mặc định theo plugin (agent của team; effort `high`) hoặc theo Module & cài đặt (agent của dashboard). Đổi trong hộp thoại chỉ áp dụng cho lần giao này.
- **Bắt đầu** (`POST /api/assign`): "Ngay", sau cuộc họp, hoặc giờ tự chọn trong hôm nay. Việc hẹn giờ được lưu và bắt đầu khi tới giờ (kiểm tra mỗi phút), kể cả sau khi server khởi động lại.

## Cách chạy

- **Agent của team:** mở một cửa sổ PowerShell mới trong thư mục repo và chạy `claude --agent <plugin>:<tên file agent> --model <model> --effort <effort> --name "<KEY> · <agent>" "<hướng dẫn>"`. Tên session theo quy ước A1 nên session hiện ở Agent & phase, trong lần chạy của ticket đó; PR có mã ticket thì dùng mã ticket làm `<KEY>`. Đây là session Claude Code bình thường của bạn: quyền ghi, hook và plugin theo cấu hình Claude Code của bạn, và Claude Code hỏi bạn trước mỗi thao tác ghi theo quyền đó.
- **Agent của dashboard:** chạy nền qua `own-agents`, chỉ đọc thư mục `logs/`, không ghi file, không chạy lệnh. Kết quả hiện trong hội thoại Trợ lý AI và là một lần chạy ở Agent & phase.

## Quyết định

- Repo phải có trong Workspace AIDD. Team thêm từ plugin không khai báo repo nào (plugin không nói nó dùng cho repo nào), nên mọi repo trong Workspace AIDD đều chọn được; team có khai báo repo thì chỉ repo của team. Yêu cầu nêu repo khác bị từ chối. Branch chỉ nhận chữ, số và `. _ / -`.
- Mọi giá trị đưa vào dòng lệnh (agent, model, tên session, hướng dẫn) đi qua biến môi trường, không bao giờ được shell diễn giải.
- Review PR: hướng dẫn mặc định yêu cầu viết nhận xét nháp và không tự gửi lên GitHub.
- Chế độ demo: hộp thoại dùng team và dữ liệu mẫu; "Mở session" báo đã mở mà không mở terminal; agent của dashboard trả lời bằng câu mẫu.
- Offline và test: không mở terminal; test truyền bản giả (`agentSessions`).

## Khác design

- "Chọn giờ" hiện thêm một ô nhập giờ (design chỉ vẽ nút).
- Khi chưa có team nào: nhóm Team AIDD hiện một dòng chỉ sang Module & cài đặt, và hộp thoại chọn sẵn một agent của dashboard.
- Nút bắt đầu mờ đi khi thiếu hướng dẫn, thiếu repo hoặc chưa chọn giờ; lỗi từ server hiện ngay trên nút.

## Chưa kiểm chứng

- **Đã chạy thật (22/11/2026):** `claude --agent agent-skills:code-reviewer --model … --effort … --name … -p …` trên Claude Code 2.1.327 khởi động đúng agent Code Reviewer của plugin `agent-skills`. Giả định A12 (tên `--agent` là `<plugin>:<tên file agent>`) đúng với plugin này.
- **Chưa chạy thật:** bấm nút trong hộp thoại để mở cửa sổ terminal; A12 với plugin AIDD của team bạn; session đó hiện ở Agent & phase.

## Để sau

- Giao việc từ Việc cá nhân, Lịch họp và "Cần bạn xử lý".
- Danh sách và huỷ các việc đã hẹn giờ.

## Success Criteria

1. Ticket chưa có agent mở hộp thoại với Team Lead của team được chọn sẵn; PR chờ review mở với Develop.
2. Giao cho agent của team mở đúng một session trong đúng repo, với agent, model, effort và tên session đã chọn.
3. Đổi model trong hộp thoại không đổi mặc định ở Module & cài đặt.
4. Giao cho agent của dashboard không mở terminal; kết quả hiện ở Trợ lý AI.
5. Việc hẹn giờ không bắt đầu trước giờ, và chỉ bắt đầu một lần.

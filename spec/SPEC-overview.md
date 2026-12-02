# Spec: Dev Cockpit · `overview` — V1

Màn hình "Tổng quan" (`design/prototype/Main.dc.html`): gom dữ liệu từ các module khác, cộng với Trợ lý AI.

## Phạm vi chức năng

| Mục | Nguồn |
|---|---|
| 5 chỉ số chính | Jira, lịch họp, lần chạy agent, việc cá nhân |
| Phase đang chạy | `agent-runs` |
| Dòng thời gian hôm nay | cuộc họp, sự kiện agent, khối tập trung, hạn chót Jira; vạch "BÂY GIỜ" chạy theo giờ |
| Task Jira của tôi | Jira: một cột cho mỗi trạng thái, ticket lớn gom sub-task (sub-task có ticket cha không nằm trên bảng là một thẻ riêng); trạng thái agent trên từng ticket lấy từ `agent-runs` |
| PR & CI | `pr-ci` |
| Cần bạn xử lý | phase chờ xác nhận bàn giao, phase cuối chờ bạn duyệt kết quả (nút "Xem kết quả"), phase lỗi, cuộc họp bắt đầu trong 30 phút, ticket ưu tiên cao đến hạn hôm nay chưa có agent |
| Việc cá nhân | `tasks-plan`, cùng ghi chú nhanh còn trong inbox |
| Trợ lý AI | agent Assistant |
| Chuông | `notifications` |

Mỗi module cấp dữ liệu qua một giao diện chung (`OverviewSources`); phần nào chưa có module cấp thì để trống. Màn hình tự tải lại khi bất kỳ module nào báo có thay đổi, và mỗi phút một lần.

## Quyết định cho những chỗ design không định nghĩa

- **Ô tìm kiếm:** design chỉ có ô nhập, không có chỗ hiện kết quả. Nhấn Enter gửi câu "Tìm: …" cho Trợ lý AI, kết quả hiện trong khung trợ lý.
- **Nút "Giao việc cho agent":** đưa con trỏ tới ô nhập của trợ lý.
- **Ô "Thêm việc đơn hoặc ghi chú nhanh…":** nội dung bắt đầu bằng "Ghi chú:" hoặc "Ý tưởng:" được lưu thành ghi chú nhanh trong `logs/inbox/`; còn lại thành việc đơn.
- **Ô đánh dấu của việc cá nhân** chỉ để hiển thị, như trong design; đổi trạng thái làm ở màn hình Việc cá nhân.
- **"Xác nhận giao việc":** mở một cửa sổ PowerShell trong repo và chạy `claude` với kế hoạch làm nội dung yêu cầu; nếu có giờ bắt đầu thì đợi tới giờ. Repo phải nằm trong Workspace AIDD.
- **"Sửa kế hoạch":** rút đề xuất và điền sẵn "Sửa kế hoạch cho <ticket>: " vào ô nhập.
- **"Xem ghi chú"** trên dòng thời gian: hiện ghi chú đã chuẩn bị thành một tin của trợ lý, không gọi Claude.
- **Hạn chót trên dòng thời gian:** Jira chỉ có ngày, không có giờ, nên hạn chót đặt ở 18:00.
- **Trạng thái trống:** mỗi mục hiện một dòng chữ.

## Gợi ý buổi sáng

Mỗi ngày một lần, từ 8:00, agent Assistant xem lịch họp, ticket và việc cá nhân trong ngày rồi đề xuất tối đa 3 khối tập trung và các điểm cần nói cho cuộc họp. Kết quả hiện trên dòng thời gian ("Khối tập trung: …", nút "Xem ghi chú") và được ghi thành một lần chạy ASSIST. Ngày không có họp, ticket hay việc cá nhân thì không gọi Claude; lỗi thì không thử lại trong ngày.

## An toàn

- Kế hoạch do model viết nên không bao giờ đi qua shell: nó nằm trong biến môi trường, được escape để tới `claude` thành đúng một tham số, và đứng sau `--` để không phần nào của nó bị đọc thành tùy chọn.
- Trợ lý chỉ có công cụ đọc trong thư mục logs. Dữ liệu ngữ cảnh và nội dung log được đánh dấu là dữ liệu, không phải chỉ dẫn.
- Tên repo, tên nhánh, mã ticket và giờ trong đề xuất giao việc đều bị kiểm tra dạng trước khi dùng.

## Success Criteria

1. Chế độ demo cho ra đúng số liệu, cột Jira, dòng thời gian, mục cần xử lý và đoạn trao đổi với trợ lý của design.
2. Chưa kết nối gì: màn hình hiện đủ các mục, mỗi mục một dòng trạng thái trống.
3. Hỏi trợ lý: câu hỏi hiện ngay, câu trả lời hiện khi Claude xong; trợ lý tắt thì câu trả lời nói rõ lý do.
4. Một đề xuất giao việc chỉ quyết định được một lần.

## Việc cá nhân (đã nối với `tasks-plan`)

- Danh sách gồm: việc đơn (`Hạn dd/MM · <group> · việc đơn`, màu đỏ khi hạn là hôm nay, ngày mai hoặc đã quá), mục checklist của việc đơn (`<task> · checklist n/m`), mục PDCA đang làm của pha hiện tại (`<task> · PDCA <pha>`). Dòng đã xong chỉ hiện trong ngày nó được đánh dấu xong.
- "Thêm việc đơn": việc mới vào group loại "Cá nhân" đầu tiên, nếu không có thì group đầu tiên; chưa có group nào thì tạo group "Việc cá nhân". Design không quy định điểm này.
- Chế độ demo vẫn hiện đúng danh sách cố định của design.

## Agent & phase (đã nối với `agent-runs`)

- "Phase đang chạy": mỗi phase đang chạy, chờ bạn xác nhận hoặc lỗi là một thẻ. Thanh tiến độ = vị trí phase trong lần chạy (phase 2/3 là 66%); phase lỗi là 100%.
- Bảng Jira: ticket có sub-task hiện "Team Lead ✓ · n chờ bạn · n lỗi · n đang chạy"; sub-task hiện phase hiện tại.
- Dòng thời gian: lúc Team Lead rã một ticket thành sub-task trong hôm nay.
- "Cần bạn xử lý": phase chờ xác nhận bàn giao và phase lỗi.
- Icon X ở đầu mỗi mục của "Cần bạn xử lý" là nút "Gỡ khỏi danh sách"; mọi loại mục đều dùng icon X, giữ màu của loại (thêm vào canvas ngày 30/11/2026): `POST /api/overview/attention/dismiss { id }`. Danh sách id đã gỡ lưu trong SQLite (`overview.attention.dismissed`, 500 id mới nhất), giữ qua lần khởi động lại. Id gồm cả thời điểm xảy ra (`error:<run>:<phase>:<lúc dừng>`, `approve:…`, `meet:<id>:<giờ bắt đầu>`, `jira:<key>:<hạn>`), nên cùng phase dừng lại lần nữa sẽ hiện mục mới. Gỡ id không còn trong danh sách → 404.
- "Hoàn thành hôm nay · bởi agent": số ticket có phase cuối xong và đã được chấp nhận trong hôm nay, tính theo ngày được chấp nhận (lúc bạn duyệt hoặc đóng session nếu muộn hơn lúc agent dừng), không phải ngày agent dừng.
- "n bàn giao chờ bạn xác nhận" chỉ đếm bàn giao của AIDD (`OverviewPhase.handoff`); phase chờ bạn duyệt kết quả vẫn là một thẻ "Phase đang chạy" và một mục "Cần bạn xử lý" nhưng không tính vào số này.
- Mục "Xem kết quả" dẫn tới nơi bạn xử lý được: `/agents` cho phase của AIDD và session, `/tasks` cho đề xuất của Planner, `/grade` cho đề xuất điểm của Supervisor.
- Ticket có phase đã xong nhưng phase sau chưa chạy hiện đúng nhãn của Agent & phase ("Design · hoàn tất"), không phải "Chưa chạy agent".

## Lịch họp (đã nối với `meetings`)

- Cuộc họp hôm nay vào chỉ số, dòng thời gian và ngữ cảnh của Trợ lý. Trong 30 phút trước giờ họp, cuộc họp kế tiếp có nút "Tham gia Teams" và một mục ở "Cần bạn xử lý".
- Giờ gửi cho Trợ lý là giờ địa phương.

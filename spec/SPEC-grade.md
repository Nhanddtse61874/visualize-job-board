# Spec: Dev Cockpit · `grade` — V1

Màn hình "Grade roles" (`design/prototype/Grade.dc.html`): thành viên, tiêu chí, điểm, đánh giá của Supervisor kèm evidence, trao đổi với agent, 1on1, radar, kho logs và liên kết giữa các topic.

## Phạm vi chức năng

| Mục | Nguồn |
|---|---|
| Thành viên | SQLite. "Tôi" có chế độ đầy đủ; member khác có chế độ gọn (điểm + 1on1). Thêm member bằng tên, track, level. |
| Tiêu chí (2 tab, topic, level, track, yêu cầu, nguyên tắc chung) | File `<home>/grade-criteria.json` |
| Điểm hiện tại, mục tiêu, cửa sổ level cần đánh giá, note theo topic | SQLite |
| "Chạy đánh giá" | Agent Supervisor đọc thư mục logs, tiêu chí và note; trả trạng thái từng yêu cầu kèm evidence, và điểm đề xuất cho từng topic |
| Đề xuất điểm | Người dùng chấp nhận hoặc bỏ từng topic, hoặc chấp nhận tất cả |
| Trao đổi dưới một yêu cầu | Agent Supervisor, kèm đoạn trao đổi và yêu cầu làm ngữ cảnh |
| 1on1 | Agent Assistant trích từ log 1on1 mới nhất của member; người dùng chọn dòng muốn lưu |
| Kho logs | Số file theo mục và inbox của module `logs`; "Phân loại" dùng agent Assistant |
| Liên kết giữa các topic | Action lấy từ file thật trong thư mục logs; người dùng gắn topic cho từng bước; đường nối, chuỗi, thống kê, topic chưa liên kết được tính từ đó |

Mọi việc của agent chạy nền; màn hình nhận kết quả qua sự kiện `grade.changed`. Mỗi lần chạy hiện ở trang Agent & phase.

## Quyết định cho những chỗ design không định nghĩa

- **Danh sách 1on1:** 2 buổi một trang, lọc ngày, sắp xếp "Mới nhất trước" (mặc định) / "Cũ nhất trước"; chấm sáng luôn ở buổi mới nhất; lưu buổi mới thì mở trang có buổi đó (KAN-25).
- **Tiêu chí là dữ liệu:** lần chạy đầu ghi nội dung mẫu của design ra `grade-criteria.json`; từ đó luôn đọc từ file này. File sai dạng thì dùng lại nội dung mẫu. Dòng "nội dung tiêu chí đang là mẫu" chỉ hiện khi nội dung còn đúng là mẫu. Hai tab cố định (`org`, `prod`); tên, topic, level, track thay được. Danh sách track và level trong form thêm member lấy từ file.
- **Kỳ:** tính từ ngày hiện tại. Kết quả đánh giá, trao đổi và số thứ tự lần chạy tính theo kỳ; điểm, mục tiêu và note không theo kỳ vì design không có chỗ đổi kỳ cho chúng. Tab kỳ của phần liên kết là kỳ hiện tại và kỳ trước.
- **Chưa đánh giá lần nào:** chip ghi "Chưa có lần đánh giá nào"; mọi yêu cầu ở trạng thái "Chưa đạt".
- **Phạm vi một lần đánh giá:** các yêu cầu thuộc level trong cửa sổ đánh giá, ở cả 2 tab. Kết quả của yêu cầu ngoài cửa sổ giữ nguyên từ lần trước.
- **Đề xuất điểm:** chỉ có khi điểm agent đề xuất khác điểm hiện tại; agent có thể không đề xuất. Lần chạy mới thay toàn bộ đề xuất cũ. Agent không bao giờ tự đổi điểm.
- **Kết quả đánh giá** ghi thành `grade_eval_<kỳ>_<member>_yyyymmdd.md` trong mục `grade`.
- **"Yêu cầu agent map evidence này":** chưa có mô tả nào thì trả lời ngay, không gọi agent. Khi map, đoạn trao đổi được ghi nối vào `note_trao-doi-voi-agent_yyyymmdd.md` và file đó thành evidence của yêu cầu. Agent có thể từ chối map khi mô tả không liên quan.
- **Trích 1on1:** lấy log mới nhất của member trong mục `1on1` có tên `1on1_<tên-member>_…` chưa được lưu. Không có log mới thì không làm gì. Ngày của buổi lấy từ tên file.
- **Phân loại inbox:** agent đề xuất mục, mô tả và ngày cho từng file; tên file đích do app đặt theo quy tắc tên. File agent không nhắc tới ở lại inbox.
- **Nguồn tạo action:** tab Plan là file mục `plan`, tab Log là mục `meeting`, `sharing`, `1on1`, tab Note là mục `note`; chỉ liệt kê file văn bản của kỳ đang xem và chưa dùng. File plan được đọc trực tiếp: các mục dưới tiêu đề Plan / Do / Check / Act thành các bước, trích dẫn dạng `<file> › Do › mục 2`. Loại khác do Assistant rút bước kèm trích dẫn; trước khi rút, dòng thông tin ghi "chưa trích bước" thay cho số bước.
- **Trạng thái đang chạy** (design chỉ vẽ cho "Chạy đánh giá"): nút ghi "Đang phân loại…", "Đang trích…"; câu trả lời đang chờ ghi "Đang trả lời…"; action đang rút bước ghi "đang trích bước…".
- **Lỗi của agent** không có chỗ hiện trên màn hình này: màn hình trở về trạng thái trước đó, lần chạy lỗi xem ở trang Agent & phase.
- **Level và track của "Tôi":** mặc định Dev · PE2; design không có nút sửa, nên chỉ đổi được qua API (`PATCH /api/grade/members/me`).
- **"Xuất báo cáo · chưa có template"** là nút chưa có tác dụng, đúng như design.
- **Chế độ demo:** dữ liệu mẫu của design, kể cả các file log mẫu trong bộ nhớ (số file theo mục vẫn đúng như design). Sau "Chạy đánh giá" mục `grade` tăng 1 file, sau khi map evidence mục `note` tăng 1 file, vì hai việc đó ghi file thật.

## An toàn

- Nội dung file log, note của người dùng, đoạn trao đổi và file inbox là dữ liệu không tin cậy: đưa vào prompt trong thẻ dữ liệu riêng (thẻ đóng trong nội dung bị vô hiệu), có giới hạn độ dài, và agent được dặn không làm theo chỉ dẫn nằm trong đó.
- Agent chỉ có công cụ đọc trong thư mục logs (đánh giá, trao đổi) hoặc không có công cụ nào (trích 1on1, phân loại, rút bước).
- Kết quả của agent được kiểm tra lại: sai dạng thì bỏ cả lần chạy; topic và yêu cầu không có trong tiêu chí bị bỏ; evidence chỉ được giữ khi tên file có thật trong thư mục logs; yêu cầu "đạt" mà không còn evidence hợp lệ thì thành "chưa đạt".
- Phân loại inbox chỉ chuyển những file đã được đưa cho agent, mỗi file một lần; tên file đích không lấy nguyên văn từ agent.
- Nguồn tạo action phải nằm trong danh sách app đưa ra; tên file ngoài danh sách bị từ chối.
- Mọi nội dung hiện lên màn hình dưới dạng chữ thuần.

## Success Criteria

1. Chế độ demo cho ra đúng màn hình của design: 3 thành viên, điểm, yêu cầu, evidence, 1on1, số file theo mục, 12 liên kết trong 4 chuỗi.
2. "Chạy đánh giá" ở demo: hiện phiên đang chạy, rồi 3 đề xuất của design; điểm chỉ đổi khi người dùng chấp nhận.
3. Dữ liệu thật: điểm, mục tiêu, cửa sổ, note, member, action và topic của từng bước còn nguyên sau khi tải lại trang và khởi động lại server.
4. Evidence trỏ tới file không có thật không bao giờ hiện lên.
5. Supervisor hoặc Assistant đang tắt: thao tác bị từ chối, không có gì thay đổi.
6. Server dừng giữa chừng: lần đánh giá dở được đánh dấu lỗi, câu trả lời đang chờ được đóng lại, action đang rút bước bị gỡ.

## Còn phải nối / để sau

- Xuất báo cáo (chờ template).
- Đọc plan trực tiếp từ module `tasks-plan` thay vì từ file `.md` trong mục `plan`.
- Sửa level và track của thành viên trên màn hình (design chưa có).
- Hiện lỗi của agent ngay trên màn hình (design chưa có).

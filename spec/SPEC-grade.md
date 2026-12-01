# Spec: Dev Cockpit · `grade` — V1

Màn hình "Grade roles" (`design/prototype/Grade.dc.html`): thành viên, tiêu chí, điểm, đánh giá của Supervisor kèm evidence, trao đổi với agent, 1on1, radar, kho logs và liên kết giữa các topic.

## Phạm vi chức năng

| Mục | Nguồn |
|---|---|
| Thành viên | SQLite. "Tôi" có chế độ đầy đủ; member khác có chế độ gọn (điểm + 1on1). Thêm member bằng tên, track, level. |
| Tiêu chí (2 tab, topic, level, track, yêu cầu, nguyên tắc chung) | SQLite (`grade_config`) · sửa ở popup Cài đặt của Grade roles; bản cũ `<home>/grade-criteria.json` được nhập một lần |
| Điểm hiện tại, mục tiêu, cửa sổ level cần đánh giá, note chung theo topic, note riêng theo yêu cầu | SQLite |
| Template báo cáo, "Xuất báo cáo" | Template lưu ở SQLite (`grade_config`), sửa ở popup Cài đặt của Grade roles; "Xuất báo cáo" điền template bằng dữ liệu của "Tôi" ở kỳ hiện tại và lưu `.md` vào thư mục xuất file |
| Track và level của thành viên | Hai select ở hàng thành viên trên màn Grade |
| "Chạy đánh giá" | Agent Supervisor đọc thư mục logs, tiêu chí và note; trả trạng thái từng yêu cầu kèm evidence, và điểm đề xuất cho từng topic |
| Đề xuất điểm | Người dùng chấp nhận hoặc bỏ từng topic, hoặc chấp nhận tất cả |
| Trao đổi dưới một yêu cầu | Agent Supervisor, kèm đoạn trao đổi và yêu cầu làm ngữ cảnh |
| 1on1 | Agent Assistant trích từ log 1on1 mới nhất của member; người dùng chọn dòng muốn lưu |
| Kho logs | Số file theo mục và inbox của module `logs`; "Phân loại" dùng agent Assistant |
| Liên kết giữa các topic | Action lấy từ file thật trong thư mục logs; người dùng gắn topic cho từng bước; đường nối, chuỗi, thống kê, topic chưa liên kết được tính từ đó |

Mọi việc của agent chạy nền; màn hình nhận kết quả qua sự kiện `grade.changed`. Mỗi lần chạy hiện ở trang Agent & phase.

## Quyết định cho những chỗ design không định nghĩa

- **Danh sách 1on1:** 2 buổi một trang, lọc ngày, sắp xếp "Mới nhất trước" (mặc định) / "Cũ nhất trước"; chấm sáng luôn ở buổi mới nhất; lưu buổi mới thì mở trang có buổi đó (KAN-25).
- **Tiêu chí là dữ liệu (KAN-22):** bắt đầu bằng nội dung mẫu của design, lưu trong SQLite và sửa ở khối "Bộ tiêu chí" của popup Cài đặt Grade roles: bậc, track, 2 mục (tên, bậc có tiêu chí, nguyên tắc chung), topic (tên, mô tả), yêu cầu theo từng bậc. Lần khởi động đầu sau khi nâng cấp, nếu DB chưa có tiêu chí mà `<home>/grade-criteria.json` hợp lệ thì nhập file đó một lần; file được để nguyên, không đọc và không ghi nữa; cài mới không tạo file; demo chỉ trong bộ nhớ. Dòng "nội dung tiêu chí đang là mẫu" chỉ hiện khi bản đã lưu còn đúng là mẫu.
- **Lưu bộ tiêu chí giữ dữ liệu theo khoá:** trình sửa làm việc trên bản nháp ("Lưu bộ tiêu chí", "Huỷ thay đổi"; bản nháp còn khi đóng popup). Mỗi bậc, track giữ tên lúc tải (`from`), mỗi topic giữ id, mỗi yêu cầu giữ khoá lúc tải (`origKey` = `<topic>|<bậc>|<số thứ tự>`); yêu cầu thêm mới không có `origKey`. Server ánh xạ theo các khoá này, không so câu chữ: đổi tên bậc, track, topic, sửa chữ hay đổi thứ tự một yêu cầu giữ điểm, note, kết quả đánh giá, trao đổi; yêu cầu hoặc topic bị xoá thì dữ liệu của nó bị xoá; yêu cầu mới thì trống. Thông báo "Lưu sẽ bỏ …" liệt kê đúng những gì có khoá cũ mà không còn trong bản lưu. Mỗi lần lưu tiêu chí tăng `criteriaRev`; bản nháp mang `revision` của trạng thái nó được tạo từ và server từ chối (409, "Bộ tiêu chí vừa được sửa ở nơi khác — tải lại rồi sửa tiếp") một lần lưu chồng lên bản mới hơn; trình sửa hiện thông báo kèm nút "Tải lại bộ tiêu chí", và một bản nháp đã lệch bản lưu thì bị bỏ ngay. Dữ liệu mồ côi sẵn có (từ những lần sửa file trước: khoá yêu cầu và id topic không có trong bộ tiêu chí đang lưu) bị xoá trước khi ánh xạ, trong cùng giao dịch của mỗi lần lưu, và một lần khi nhập file cũ, nên không bao giờ rơi vào một yêu cầu hay topic nhận khoá đó sau này. Id topic mới sinh từ số lớn nhất cũ + 1, không trùng id cũ.
- **Giới hạn và định dạng** kiểm ở `criteriaEditProblems` (cả trình sửa lẫn server), thông báo tiếng Việt: tên bậc, track, mục, topic tối đa 200 ký tự và một dòng; mô tả topic và mỗi yêu cầu tối đa 600; nguyên tắc chung 4000; tối đa 12 yêu cầu mỗi bậc, 40 topic mỗi mục. Body sai dạng bị từ chối với "Bộ tiêu chí gửi lên không đúng dạng". Một member đang ở bậc hoặc track mà bộ tiêu chí đã không còn thì không chặn việc lưu (chỉ chặn bỏ bậc, track đang có và đang được dùng); màn Grade hiện giá trị đó, tắt chọn, ghi "(không còn trong bộ tiêu chí)", để chọn lại giá trị hợp lệ. Cảnh báo "Lưu sẽ bỏ …" chỉ đếm và liệt kê (tối đa 5) topic, yêu cầu đang có dữ liệu ở bất kỳ kỳ nào: kết quả, trao đổi, note của yêu cầu; điểm, note chung, đề xuất, bước đã gắn của topic. Server báo những khoá đó trong `criteriaUsage` của trạng thái; lần lưu mang theo phần mất mà người dùng đã thấy (`accepted`), và server tính lại phần mất thật ngay trong lần lưu: khác với những gì đã thấy thì từ chối (409, "Dữ liệu sẽ bị bỏ khác với cảnh báo bạn đã xem …"), trình sửa đọc lại dữ liệu và hiện cảnh báo đúng để người dùng lưu lần nữa.
- **Lưu bộ tiêu chí bị từ chối (400)** khi đang chạy đánh giá, khi có câu trả lời trao đổi đang chờ, khi bỏ bậc hoặc track mà một member đang dùng (đổi tên thì được: member đi theo tên mới), và khi vi phạm các quy tắc kiểm tra (tên trống, trùng, chứa `|`, mục không có bậc hoặc topic, hơn 12 yêu cầu ở một bậc). Lưu xong, đề xuất điểm của topic đã bị xoá không còn và lần chạy chờ chúng được đóng.
- **Note riêng theo yêu cầu (KAN-23):** mỗi yêu cầu có thể có một note (nhiều dòng, mỗi dòng một ý), lưu kèm người viết (`me` hoặc `agent`), không theo kỳ, xoá hết chữ thì xoá dòng. Note theo topic giữ nguyên và gọi là "note chung". Sau mỗi "Chạy đánh giá" Supervisor trả thêm `note` cho từng yêu cầu: các ý của note chung và note riêng có liên quan, viết lại gọn, không thêm ý mới. Server chỉ ghi vào yêu cầu nằm trong cửa sổ đánh giá, và chỉ khi note của yêu cầu đang trống hoặc do agent viết (note do người dùng viết, kể cả gõ trong lúc agent chạy, không bao giờ bị ghi đè). Chỉ note do người dùng viết được đưa vào `<user_notes>`; note agent đã map không bị đưa lại như lời người dùng. Không có `note` trong câu trả lời thì giữ note agent cũ; mảng rỗng thì xoá note agent cũ. Note chung có sẵn không được chuyển đổi lúc nâng cấp: lần "Chạy đánh giá" kế tiếp sẽ map nó. File `grade_eval_*.md` ghi thêm `- Note chung:` và `  - Note:`.
- **Template báo cáo:** biến viết `{ten_bien}` (một cặp ngoặc nhọn; `ky`, `khoang_thoi_gian`, `ngay_xuat`, `thanh_vien`, `track`, `level`, `lan_danh_gia`, `bang_diem`, `chi_tiet`); biến lạ không bị chặn, popup cảnh báo và khi xuất giữ nguyên chữ. Tự lưu sau 400 ms. "Xuất báo cáo" khi có template lưu `grade_report_<kỳ>_<member>_yyyymmdd.md` vào thư mục xuất file (đổi ở Lưu trữ local) rồi ghi "Đã xuất <đường dẫn>" cạnh nút; chưa có template thì nút mở `/settings?open=grade`. Thư mục kết quả đánh giá vẫn là "Log của module · Đánh giá grade". Demo trả đường dẫn hiển thị mà không ghi file.
- **Track và level của thành viên:** đổi bằng hai select ở hàng thành viên (`PATCH /api/grade/members/:id`).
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
- **Chế độ demo:** dữ liệu mẫu của design, kể cả các file log mẫu trong bộ nhớ (số file theo mục vẫn đúng như design). Sau "Chạy đánh giá" mục `grade` tăng 1 file, sau khi map evidence mục `note` tăng 1 file, vì hai việc đó ghi file thật.

## An toàn

- Nội dung file log, note của người dùng, đoạn trao đổi và file inbox là dữ liệu không tin cậy: đưa vào prompt trong thẻ dữ liệu riêng (thẻ đóng trong nội dung bị vô hiệu), có giới hạn độ dài, và agent được dặn không làm theo chỉ dẫn nằm trong đó.
- Agent chỉ có công cụ đọc trong thư mục logs (đánh giá, trao đổi) hoặc không có công cụ nào (trích 1on1, phân loại, rút bước).
- Kết quả của agent được kiểm tra lại: sai dạng thì bỏ cả lần chạy; topic và yêu cầu không có trong tiêu chí bị bỏ; evidence chỉ được giữ khi tên file có thật trong thư mục logs; yêu cầu "đạt" mà không còn evidence hợp lệ thì thành "chưa đạt".
- Phân loại inbox chỉ chuyển những file đã được đưa cho agent, mỗi file một lần; tên file đích không lấy nguyên văn từ agent.
- Nguồn tạo action phải nằm trong danh sách app đưa ra; tên file ngoài danh sách bị từ chối.
- Note theo yêu cầu cũng là dữ liệu không tin cậy trong `<user_notes>`; note do agent map hiện dưới dạng chữ thuần.
- Mọi nội dung hiện lên màn hình dưới dạng chữ thuần.

## Success Criteria

1. Chế độ demo cho ra đúng màn hình của design: 3 thành viên, điểm, yêu cầu, evidence, 1on1, số file theo mục, 12 liên kết trong 4 chuỗi.
2. "Chạy đánh giá" ở demo: hiện phiên đang chạy, rồi 3 đề xuất của design; điểm chỉ đổi khi người dùng chấp nhận.
3. Dữ liệu thật: điểm, mục tiêu, cửa sổ, note, member, action và topic của từng bước còn nguyên sau khi tải lại trang và khởi động lại server.
4. Evidence trỏ tới file không có thật không bao giờ hiện lên.
5. Supervisor hoặc Assistant đang tắt: thao tác bị từ chối, không có gì thay đổi.
6. Sửa bộ tiêu chí (đổi tên bậc, track, topic, sửa chữ hay đổi thứ tự yêu cầu) giữ điểm, note, kết quả và trao đổi gắn đúng yêu cầu; bỏ yêu cầu hoặc topic thì dữ liệu của nó mất, và màn hình báo trước.
7. Note người dùng viết cho một yêu cầu không bao giờ bị agent ghi đè.
8. "Xuất báo cáo" ra file `.md` đúng thư mục xuất file, điền từ template đã lưu.
9. Server dừng giữa chừng: lần đánh giá dở được đánh dấu lỗi, câu trả lời đang chờ được đóng lại, action đang rút bước bị gỡ.

## Còn phải nối / để sau

- Đọc plan trực tiếp từ module `tasks-plan` thay vì từ file `.md` trong mục `plan`.
- Dọn `SystemBridge.openPath`: không còn nơi nào gọi sau khi bỏ nút "Mở file tiêu chí".
- Hiện lỗi của agent ngay trên màn hình (design chưa có).

# Spec: Dev Cockpit · `meetings` — V1

Màn hình "Lịch họp" (`design/prototype/Meetings.dc.html`): lịch họp của kỳ lấy từ Outlook trên máy, và đường đi của từng cuộc họp tới log trong thư mục logs.

## Phạm vi chức năng

- **Lịch:** đọc lịch mặc định của Outlook classic qua COM (PowerShell), chỉ đọc, cả họp lặp lại. Poll 5 phút khi công tắc "Lịch Teams / Outlook" bật; lưu vào SQLite nên màn hình vẫn có dữ liệu giữa hai lần poll và khi Outlook đóng. Bỏ qua lịch cả ngày, họp đã hủy và lịch hẹn không mời ai.
- **Trạng thái mỗi cuộc họp:** sắp họp → đã họp (chờ lấy log / chờ bạn tải tay) → đang lấy transcript → đang sửa chính tả → đang phân loại → hoàn tất; ngoài ra có không lấy được (3 lý do của design), dùng note thay log, đã bỏ qua.
- **Thao tác:** lấy transcript một cuộc họp hoặc tất cả cuộc họp bạn tạo, thử lại, tải file tay (`.vtt`, `.docx`, `.txt`, `.md`, tối đa 5 MB), bỏ qua, ghi note thay log, bổ sung log.
- **Scribe:** nhận transcript hoặc note, trả về bản đầy đủ đã sửa chính tả, bản tóm tắt theo mục, phân loại (meeting / sharing / 1on1) và tags. Chạy nền; mỗi bước phát sự kiện realtime. Kết quả ghi thành `<mục>_<tên cuộc họp>_yyyymmdd.md` và `_summary.md` (khi mục bật `_summary`), lần chạy được ghi vào sổ `own-runs`.
- **Màn hình:** 5 chỉ số, lịch tuần T2–T6 08:00–18:00 có vạch "bây giờ", danh sách theo tháng có lọc trạng thái, tìm theo tên, khoảng ngày, sắp xếp "Sớm → muộn" (mặc định) / "Muộn → sớm", phân trang 8 dòng (danh sách mở ở trang bắt đầu từ hôm nay, trang đầu có thể ngắn hơn 8 dòng; đổi lọc hay sắp xếp thì về trang đó), và khung chi tiết đọc log từ thư mục logs.
- **Cho module khác:** `today()`, `startingWithin(phút)`, `needingManualUpload()`; sự kiện `meetings.starting` (trước giờ họp 10 phút, một lần) và `meetings.transcript-needed` (họp xong mà phải tải tay, hoặc lấy tự động lỗi).

## API và sự kiện

- `GET /api/meetings/overview` · `GET /api/meetings?filter&q&from&to&sort&page&size` (không có `page` thì trả trang bắt đầu từ hôm nay; kết quả có `pages`, `start`) · `GET /api/meetings/week?start=yyyy-mm-dd` · `GET /api/meetings/today` · `GET /api/meetings/:id`
- `POST /api/meetings/fetch-all` · `POST /api/meetings/:id/fetch` · `…/upload` `{ name, content(base64) }` · `…/skip` · `…/note` `{ text }` · `…/reopen`
- Sự kiện: `meetings.changed` (mang overview), `meetings.starting`, `meetings.transcript-needed`.

## Quyết định

- **Thứ tự danh sách (KAN-25, 01/12/2026):** kỳ có cả các buổi tương lai của họp lặp lại, nên mặc định sớm → muộn và neo ở hôm nay: cuộc họp đầu tiên của hôm nay (hoặc sau đó) mở đầu một trang; với "Muộn → sớm" thì neo ở cuộc họp đầu tiên của hôm nay hoặc trước đó. Ranh giới trang tính ở server (`page-around.ts`).
- **Không tự mở Outlook.** Lần chạy thử thật đã mở Outlook qua COM và Outlook bật cửa sổ đăng nhập. Vì vậy chỉ đọc khi bạn đang mở Outlook (có cửa sổ chính); Outlook đóng thì báo "chưa cấu hình" kèm lý do, Outlook treo thì dừng sau 45 giây và báo lỗi. Khoảng ngày truyền qua biến môi trường, không ghép vào script.
- **Transcript:** máy này chưa lấy transcript Teams tự động được, nên chỉ có nguồn "không khả dụng": mọi cuộc họp đi theo đường tải tay của design, kể cả họp bạn tạo. Toàn bộ đường tự động (nút "Lấy transcript", "Thử lại", banner lỗi) vẫn có và chạy khi cắm nguồn trả transcript; test server chứng minh bằng nguồn giả. Tắt công tắc "Transcript Teams" cũng đưa mọi cuộc họp về đường tải tay.
- **Một lần gọi Scribe cho cả sửa chính tả và phân loại.** "Đang sửa chính tả" là lúc Scribe chạy; "Đang phân loại" là lúc đặt tên và ghi file.
- **Scribe tắt, hoặc mục log tắt "Tự động":** không chạy; cuộc họp ở nguyên bước trước Scribe, nút vẫn dùng được, và khung thông báo ghi thêm lý do. Scribe lỗi giữa chừng cũng quay về bước đó.
- **An toàn:** tên file tải lên chỉ để hiển thị, không bao giờ thành đường dẫn. Nội dung transcript nằm trong khối dữ liệu của prompt có mã ngẫu nhiên; Scribe không có công cụ nào.
- **`.docx`:** đọc `word/document.xml` từ zip bằng `node:zlib`, không thêm thư viện.
- **Loại cuộc họp trước khi Scribe phân loại** đoán từ tiêu đề (1on1, sharing, còn lại là họp).
- **Tên file:** tiêu đề bỏ dấu, bỏ tiền tố trùng tên mục ("1on1 Minh Anh" → `1on1_minh-anh_…`); hai cuộc họp trùng tên trong một ngày thì cuộc sau thêm giờ bắt đầu.
- **Chế độ demo:** 29 cuộc họp của design, log mẫu trong bộ nhớ (tính vào số log của design, không cộng thêm), Scribe và nguồn transcript trả kết quả mẫu theo đúng kịch bản và nhịp của prototype.
- **Tính từ thời gian thật** thay cho ngày cứng của prototype: tuần hiện tại, vạch "bây giờ", các nút khoảng ngày nhanh, kỳ ở tiêu đề.

## Success Criteria

1. Demo: 29 cuộc họp, chỉ số 11 / 3 / 0 / 16 / 3, tuần 16/11 – 20/11, cuộc họp lỗi được chọn sẵn.
2. Tải một file `.vtt` cho cuộc họp người khác tạo: qua "Đang sửa chính tả", "Đang phân loại" rồi "Hoàn tất · tải tay"; có 2 file log và một lần chạy LOG của Scribe.
3. Nguồn transcript giả trả transcript: họp bạn tạo đi hết đường tự động; trả "not-ready" thì có "Thử lại", trả 403 thì không.
4. Bỏ qua kèm note: log là note, tab tóm tắt có mục "Ý CHÍNH (TỪ NOTE)"; "Bổ sung log" đưa cuộc họp về hàng chờ.
5. Tắt Scribe rồi tải file: yêu cầu bị từ chối với mã 400, cuộc họp không đổi trạng thái, không có lần chạy nào.
6. Tên file tải lên có `..\` hay `/` không tạo ra file nào ngoài thư mục logs.
7. Test tự động không mở Outlook, không gọi Claude, không đụng `~/dev-cockpit`.

## Out of Scope (Deferred)

- Lấy transcript qua Microsoft Graph (cắm vào `TranscriptSource`).
- Thông báo desktop và âm thanh: module `notifications` dùng hai sự kiện ở trên.
- Thẻ "Cuộc họp hôm nay" ở Tổng quan: module `overview` dùng `today()`.
- Trích next action của 1on1 sang Grade: module `grade`.
- Lịch tuần chưa xếp cạnh nhau các cuộc họp trùng giờ, và không hiện thứ bảy, chủ nhật (như design).

# Spec: Dev Cockpit · `jira` — V1

Ticket Jira của bạn cho mục "Task Jira của tôi" ở Tổng quan và cho các chỉ số, thông báo.

## Phạm vi chức năng

- **Nguồn:** MCP server của Atlassian (`https://mcp.atlassian.com/v2/mcp`), công cụ `searchJiraIssuesUsingJql`. Backend là MCP client, nên polling không tốn token Claude.
- **Ticket được lấy:** ticket giao cho bạn chưa xong, ticket bạn xong trong 14 ngày gần nhất, và sub-task của các ticket đó (kể cả sub-task giao cho người khác; câu đọc chỉ lấy loại sub-task: `parent in (…) AND issuetype in subTaskIssueTypes()`).
- **Hai danh sách (30/11/2026):** `list()` giữ đúng ý nghĩa cũ (ticket mở, ticket xong hôm nay và sub-task của chúng), nên Tổng quan, thông báo, MCP server, Trợ lý và "Giao cho agent" không đổi. `listRecent()` có thêm ticket xong trong 14 ngày, cho màn Jira (`SPEC-jira-board.md`).
- **Mỗi ticket:** key, tiêu đề, loại, ưu tiên (Cao / TB / Thấp), trạng thái, hạn, ticket cha và tiêu đề của nó (chỉ với sub-task; Epic không được giữ), sprint đang chạy (nếu team dùng sprint), người được giao (chỉ tên hiển thị; không giữ email hay account id), ngày tạo, link mở trong Jira.
- **Cả project:** `JIRA_PROJECT_URLS` trong `.env` (link board, list hoặc ticket, cách nhau bằng dấu phẩy) → mã project. Đọc khi màn Jira cần, tối đa 200 ticket, nhớ 2 phút. Link không đọc được mã project thì server không khởi động và báo tên biến.
- **Mô tả ticket:** `GET /api/jira/issues/:key/description` dùng công cụ `getJiraIssue`, đổi tài liệu Atlassian (ADF) hoặc markdown thành chữ thuần, cắt ở 4.000 ký tự, nhớ 10 phút. Key sai dạng → 400.
- **Đồng bộ:** 2 phút một lần khi Jira đang bật. Thời điểm đồng bộ hiện ở chân thanh điều hướng.
- **"Đồng bộ ngay"** (không có trong design, bạn yêu cầu 22/11/2026): nút cạnh tiêu đề khung Jira ở Tổng quan, kèm "Đồng bộ N phút trước" và lý do nếu lần đọc gần nhất lỗi; dòng "Jira" ở chân trang cũng bấm được. Cả hai gọi `POST /api/jira/refresh`, đọc lại ngay và mở trang đăng nhập Atlassian nếu chưa đăng nhập. Bấm trong lúc một lần đọc đang chạy thì chờ lần đó, không đọc thêm. Ẩn ở chế độ demo.
- **Lưu tạm:** danh sách gần nhất được lưu, nên màn hình có dữ liệu sau khi khởi động lại.

## Đăng nhập

Hai cách, không cần sửa giao diện:

1. **Đăng nhập trình duyệt (mặc định):** lần chạy đầu tiên, hoặc mỗi khi bạn tắt rồi bật lại Jira ở Module & cài đặt, trình duyệt mở trang đăng nhập Atlassian. Đăng nhập xong, Atlassian chuyển về `http://localhost:<cổng>/api/jira/oauth/callback` và dashboard bắt đầu đọc ticket. Token được lưu trong database local và tự gia hạn.
2. **API token:** điền `ATLASSIAN_EMAIL` và `ATLASSIAN_API_TOKEN` trong `.env`. Cách này cần admin của tổ chức bật API token cho Rovo MCP server.

Khi chưa đăng nhập, nguồn Jira ở Cài đặt hiện "Chưa cấu hình" kèm hướng dẫn.

## Quyết định

- Tham số gọi công cụ được dựng theo schema mà server công bố, nên tham số tùy chọn mà server không biết thì không gửi.
- Kết quả từ Atlassian là dữ liệu ngoài: chỉ đọc các trường đã biết, key sai dạng bị bỏ, và chỉ key đã kiểm tra mới được đưa vào câu JQL kế tiếp.
- Mã trả về từ trang đăng nhập chỉ được nhận khi `state` khớp với lần đăng nhập do chính dashboard khởi tạo.
- Token không bao giờ xuất hiện trong API, log hay kênh realtime.
- Request Jira không chồng lên nhau (KAN-27): đọc ticket của project và đọc mô tả đang chạy thì các lời gọi cùng khoá (phạm vi project, mã ticket) dùng chung một request; trình duyệt huỷ request cũ khi đổi URL, tải lại hay đóng panel (`useResource` và mô tả ticket dùng `AbortController`).

## Đã kiểm chứng và chưa kiểm chứng

- **Đã chạy thật (22/11/2026):** đăng nhập qua trình duyệt, đổi mã lấy token, danh sách site và lệnh tìm ticket. Atlassian MCP v2 trả danh sách site dạng `{ data: { resources: [{ cloudId, url }] } }`, nhóm trạng thái chỉ có tên (không có key), loại ticket không có cờ `subtask`, và trường tùy chỉnh nằm trong `customFields`; code đọc được cả dạng này lẫn dạng cũ.
- **Đã chạy thật (01/12/2026):** dạng `compact` mặc định của `searchJiraIssuesUsingJql` bỏ `parent` dù đã xin trong `fields`; dashboard gửi `view: 'full'` khi công cụ có tham số này. Với `full`, `parent` là `{ id, key, fields: { summary, status, issuetype } }` và `issuetype` có `hierarchyLevel` (Epic 1, Task 0, sub-task -1). `subTaskIssueTypes()` chạy được trong JQL.
- **Chưa chạy thật:** sub-task thật, ticket có sprint hoặc có hạn, ticket có `resolutiondate`. Cách đọc sprint trong `customFields` là phỏng đoán.

## Success Criteria

1. Ticket và sub-task hiện đúng; sub-task của người khác được đánh dấu không phải của bạn.
2. Chưa đăng nhập: server không lỗi, nguồn Jira báo "Chưa cấu hình".
3. Tắt Jira thì không còn kết nối nào tới Atlassian.
4. Chế độ demo hiện 7 ticket và 7 sub-task của design, đồng bộ "2 phút trước".

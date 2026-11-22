# Cài Dev Cockpit trên một máy mới

Làm theo thứ tự. Bước 1 đến 4 là bắt buộc. Từ bước 5 trở đi mỗi bước bật một nguồn dữ liệu; bỏ qua bước nào thì chỉ nguồn đó báo "Chưa cấu hình", các phần khác vẫn chạy.

Mỗi bước có mục **Kiểm tra** để biết bước đó đã xong.

| Bước | Việc                                        | Bắt buộc |
| ---- | ------------------------------------------- | -------- |
| 1    | Cài Node.js                                 | Có       |
| 2    | Cài Claude Code và đăng nhập                | Có       |
| 3    | Lấy mã nguồn, cài thư viện, build           | Có       |
| 4    | Chạy lần đầu với dữ liệu mẫu                | Có       |
| 5    | Tạo file `.env` và chuyển sang dữ liệu thật | Có       |
| 6    | PR & CI (GitHub CLI)                        | Tùy chọn |
| 7    | Jira                                        | Tùy chọn |
| 8    | Lịch họp (Outlook)                          | Tùy chọn |
| 9    | Claude Code hooks                           | Tùy chọn |
| 10   | Plugin AIDD của team                        | Tùy chọn |
| 11   | Cho Claude Code tra cứu dashboard (MCP)     | Tùy chọn |
| 12   | Mang dữ liệu từ máy cũ sang                 | Tùy chọn |

## Bước 1: Cài Node.js

Cần Windows 10 hoặc 11 và Node.js 24 trở lên (dự án được kiểm tra với Node 24).

Tải bản cài từ <https://nodejs.org>, hoặc chạy:

```
winget install OpenJS.NodeJS.LTS
```

**Kiểm tra:** mở một cửa sổ PowerShell mới, `node --version` in ra `v24` hoặc cao hơn.

## Bước 2: Cài Claude Code và đăng nhập

Dashboard gọi Claude bằng chính đăng nhập của Claude Code trên máy. Không cần API key. Mỗi lần một agent của dashboard chạy sẽ tính vào hạn mức gói Claude của bạn.

```
npm install -g @anthropic-ai/claude-code
claude
```

Lần chạy `claude` đầu tiên sẽ hỏi đăng nhập. Đăng nhập xong thì thoát bằng `/exit`.

**Kiểm tra:** chạy `claude` lần nữa, vào thẳng màn hình chat mà không hỏi đăng nhập.

## Bước 3: Lấy mã nguồn, cài thư viện, build

```
git clone <địa chỉ repo của bạn> dev-cockpit
cd dev-cockpit
npm install
npm run build
```

Chọn chỗ đặt thư mục cho ổn định ngay từ đầu: bước 9 ghi đường dẫn của thư mục này vào cấu hình Claude Code.

**Kiểm tra:** `npm run build` kết thúc không có dòng lỗi, và có file `apps/server/dist/index.js`.

Nếu `npm install` lỗi ở gói `better-sqlite3`: máy đang dùng một bản Node chưa có bản dựng sẵn của gói này. Chuyển sang Node 24 rồi chạy lại.

## Bước 4: Chạy lần đầu với dữ liệu mẫu

Bước này để chắc rằng phần cài đặt đã đúng, trước khi đụng tới dữ liệu thật. Chế độ dữ liệu mẫu không ghi gì ra đĩa và không gọi dịch vụ ngoài.

Tạo file `.env` ở thư mục gốc của dự án với đúng một dòng:

```
DEMO=1
```

Rồi chạy:

```
npm start
```

Mở <http://127.0.0.1:4000>.

**Kiểm tra:** sáu màn hình đều có dữ liệu mẫu: Tổng quan, Agent & phase, Việc cá nhân & Plan, Grade roles, Lịch họp, Module & cài đặt.

Dừng server bằng `Ctrl+C` trước khi sang bước 5.

## Bước 5: Tạo file `.env` và chuyển sang dữ liệu thật

Chép `.env.example` đè lên `.env` vừa tạo:

```
Copy-Item .env.example .env -Force
```

Trong file này mọi dòng đều đang bị tắt bằng dấu `#`, tức là dùng giá trị mặc định. Chỉ bỏ dấu `#` ở dòng bạn cần đổi:

| Biến                                     | Mặc định              | Khi nào cần đổi                                                           |
| ---------------------------------------- | --------------------- | ------------------------------------------------------------------------- |
| `PORT`                                   | `4000`                | Cổng 4000 đã có chương trình khác dùng                                    |
| `DEV_COCKPIT_HOME`                       | `~/dev-cockpit`       | Muốn để dữ liệu ở thư mục khác                                            |
| `DEMO`                                   | `0`                   | Đặt `1` để quay lại dữ liệu mẫu                                           |
| `ATLASSIAN_EMAIL`, `ATLASSIAN_API_TOKEN` | trống                 | Muốn dùng API token thay cho đăng nhập Atlassian qua trình duyệt (bước 7) |
| `ATLASSIAN_SITE`                         | trống                 | Tài khoản thấy nhiều site Jira: điền một phần URL của site muốn dùng      |
| `ATLASSIAN_MCP_URL`                      | địa chỉ của Atlassian | Hầu như không bao giờ                                                     |

Nếu định đổi `PORT`, hãy đổi ngay bây giờ: bước 9 và bước 11 ghi lại số cổng này.

File `.env` không được commit (đã có trong `.gitignore`). Mỗi máy tự tạo file của mình.

Chạy lại:

```
npm start
```

**Kiểm tra:** <http://127.0.0.1:4000> mở được, các màn hình trống (chưa có dữ liệu), và thư mục `~/dev-cockpit/` vừa được tạo với file `data.db`.

Nếu server dừng ngay với dòng "Giá trị không hợp lệ trong .env: ...": dòng đó nêu tên biến đang sai kiểu giá trị.

## Bước 6: PR & CI (GitHub CLI)

```
winget install GitHub.cli
gh auth login
```

**Kiểm tra:** `gh auth status` báo đã đăng nhập. Trên dashboard, PR của bạn hiện ở màn hình Tổng quan trong vòng 5 phút.

Nếu mục PR & CI báo "Chưa đăng nhập GitHub CLI · chạy gh auth login": chạy lại `gh auth login`, rồi khởi động lại `npm start`.

## Bước 7: Jira

Có hai cách. Chọn một.

**Cách A, đăng nhập qua trình duyệt (không cần điền gì trong `.env`):**

1. Vào màn hình Module & cài đặt, bật mục Jira.
2. Trình duyệt mở trang của Atlassian. Đăng nhập và bấm đồng ý.
3. Trang báo "Đã đăng nhập Atlassian. Bạn có thể đóng tab này."

**Cách B, dùng API token:** điền `ATLASSIAN_EMAIL` và `ATLASSIAN_API_TOKEN` trong `.env`, rồi khởi động lại `npm start`. Cách này chỉ dùng được khi admin của tổ chức đã bật API token cho Rovo MCP server.

**Kiểm tra:** ticket đang giao cho bạn hiện ở màn hình Tổng quan, và mục Jira ở chân trang không còn báo "Chưa cấu hình".

Nếu báo "Chưa đăng nhập Atlassian · tắt rồi bật lại Jira để mở trang đăng nhập": làm đúng như vậy, tắt rồi bật lại mục Jira.

Bước này chưa từng được chạy với tài khoản Atlassian thật. Nếu lỗi, hãy giữ lại dòng lỗi trong cửa sổ đang chạy `npm start`.

## Bước 8: Lịch họp (Outlook)

Không có gì để cài. Lịch được đọc từ Outlook classic đang mở trên máy.

1. Mở Outlook classic (không phải "Outlook mới") và đăng nhập tài khoản công ty.
2. Để Outlook mở trong lúc dùng dashboard.

Dashboard không tự mở Outlook. Outlook đóng thì mục lịch báo "Chưa cấu hình", mở lại thì lịch tự đồng bộ.

**Kiểm tra:** cuộc họp hôm nay hiện ở màn hình Lịch họp và Tổng quan.

Nếu báo "Outlook chưa có profile email. Mở Outlook và đăng nhập một lần." hoặc "Outlook không phản hồi (có thể đang chờ bạn đăng nhập).": Outlook đang chờ bạn ở một hộp thoại. Chuyển sang cửa sổ Outlook và hoàn tất đăng nhập.

Transcript của cuộc họp tải lên bằng tay ở màn hình Lịch họp. Lấy transcript tự động từ Teams chưa có.

## Bước 9: Claude Code hooks

Hooks báo cho dashboard biết session Claude Code nào đang chạy. Cần cho màn hình Agent & phase.

Lệnh này sửa file `~/.claude/settings.json`, và tạo một bản sao của file trước khi sửa:

```
npm run hooks:install
```

Lệnh in ra đường dẫn file đã sửa, địa chỉ nhận sự kiện (`http://127.0.0.1:4000/hooks/claude`) và đường dẫn bản sao (`settings.json.dev-cockpit-<thời điểm>.bak`).

Session Claude Code đang mở phải khởi động lại mới nhận hook.

**Kiểm tra:** với `npm start` đang chạy, mở một session Claude Code mới ở bất kỳ thư mục nào. Mục "Claude hooks" ở chân trang dashboard chuyển sang đã đồng bộ.

Phải gỡ rồi cài lại trong hai trường hợp, vì hook ghi cứng số cổng và đường dẫn thư mục mã nguồn:

- Đổi `PORT` trong `.env`.
- Dời thư mục mã nguồn sang chỗ khác.

```
npm run hooks:uninstall
npm run hooks:install
```

## Bước 10: Plugin AIDD của team

Màn hình Agent & phase hiển thị các lần chạy của plugin AIDD.

1. Vào Module & cài đặt, mục "Plugin AIDD theo team".
2. Bấm "+ Thêm team", chọn thư mục plugin của team.
3. Bấm "Quét lại plugin" mỗi khi plugin thay đổi.

**Kiểm tra:** team hiện ra với danh sách agent của plugin. Sau khi chạy một ticket bằng plugin, lần chạy và các phase hiện ở màn hình Agent & phase.

Phần này được viết khi chưa có plugin thật, dựa trên 11 giả định về cách plugin đặt tên session và bàn giao file. Nếu màn hình không khớp với plugin của bạn, chỗ cần sửa là một file: `apps/server/src/modules/agent-runs/aidd-conventions.ts`.

## Bước 11: Cho Claude Code tra cứu dashboard (MCP)

Cho phép một session Claude Code đọc việc cá nhân, plan và log của bạn. Chỉ đọc.

```
claude mcp add --transport http dev-cockpit http://127.0.0.1:4000/mcp
```

Nếu đã đổi `PORT`, thay `4000` bằng số cổng của bạn.

**Kiểm tra:** với `npm start` đang chạy, `claude mcp list` có dòng `dev-cockpit` ở trạng thái đã kết nối. Trong một session, hỏi "liệt kê việc cá nhân của tôi trong dev-cockpit".

## Bước 12: Mang dữ liệu từ máy cũ sang

Dữ liệu không nằm trong repo. Mặc định nó ở `~/dev-cockpit/`:

| Thành phần | Chứa gì                                                              |
| ---------- | -------------------------------------------------------------------- |
| `data.db`  | Việc cá nhân, cài đặt, team, lịch sử chạy agent, đăng nhập Atlassian |
| `logs/`    | Log họp, plan, nhật ký, 1on1                                         |
| `exports/` | File đã xuất                                                         |

1. Dừng `npm start` trên cả hai máy.
2. Chép cả thư mục `~/dev-cockpit/` từ máy cũ sang cùng vị trí trên máy mới. Hoặc đặt nó ở chỗ khác và trỏ `DEV_COCKPIT_HOME` trong `.env` tới đó.
3. Chạy `npm start`.

`data.db` chứa đăng nhập Atlassian của bạn. Đừng gửi file này cho người khác hay đặt nó ở thư mục chia sẻ.

**Kiểm tra:** việc cá nhân và log cũ hiện trên dashboard.

Nếu trước đó bạn đã đổi vị trí từng phần bằng nút "Đổi thư mục" ở Module & cài đặt, các vị trí đó được lưu trong `data.db`. Trên máy mới, kiểm tra lại chúng ở Module & cài đặt.

## Chạy hằng ngày

```
npm start
```

Rồi mở <http://127.0.0.1:4000>. Server chỉ nhận kết nối từ chính máy này.

Sau khi kéo mã nguồn mới về:

```
npm install
npm run build
npm start
```

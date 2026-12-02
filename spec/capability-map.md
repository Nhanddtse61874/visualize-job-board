# Capability Map: Dev Cockpit — V1

Nguồn thiết kế: `design/prototype/*.dc.html` (6 màn hình). Nguyên tắc: làm đúng design, không thêm, không bỏ, trừ các điểm lệch đã được duyệt bên dưới.

## Đã chốt

| # | Quyết định |
|---|---|
| 1 | Gọi Claude bằng Claude Agent SDK, dùng đăng nhập Claude Code sẵn có trên máy. Không dùng API key. |
| 2 | Thông tin kết nối nhập qua file `.env`. Màn hình Cài đặt không thêm ô nhập. |
| 3 | Jira đọc qua MCP của Atlassian. Backend là MCP client, đăng nhập một lần qua trình duyệt, polling không tốn token Claude. |
| 4 | Lịch họp đọc từ Outlook trên máy (Outlook classic đã cài, đọc qua COM), không cần token. |
| 5 | PR & CI đọc từ GitHub bằng đăng nhập `gh` sẵn có trên máy. |
| 6 | Tiêu chí Grade bắt đầu bằng nội dung mẫu trong design, lưu trong SQLite và sửa ở popup Cài đặt của Grade roles (01/12/2026, KAN-22). |
| 7 | "Mở session" mở terminal mới chạy `claude --resume <session-id>` trong thư mục repo. |
| 8 | Có chế độ demo bật bằng `.env` để đối chiếu với design. Trạng thái trống chỉ hiện một dòng chữ theo style có sẵn. |
| 9 | TypeScript toàn bộ · Node.js + Fastify tại `127.0.0.1:4000` · SQLite · WebSocket · React + Vite. |
| 10 | Dữ liệu lưu ở `~/dev-cockpit/` (`data.db`, `logs/`, `exports/`). |

## Điểm lệch so với design (đã duyệt hoặc là hệ quả của câu trả lời)

| Trong design | Trong app | Lý do |
|---|---|---|
| Phase dừng là "Hoàn tất" ngay. Chỉ bàn giao AIDD mới "chờ bạn". | Phase cuối của lần chạy và session "Giao cho agent" dừng mà bạn chưa chấp nhận là "Chờ bạn", có nút "Duyệt kết quả" (chỉ ghi trên dashboard); lần chạy PLAN/GRADE có đề xuất chưa xử lý cũng "Chờ bạn". Bản sao canvas trong `design/prototype/` (Agents, Main, Jira) đã cập nhật ngày 01/12/2026. | Bạn yêu cầu (KAN-26, KAN-29, 01/12/2026) |
| Lần chạy PLAN/GRADE có đề xuất đang chờ: "Chờ bạn", END "Chờ bạn duyệt"; khi đề xuất của PLAN được xử lý: END "Bạn đã duyệt · plan vN", "Bạn đã bỏ đề xuất" hoặc "Đề xuất đã được thay" (cũng khi nhập file .md thay plan) | Các trạng thái này chỉ hiện trên dữ liệu thật; design chỉ có mẫu cho một số END và không có mẫu cho "Bạn đã bỏ đề xuất" | Không canvas nào (Việc cá nhân, Grade) bắt đầu với một đề xuất của Planner hay Supervisor đang chờ, nên mẫu sẽ không bao giờ xử lý được (bạn yêu cầu 01/12/2026, KAN-29) |
| Popup Grade roles, "Bộ tiêu chí": đường dẫn `grade-criteria.json`, các bậc, nút "Mở file tiêu chí" | Trình sửa bộ tiêu chí ngay trong popup (bậc, track, 2 mục, topic, yêu cầu theo bậc; mỗi yêu cầu một ô, có nút lên, xuống, bỏ) cùng khối "Template báo cáo"; tiêu chí lưu trong SQLite, nhập một lần từ file cũ | Bạn yêu cầu (01/12/2026, KAN-22) |
| Grade: nút "Xuất báo cáo · chưa có template" không làm gì | Có template thì xuất `.md` vào thư mục xuất file; chưa có thì mở popup Grade roles | Bạn yêu cầu (01/12/2026, KAN-22) |
| Grade: không sửa được track, level của thành viên | Hai select "Track", "Level hiện tại" ở hàng thành viên | Bạn yêu cầu (01/12/2026, KAN-22) |
| Grade: chỉ có note chung theo topic | Note riêng cho từng yêu cầu; sau mỗi lần đánh giá Supervisor map ý từ note chung vào từng yêu cầu, không ghi đè note bạn viết | Bạn yêu cầu (01/12/2026, KAN-23) |
| Grade: chọn level, track của thành viên chỉ có giá trị hợp lệ | Giá trị hiện tại mà bộ tiêu chí không còn có vẫn hiện, tắt chọn, ghi "(không còn trong bộ tiêu chí)"; vẽ ở `Grade.dc.html` (prop `unknownLevel`) | Không để màn hình nói sai level, track của member sau khi bộ tiêu chí đổi (bạn yêu cầu 01/12/2026, KAN-22) |
| Popup Grade roles, trình sửa bộ tiêu chí không có báo lỗi lưu | Cảnh báo "Lưu sẽ bỏ …" liệt kê topic, yêu cầu đang có dữ liệu ở mọi kỳ; thông báo "vừa được sửa ở nơi khác" kèm nút "Tải lại bộ tiêu chí"; vẽ ở `Settings.dc.html` (prop `stale`) | Lưu không được âm thầm xoá dữ liệu hay đè bản sửa ở tab khác (bạn yêu cầu 01/12/2026, KAN-22) |
| Thông báo "Kênh: Claude app" và chữ "desktop · Claude app" ở sơ đồ luồng | Bỏ kênh này; sơ đồ ghi "desktop" | Bạn yêu cầu bỏ |
| Jira "REST · polling 2 phút", "REST API · …" | "MCP · polling 2 phút", "MCP Atlassian · …" | Jira đi qua MCP |
| Lịch Teams "Graph · calendarView", "Microsoft Graph · /me/calendarView · …" và cảnh báo quyền Calendars.Read | "Outlook · trên máy", bỏ cảnh báo quyền | Lịch đọc từ Outlook |
| PR & CI "qua MCP có sẵn", chip "Qua MCP", "repo ở đâu cũng được (GitHub, GitLab, Azure DevOps…)" | "qua GitHub CLI", chip "Đã kết nối", "repo trên GitHub" | PR đi qua `gh` |
| Không có nút đồng bộ Jira | Nút "Đồng bộ ngay" cạnh tiêu đề khung Jira ở Tổng quan (kèm giờ đồng bộ và lý do lỗi), và dòng "Jira" ở chân trang bấm được. Ẩn ở chế độ demo | Bạn yêu cầu (22/11/2026) |
| ~~Mục "Jira" ở menu trái không bao giờ là mục đang chọn~~ | Không còn là điểm lệch: từ 30/11/2026 design có màn Jira riêng (`Jira.dc.html`), mục "Jira" mở `/jira` và sáng ở đó | Bạn yêu cầu (22/11, 30/11/2026) |
| Khung Trợ lý AI có hai tin nhắn, không cuộn | Cuộc trò chuyện cuộn trong khung (cao tối đa 460px), luôn hiện tin mới nhất | Hội thoại thật dài hơn design; bạn yêu cầu (22/11/2026) |
| Agent & phase: một dòng ASSIST cho mỗi lần Trợ lý chạy | Câu hỏi chat của Trợ lý dùng chung một session trong ngày, nên là một dòng ASSIST cho mỗi session | Bạn yêu cầu (22/11/2026) |
| "Đổi thư mục" và "+ Thêm team" chưa vẽ thứ mở ra (bản đầu dùng hộp thoại chọn thư mục của Windows) | Popup "Chọn thư mục" trong trang: ô đường dẫn, lên thư mục cha, ổ đĩa, thư mục con, tạo thư mục; đã vẽ vào `Settings.dc.html` ngày 01/12/2026 | KAN-19: hộp thoại Windows mở phía sau trình duyệt và giữ request tới khi đóng, bấm nhiều lần làm treo dashboard (bạn yêu cầu 01/12/2026, KAN-19) |
| Jira: khung "Ticket & pipeline agent" và khung "Bảng" riêng, bảng lồng sub-task trong thẻ ticket cha | Một khung "Ticket" với nút "Cách xem: Danh sách | Bảng" (mặc định Danh sách, `?view=board`); Danh sách nhóm cha → sub-task kèm tiến độ, dòng ngữ cảnh cho ticket cha bị lọc, "Gập tất cả"; Bảng cho mỗi sub-task một thẻ ở cột trạng thái của nó; "Đi tới mục" còn mục "Ticket". Đã sửa `Jira.dc.html`; canvas cần được chép tay theo bản này | Bạn yêu cầu 01/12/2026, KAN-24 |
| Danh sách phân trang không có ô sắp xếp; Lịch họp xếp muộn → sớm và mở ở trang 1 | Không phải điểm lệch: design đã sửa trước (Meetings, Agents, Grade, Tasks `.dc.html`): ô "Sắp xếp" ở 6 danh sách, Lịch họp mặc định "Sớm → muộn" và mở ở trang bắt đầu từ hôm nay, task "Cần làm trước" | Bạn yêu cầu (KAN-25, 01/12/2026) |
| "Nhập .md" trong `Tasks.dc.html` đọc file bằng hàm rút gọn `readPlan()` của prototype | Server đọc file theo quy tắc ở `spec/SPEC-tasks-plan.md` (thêm: giữ id của mục không đổi nội dung, file tối đa 5 MB, 1.000 mục mỗi pha, 3.000 ký tự mỗi mục, 5.000 ký tự mỗi mục khung, vượt thì từ chối chứ không cắt; từ chối khi Planner đang chạy cho task; đề xuất đang chờ của plan bị thay và lần chạy PLAN của nó ghi "Đề xuất đã được thay") | Prototype không có server; bạn yêu cầu nhập plan có sẵn (KAN-21, 01/12/2026) |

## Giả định chưa được xác nhận

1. **Transcript Teams:** Outlook và Copilot M365 không cho app local lấy transcript, nên mọi cuộc họp đi theo luồng "tải transcript tay" có sẵn trong design. Luồng lấy tự động qua Microsoft Graph vẫn được làm, và bật lên khi `.env` có tenant ID và client ID.
2. **Plugin AIDD:** cho tới khi bạn gửi plugin, `agent-runs` đọc theo định dạng plugin chuẩn của Claude Code (`agents/*.md` có `name`, `model`) và thư mục `.planning/<công việc>/` trong repo.

## Module

| Module id | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `foundation` | Server local, SQLite, đọc `.env`, bật/tắt module, kênh realtime, khung giao diện (thanh điều hướng, màu, font, thành phần dùng chung, nút "Đi tới mục") | — |
| `settings` | Màn hình Module & cài đặt: sơ đồ luồng dữ liệu, lưu trữ local, log theo mục, team và plugin, model và effort của 4 agent, nguồn dữ liệu, thông báo | `foundation` |
| `sessions` | Nhận Claude Code hooks, đọc transcript `.jsonl` (chat, tool, token, chi phí, context), nhận diện session thuộc agent nào, mở session, nhắn cho agent | `foundation` |
| `agent-runs` | Quét plugin AIDD theo team, đọc file bàn giao trong `.planning/`, dựng lần chạy và phase; màn hình Agent & phase | `sessions`, `settings` |
| `logs` | Thư mục logs: theo dõi `inbox/`, phân loại, đặt tên theo quy tắc, thời gian giữ, xuất `.md` | `foundation`, `settings` |
| `own-agents` | Chạy Supervisor, Scribe, Planner, Assistant qua Claude Agent SDK; mỗi lần chạy là một session và một lần chạy trong `agent-runs` | `sessions`, `logs` |
| `tasks-plan` | Màn hình Việc cá nhân & Plan: group, task, việc đơn, plan Purpose/Problem-driven + PDCA, phiên bản và hoàn tác, nhật ký hằng ngày, đề xuất của Planner | `own-agents`, `logs` |
| `jira` | MCP client tới Atlassian, polling, ticket và sub-task của bạn | `foundation` |
| `pr-ci` | Danh sách PR và trạng thái CI từ GitHub qua `gh` | `foundation` |
| `meetings` | Lịch từ Outlook đang mở, tải transcript tay (lấy qua Graph để sau), note thay log, Scribe tạo bản đầy đủ và tóm tắt; màn hình Lịch họp | `own-agents`, `logs` |
| `grade` | Màn hình Grade roles: thành viên, tiêu chí, điểm, đề xuất của Supervisor, evidence, trao đổi với agent, 1on1, radar, liên kết giữa các topic | `own-agents`, `logs`, `tasks-plan` |
| `overview` | Màn hình Tổng quan: chỉ số, phase đang chạy, dòng thời gian, bảng Jira, PR & CI, cần bạn xử lý, việc cá nhân, Trợ lý AI, tìm kiếm, "Giao việc cho agent" | `agent-runs`, `jira`, `pr-ci`, `meetings`, `tasks-plan` |
| `notifications` | Quy tắc thông báo và 2 kênh: desktop, âm thanh | `agent-runs`, `jira`, `pr-ci`, `meetings` |
| `mcp-server` | MCP server của dashboard cho các session: `list_tasks`, `get_plan`, `search_logs` | `tasks-plan`, `logs`, `jira` |
| `assign` | "Giao cho agent" từ thẻ Jira và dòng PR: mở một session Claude Code trong repo (plugin và skill đã cài tự làm theo hướng dẫn) hoặc chạy nền một agent chỉ đọc của dashboard, với model cho lần đó (design thêm 22/11/2026: `Assign.dc.html`) | `jira`, `pr-ci`, `storage` (workspace), `own-agents`, `meetings` |
| `modules` | Mỗi tab lớn là một module bật/tắt được (ẩn khỏi menu và Tổng quan, dừng job nền, giữ dữ liệu); màn hình Module & cài đặt chia thành thẻ module với popup cài đặt riêng và phần dùng chung (design thêm 30/11/2026) · delta spec `SPEC-modules.md` | `settings`, `overview` và các module có tab |
| `jira-board` | Màn hình Jira riêng: bộ lọc (Của tôi / Cả project, loại, ưu tiên, agent, hạn, tìm), chỉ số, biểu đồ, danh sách ticket cha → sub-task kèm pipeline phase agent và bảng theo trạng thái (một khung, nút Danh sách / Bảng), dòng thời gian theo hạn, panel chi tiết (design thêm 30/11/2026: `Jira.dc.html`) · spec `SPEC-jira-board.md` | `jira`, `agent-runs`, `assign`, `sessions` |
| `chibi-theme` | Theme thứ hai "Chibi" chạy song song theme mặc định: lớp vỏ pastel cho mọi trang, nhân vật chibi theo trạng thái, cảnh hoạt động khi đang chạy, biến thể mệt sau 1 giờ (design thêm 30/11/2026) · delta spec `SPEC-chibi-theme.md` | `modules` (thẻ Giao diện), `agent-runs`, `own-agents` |

## Thứ tự làm

`foundation` → `settings` → `sessions` → `logs` → `own-agents` → `tasks-plan` → `jira`, `pr-ci` → `meetings` → `grade` → `agent-runs` → `overview` → `notifications` → `mcp-server`

Sau V1: `modules` → `chibi-theme`. `jira-board` làm song song (30/11/2026).

`agent-runs` được lùi xuống sau `grade` để chờ plugin AIDD. Nếu plugin tới sớm hơn, module này quay lại ngay sau `sessions`.

Mỗi module đi qua: spec riêng (`spec/SPEC-<module id>.md`) → kế hoạch → task → implement → kiểm chứng → commit.

## Câu hỏi còn mở

1. Plugin AIDD: bạn sẽ gửi sau. Cần trước khi làm `agent-runs`.
2. MCP của Atlassian đang được cấu hình ở đâu? Tôi không tìm thấy trong cấu hình Claude Code hay Claude Desktop trên máy, nên đoán là connector của tài khoản claude.ai. Cần trước khi làm `jira`.
3. File `support.js` mà các file prototype tham chiếu không có trong repo, nên prototype không mở được trên trình duyệt. Nếu bạn có file này hoặc ảnh chụp 6 màn hình, tôi có ảnh gốc để so sánh.

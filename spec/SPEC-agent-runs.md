# Spec: Dev Cockpit · `sessions` + `agent-runs` — V1

Màn hình "Agent & phase": các lần chạy của plugin AIDD theo team và của bốn agent của dashboard. Dashboard chỉ hiển thị, cộng hai thao tác: "Mở session" và nhắn cho agent của phase đang chọn.

## Phạm vi chức năng

### `sessions`

- **Nhận hook:** `POST /hooks/claude` nhận sự kiện của Claude Code, kiểm tra bằng zod (trường lạ và tên sự kiện lạ vẫn nhận), lưu trạng thái session vào SQLite, phát `sessions.changed`, báo nguồn "Claude hooks · realtime".
- **Cài hook:** `npm run hooks:install` thêm hook vào `~/.claude/settings.json`; `npm run hooks:uninstall` gỡ đúng những gì đã thêm. Chạy lại không đổi gì, có bản sao trước khi sửa, giữ nguyên phần còn lại của file. Không bao giờ tự chạy. Khi nguồn hook đang bật mà chưa cài, Cài đặt hiện "Chưa cài hook · chạy npm run hooks:install".
- **Đọc transcript:** `~/.claude/projects/<project>/<session id>.jsonl` → chat, model, token, chi phí (ước tính), % context, thời lượng, file đã ghi. Theo dõi thay đổi khi "Đọc transcript session" bật; lần đầu quét các file đổi trong 30 ngày.
- **Mở session:** terminal mới chạy `claude --resume <session id>` trong thư mục của session.
- **Nhắn cho agent:** tiếp tục session qua Claude Agent SDK ở nền; tin nhắn hiện ngay trong chat, câu trả lời hiện khi transcript đổi.

### `agent-runs`

- **Danh sách lần chạy:** ticket cha gom các sub-task, mỗi sub-task là một lần chạy; lần chạy của Supervisor / Scribe / Planner / Assistant lấy từ sổ `own-runs`. Tìm kiếm, lọc ngày, khoảng nhanh và phân trang làm ở trình duyệt như trong design.
- **Lần chạy đang chọn:** đồ thị phase (node, cạnh bàn giao, vòng trả về, START / END), thẻ bàn giao và nút "Mở session để xác nhận", dòng thời gian bàn giao, bảng session (chỉ số, tab Chat / Bàn giao / Thông tin).
- **Cho module sau dùng** (chưa làm phần hiển thị): số phase đang chạy (đã nối vào thanh điều hướng), thẻ "Phase đang chạy" (`active`) và trạng thái agent theo ticket (`tickets`) trong `GET /api/agent-runs`, sự kiện `agent-runs.notice` (phase xong / chờ bạn xác nhận / phase lỗi).

## Quyết định

- **Giả định về plugin AIDD nằm trong một file:** `apps/server/src/modules/agent-runs/aidd-conventions.ts` (A1–A11 ở đầu file). Plugin thật chưa có; khi có chỉ cần thay file này.
- **Hook là lệnh (`type: "command"`), không phải `type: "http"`:** SessionStart chỉ nhận hook dạng lệnh. Lệnh là `node scripts/dev-cockpit-hook.mjs <cổng>`, chạy `async` để Claude Code không phải chờ, và luôn thoát 0 kể cả khi dashboard tắt.
- **Tám sự kiện được đăng ký:** bốn sự kiện design nêu (SessionStart, SubagentStart, Stop, Notification) và UserPromptSubmit, SubagentStop, StopFailure, SessionEnd để biết lượt chạy bắt đầu, lỗi và session đóng.
- **Dữ liệu ngoài không tin cậy:** session id phải là UUID; đường dẫn transcript chỉ nhận file `<session id>.jsonl` nằm trong thư mục projects của Claude; thư mục để mở session lấy từ transcript, phải tồn tại; body hook tối đa 256 KB; chữ dài bị cắt; tên file trong `.planning/` chỉ hiển thị, không theo link.
- **Nhắn cho agent không tự duyệt quyền:** session được tiếp tục với cấu hình của chính nó và chế độ `dontAsk` — công cụ chưa được cho phép sẵn trong settings của bạn thì bị từ chối.
- **Chi phí là ước tính** theo bảng giá mỗi triệu token (Fable 8/40, Opus 4/20, Sonnet 2/10, Haiku 0.10/0.50; đọc cache 10%, ghi cache 125% giá input). % context = token đầu vào của lần gọi cuối trên cửa sổ 1M, trừ khi transcript ghi cửa sổ khác.
- **Session im lặng:** đang chạy mà 12 giờ không có tín hiệu (15 phút nếu chỉ biết qua transcript) thì coi như đã dừng. Lỡ hook Stop thì lấy theo transcript.
- **Session phải có transcript mới mở hay nhắn được:** Claude Code tiếp tục session từ file transcript. Không có file thì "Mở session" và "Nhắn cho agent" báo "Claude Code không lưu cuộc hội thoại của session này nên không tiếp tục được", không mở terminal, không gọi SDK.
- **Server bỏ dấu vết của session Claude Code đã bật nó:** server bật từ trong một session Claude Code sẽ thừa hưởng `CLAUDECODE`, `CLAUDE_CODE_SESSION_ID`, `CLAUDE_CODE_CHILD_SESSION`… Khi đó mọi `claude` tương tác mà server mở ra chạy như session con và không ghi transcript. Đã tái hiện ngày 30/11/2026 với Claude Code 2.1.332. Lúc khởi động, server gỡ các biến này (`apps/server/src/system/host-session-env.ts`); biến do bạn tự đặt (`CLAUDE_CONFIG_DIR`, `CLAUDE_CODE_USE_BEDROCK`…) được giữ.
- **"Mở session để xác nhận"** chọn phase đang chờ như design, và mở luôn session đó.
- **Chế độ demo:** 12 lần chạy AIDD của design cộng 5 lần chạy của dashboard, chat mẫu, "Token hôm nay 2.41M", "Chi phí hôm nay $15.52". Không đọc `~/.claude`, không nhận hook, không gọi Claude, không mở terminal.
- **Chưa có lần chạy nào:** chỉ hiện dòng "Không có lần chạy nào khớp bộ lọc."; các mục của lần chạy đang chọn không hiện.

## Đã kiểm chứng và chưa kiểm chứng

- **Đã đối chiếu tài liệu chính thức** (code.claude.com/docs/en/hooks, 11/2026) và kiểu dữ liệu của Claude Agent SDK: tên trường của các sự kiện trên, định dạng `hooks` trong settings, hook dạng lệnh nhận JSON qua stdin.
- **Đã chạy thật:** đọc transcript thật trên máy (chỉ đọc, file tới 20 MB trong 60 ms); `hooks:install` / `hooks:uninstall` trên thư mục tạm; script hook gửi sự kiện tới server đã build.
- **Đã chạy thật (30/11/2026):** cài hook vào `~/.claude` thật và nhận sự kiện từ Claude Code; mở một session bằng "Giao cho agent" từ môi trường của một session Claude Code khác (sau khi gỡ biến, session ghi transcript), rồi gửi tin nhắn vào nó qua SDK.
- **Chưa chạy thật:** mọi giả định A1–A11 về plugin AIDD.

## Success Criteria

1. Chế độ demo: màn hình giống design — 17 lần chạy, 3 phase đang chạy, 1 chờ xác nhận, 1 lỗi; chọn lần chạy, mở/gập ticket cha, chọn node, đổi tab, tìm, lọc ngày, phân trang, gửi tin nhắn đều chạy.
2. Gửi sự kiện hook tới `/hooks/claude` thì session xuất hiện ngay, không cần tải lại.
3. Hook có dữ liệu sai dạng bị từ chối; đường dẫn ngoài thư mục của Claude không bao giờ được đọc.
4. Cài rồi gỡ hook trả file settings về như cũ.
5. Tắt "Claude Code hooks", "Đọc transcript session" hoặc "Plugin AIDD" thì phần tương ứng ngừng.

## Để sau

- Thay các giả định bằng quy ước của plugin AIDD thật (tên session, file bàn giao, trạng thái chờ xác nhận / lỗi / bỏ qua, số lượt chạy lại).
- Phase chạy dưới dạng subagent trong một session (hiện mỗi phase là một session riêng).
- Màn hình Tổng quan và thông báo dùng `active`, `tickets`, `agent-runs.notice`.
- Log "Lần chạy agent" tự ghi khi lần chạy kết thúc (`logs/agent/`).

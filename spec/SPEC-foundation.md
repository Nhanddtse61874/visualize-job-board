# Spec: Dev Cockpit · `foundation` — V1

Module đầu tiên trong `spec/capability-map.md`. Mọi module khác dựng trên module này.

## Objective

Dựng bộ khung để các module sau chỉ cần thêm dữ liệu và màn hình:

- Một server local duy nhất phục vụ cả API lẫn giao diện tại `http://127.0.0.1:4000`.
- Nơi lưu dữ liệu local và cách đọc cấu hình từ `.env`.
- Kênh realtime từ server tới giao diện.
- Khung giao diện đúng design: thanh điều hướng, màu, font, và các thành phần lặp lại ở nhiều màn hình.

Người dùng là một developer, chạy app trên máy của chính mình (Windows). Không có đăng nhập, không có nhiều người dùng.

**Xong module này thì thấy gì:** chạy một lệnh, mở `http://127.0.0.1:4000`, thấy thanh điều hướng đúng design và chuyển được giữa 6 trang. Mỗi trang mới có tiêu đề; nội dung do các module sau thêm vào.

## Tech Stack

| Phần | Lựa chọn |
|---|---|
| Ngôn ngữ | TypeScript (strict) cho cả server và giao diện |
| Runtime | Node.js 24 (đang có trên máy: 24.14.1), npm workspaces |
| Server | Fastify, `@fastify/websocket`, `@fastify/static` |
| Database | SQLite qua `better-sqlite3`; mỗi module khai báo migration đánh số của mình trong mã TypeScript |
| Kiểm tra dữ liệu | `zod` cho `.env`, cho body của API và cho sự kiện realtime |
| Giao diện | React + Vite, React Router; style giữ nguyên chuỗi inline của prototype qua helper `css()`, quy tắc chung nằm trong `global.css` |
| Font | Inter và JetBrains Mono, như design |
| Test | Vitest (unit, API), Testing Library (component), Playwright (chạy trên trình duyệt) |
| Lint | ESLint + Prettier |

Phiên bản cụ thể của từng thư viện được chốt theo bản ổn định mới nhất lúc cài và ghi trong `package-lock.json`.

## Commands

```
Cài đặt:      npm install
Chạy dev:     npm run dev          # server :4000 + Vite :5173 (proxy /api và /ws về :4000)
Build:        npm run build        # build shared → web → server
Chạy thật:    npm start            # server phục vụ cả giao diện đã build tại 127.0.0.1:4000
Test:         npm test             # Vitest, toàn bộ workspace
Test e2e:     npm run test:e2e     # Playwright
Kiểm kiểu:    npm run typecheck
Lint:         npm run lint
```

## Project Structure

```
apps/server/src/
  index.ts            → khởi động server
  config/             → đọc và kiểm tra .env
  db/                 → kết nối SQLite, chạy migration
  test/               → tiện ích dùng chung cho test
  realtime/           → kênh WebSocket, kiểu sự kiện
  modules/<id>/       → mỗi module trong capability map một thư mục (route, service, repo)
apps/web/src/
  app/                → router, layout, thanh điều hướng
  styles/global.css   → quy tắc chung và keyframes lấy từ design
  components/         → thành phần dùng chung
  pages/<id>/         → mỗi màn hình một thư mục
  lib/                → gọi API, hook realtime
packages/shared/src/  → kiểu dùng chung: hợp đồng API, sự kiện realtime, id module
e2e/                  → test Playwright
spec/                 → capability map và spec từng module
tasks/                → plan.md, todo.md
design/prototype/     → design gốc, chỉ đọc
.env.example          → mọi biến cấu hình, có chú thích
```

Test unit nằm cạnh file nguồn: `foo.ts` ↔ `foo.test.ts`.

## Phạm vi chức năng

### 1. Server

- Chỉ lắng nghe trên `127.0.0.1`, cổng mặc định `4000` (đổi bằng `PORT` trong `.env`).
- **Bảo mật (local-only):** mọi yêu cầu phải có `Host` là localhost. `Origin` (nếu có) phải là chính dashboard: hostname localhost và cổng bằng cổng trong `Host`, hoặc Origin của Vite khi chạy `npm run dev`: script dev đặt `DEV_COCKPIT_DEV_ORIGIN=http://127.0.0.1:5173` cho server (cả spelling `localhost`), và Vite chạy với `strictPort` để không nhảy sang cổng khác. Dưới `npm start` và trong test không có biến này nên không origin nào khác được tin. Trang khác trên localhost (cổng khác) và mọi website khác bị 403 (KAN-28), vì API nhận đường dẫn thư mục và liệt kê thư mục. Không có `Origin` thì nhận.
- `GET /api/health` trả về trạng thái server và phiên bản.
- Ở chế độ `npm start`, server phục vụ giao diện đã build; mọi đường dẫn không phải `/api`, `/ws`, `/hooks` trả về `index.html`.
- Lỗi API trả về một dạng duy nhất: `{ "error": { "code": string, "message": string } }`.

### 2. Lưu trữ local

- Thư mục gốc mặc định `~/dev-cockpit/`, đổi được bằng `DEV_COCKPIT_HOME` (test dùng thư mục tạm, không đụng dữ liệu thật).
- Lần chạy đầu tự tạo `data.db`, `logs/`, `exports/`.
- Migration chạy khi khởi động, theo thứ tự số, mỗi file đúng một lần.

### 3. Cấu hình

- Đọc `.env` ở thư mục gốc repo. Thiếu file `.env` thì server vẫn chạy.
- Biến của module nào thiếu thì chỉ module đó báo "chưa cấu hình"; server không dừng.
- Giá trị trong `.env` không bao giờ được trả ra API, ghi vào log hay gửi qua WebSocket. Chúng cũng không được nạp vào `process.env`, nên terminal, session Claude và công cụ do server mở ra không thừa hưởng `ATLASSIAN_API_TOKEN`.
- `DEMO=1` bật chế độ demo. `foundation` chỉ cung cấp cờ này và chỗ để mỗi module đăng ký dữ liệu mẫu của mình.

### 4. Trạng thái bật/tắt và cài đặt

- Bảng `settings` (khóa → giá trị JSON) lưu mọi lựa chọn trên màn hình Cài đặt.
- `GET /api/settings` trả toàn bộ; `PATCH /api/settings` đổi một hoặc nhiều khóa.
- Giá trị mặc định lấy đúng từ design. Riêng `chApp` (kênh Claude app) không tồn tại.
- Mỗi lần đổi, server phát sự kiện `settings.changed` qua WebSocket.

### 5. Realtime

- Một WebSocket tại `/ws`. Server gửi sự kiện dạng `{ type, payload, at }`, kiểu khai báo trong `packages/shared`.
- Giao diện tự kết nối lại khi mất kết nối. Sự kiện phát lúc mất kết nối thì mất, nên mỗi lần kết nối lại (không phải lần kết nối đầu) mọi `useResource` đang hiện tự đọc lại dữ liệu một lần (KAN-33). Thông báo kết nối lại chờ kết nối giữ được 1 giây và gộp cả chuỗi lần rớt thành một; thời gian chờ thử lại chỉ về mức nhỏ nhất sau khi kết nối đã mở liên tục từ 5 giây, nên đường truyền chập chờn không làm tải lại liên tục. Nơi nào tải dữ liệu mà không qua `useResource` (Việc cá nhân, Lịch họp, chat của phase, chân trang đồng bộ, đồng bộ Jira) cũng gọi `useReconnect` để tải lại.
- Hook `useEvent(type, handler)` cho các trang đăng ký nhận sự kiện.

### 6. Trạng thái đồng bộ của nguồn dữ liệu

- Mỗi nguồn (Jira, lịch, Claude hooks…) báo lần đồng bộ gần nhất vào một sổ chung.
- `GET /api/sync-status` trả danh sách. Phần chân thanh điều hướng ở trang Tổng quan đọc từ đây.

### 7. Khung giao diện

- Layout hai cột như design: thanh điều hướng bên trái, nội dung bên phải. Từ 900px trở lên thanh điều hướng dính cố định cao hết màn hình; hẹp hơn thì xuống dòng như design.
- Thanh điều hướng có 7 mục theo đúng thứ tự, chữ và icon của design:

| Mục | Đường dẫn |
|---|---|
| Tổng quan | `/` |
| Agent & phase (kèm số phase đang chạy) | `/agents` |
| Việc cá nhân | `/tasks` |
| Grade roles | `/grade` |
| Jira | `/#jira-title` |
| Lịch họp | `/meetings` |
| Module & cài đặt | `/settings` |

- Phần trạng thái đồng bộ ở chân thanh điều hướng chỉ hiện ở trang Tổng quan, như design.
- Số bên cạnh "Agent & phase" lấy từ `agent-runs`; khi module đó chưa có thì ẩn.
- Màu, font, cỡ chữ, bo góc, khoảng cách lấy nguyên giá trị từ style trong file prototype.

### 8. Thành phần dùng chung

Các thành phần xuất hiện ở từ hai màn hình trở lên, làm một lần ở đây:

| Thành phần | Dùng ở |
|---|---|
| Nhãn trạng thái (pill) và chấm trạng thái, 6 trạng thái: đang chạy, chờ bạn, hoàn thành, lỗi, chưa chạy, bạn làm | Tổng quan, Agent & phase |
| Ô icon bo góc theo màu | mọi màn hình |
| Công tắc bật/tắt | Cài đặt |
| Phân trang (‹ 1 2 3 ›, "Hiển thị a–b / n") | Agent & phase, Việc cá nhân, Grade, Lịch họp |
| Lọc theo khoảng ngày kèm các nút chọn nhanh | Agent & phase, Việc cá nhân, Grade, Lịch họp |
| Tab | Agent & phase, Grade, Lịch họp |
| Nút nổi "Đi tới mục" và danh sách mục của trang | cả 6 màn hình |
| Icon nét (24×24, nét 2) vẽ từ đường path trong design | mọi màn hình |

## Code Style

```ts
// apps/server/src/modules/settings/settings.routes.ts
import type { FastifyInstance } from 'fastify';
import { settingsPatchSchema } from '@dev-cockpit/shared';
import type { SettingsService } from './settings.service';

export function registerSettingsRoutes(app: FastifyInstance, settings: SettingsService): void {
  app.get('/api/settings', async () => settings.getAll());

  app.patch('/api/settings', async (request) => {
    const patch = settingsPatchSchema.parse(request.body);
    return settings.update(patch);
  });
}
```

- Tên file kebab-case, hậu tố theo vai trò: `.routes.ts`, `.service.ts`, `.repo.ts`, `.test.ts`. Component React viết PascalCase.
- Route chỉ kiểm tra dữ liệu vào và gọi service. SQL chỉ nằm trong repo.
- Không dùng `any`. Dữ liệu từ ngoài vào (body, `.env`, file, WebSocket) đều qua `zod`.
- Chữ hiển thị là tiếng Việt, lấy nguyên văn từ design. Tên biến, tên hàm và comment là tiếng Anh.
- Module không import thẳng vào thư mục của module khác; chỉ dùng phần module đó export ra.

## Testing Strategy

| Tầng | Công cụ | Kiểm tra gì |
|---|---|---|
| Unit | Vitest | đọc cấu hình, chạy migration, lưu cài đặt, logic của thành phần dùng chung (phân trang, lọc ngày) |
| API | Vitest + `fastify.inject` | từng route, với database nằm trong thư mục tạm |
| Component | Testing Library | thanh điều hướng, công tắc, phân trang, tab: hiển thị và thao tác bàn phím |
| E2E | Playwright | mở app thật, đi qua 6 trang, hai tab trình duyệt nhận cùng một thay đổi |

- Viết test trước cho logic (TDD); giao diện thuần trình bày thì kiểm bằng Playwright.
- Độ trung thực với design: so từng giá trị style với file prototype và chụp màn hình bằng Playwright để xem lại. Không có ảnh gốc để so tự động vì prototype thiếu `support.js`.
- Không test nào được đọc hay ghi vào `~/dev-cockpit/` thật.

## Boundaries

- **Luôn làm:** chạy `npm test`, `npm run typecheck`, `npm run lint` trước khi commit · lấy chữ và giá trị style nguyên văn từ prototype · chỉ lắng nghe trên `127.0.0.1`.
- **Hỏi trước:** thêm, bỏ hoặc đổi chữ bất cứ thứ gì nhìn thấy được so với design · thêm thư viện ngoài bảng Tech Stack · đổi cấu trúc bảng đã có dữ liệu · push lên GitHub.
- **Không bao giờ:** commit `.env` hay token · sửa file trong `design/prototype/` · gửi dữ liệu ra ngoài máy, trừ các nguồn đã khai báo trong capability map · xóa hay bỏ qua test đang fail để cho qua.

## Success Criteria

1. Trên máy sạch, `npm install && npm run build && npm start` chạy không lỗi và `http://127.0.0.1:4000` hiện app.
2. Server không nhận kết nối qua địa chỉ LAN của máy.
3. Không có file `.env`, server vẫn khởi động và `GET /api/health` trả 200.
4. Lần chạy đầu tạo `data.db`, `logs/`, `exports/` trong thư mục gốc; chạy lại không mất dữ liệu và không chạy lại migration cũ.
5. Thanh điều hướng có đúng 7 mục, đúng thứ tự, chữ và icon như design; mục đang mở có nền `#1E2330`; bấm từng mục tới đúng trang; mục Jira cuộn tới phần Jira của Tổng quan.
6. Ở chiều rộng 1440px và 800px, bố cục thanh điều hướng khớp hành vi trong design (dính cố định từ 900px, xuống dòng khi hẹp hơn).
7. `PATCH /api/settings` lưu được qua lần khởi động lại, và tab trình duyệt thứ hai nhận sự kiện `settings.changed` trong vòng 1 giây.
8. Tắt server rồi bật lại, giao diện tự kết nối lại WebSocket mà không cần tải lại trang.
9. Mỗi thành phần dùng chung có test và dùng được bằng bàn phím.
10. `npm test`, `npm run typecheck`, `npm run lint` đều sạch.

## Out of Scope (Deferred)

- Nội dung của 6 màn hình: thuộc các module sau.
- Nhận Claude Code hooks tại `/hooks/claude`: thuộc `sessions`.
- Dữ liệu mẫu của từng màn hình: mỗi module tự đăng ký.
- Đóng gói thành app cài đặt (installer, tự chạy khi mở máy): không có trong design.
- Nút "Đổi thư mục" ở Cài đặt: thuộc `settings`.

## Open Questions

1. Bạn có file `support.js` của prototype hoặc ảnh chụp 6 màn hình không? Có thì tôi so được bằng ảnh; không có thì tôi so bằng giá trị style trong mã nguồn prototype.

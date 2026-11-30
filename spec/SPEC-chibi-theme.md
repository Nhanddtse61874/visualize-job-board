# Spec Delta: Dev Cockpit · `chibi-theme` — theme Chibi

Status: implemented (30/11/2026)

Design: canvas "Dev Cockpit · Module hóa & theme Chibi", hàng B (B1 Module & cài đặt Chibi, B2 Agent & phase Chibi, B3 Bộ nhân vật, B4 Hiệu ứng, cùng hai component Chibi và Cảnh hoạt động), duyệt 30/11/2026. Làm sau `modules` (`spec/SPEC-modules.md`).

## Objective

Người dùng thấy giao diện hiện tại nhàm và đại trà, muốn thêm một theme dễ thương để nhìn trạng thái agent cho trực quan. Theme mới được **thêm vào**, theme hiện tại giữ nguyên.

## Current Behavior

- Chỉ có một giao diện: nền tối, font Inter. Màu viết cứng trong chuỗi style copy từ prototype và đi qua `css()` (`apps/web/src/lib/css.ts`): 76 mã màu hex và khoảng 100 giá trị `rgba(...)`.
- Trạng thái agent và phase hiện bằng chấm màu và chip chữ (`apps/web/src/lib/design.ts`).

## New Behavior

### Chọn theme

- `Settings` thêm nhóm `appearance: { theme: 'default' | 'chibi' }`, mặc định `'default'`. Lưu ở server như các cài đặt khác, nên mở lại hay mở ở tab khác vẫn đúng theme.
- Có hai chỗ để đổi: nút "Giao diện: Mặc định / Chibi" ở cuối menu trái, và thẻ "Giao diện" trong phần Dùng chung của Module & cài đặt (hai ô xem trước).
- Đổi theme có hiệu lực ngay, không tải lại trang.

### Lớp vỏ Chibi (mọi trang)

- Nền pastel tím nhạt, thẻ trắng có bóng lệch dưới như sticker, bo góc lớn hơn, nút và chip dạng viên thuốc.
- Font: Baloo 2 cho tiêu đề, Nunito cho chữ thường, JetBrains Mono giữ nguyên. Tải cùng link Google Fonts đang có cho Inter.
- Bố cục, chữ và số liệu của mọi trang giữ nguyên.
- **Cơ chế:** `css()` thay mỗi màu, font và bo góc trong chuỗi style bằng biến CSS có giá trị dự phòng là chính giá trị gốc, ví dụ `#8A93A2` thành `var(--dc-8A93A2, #8A93A2)`. Theme mặc định không khai báo biến nào nên trông y như hiện nay. Theme Chibi khai báo bảng giá trị thay thế trên `:root[data-theme="chibi"]`. Nhờ vậy chuỗi style của prototype vẫn giữ nguyên văn như CLAUDE.md yêu cầu.

### Nhân vật chibi

- Component `Chibi` vẽ bằng SVG, theo B3. Có 8 nhân vật:
  - 4 agent của dashboard: Supervisor, Scribe, Planner, Assistant
  - 4 vai AIDD: Team Lead, Design, Develop, QA
- Có 6 trạng thái:

  | Trạng thái | Khi nào |
  |---|---|
  | `idle` | Agent bật, đang rảnh, hoặc phase chưa tới lượt |
  | `working` | Đang chạy |
  | `waiting` | Chờ bạn duyệt hoặc xác nhận |
  | `error` | Lỗi |
  | `done` | Xong |
  | `sleep` | Agent hoặc module tắt |

- Chuyển động theo trạng thái:
  - rảnh: thở nhẹ
  - đang chạy: nhún theo nhịp
  - chờ bạn: vẫy tay
  - lỗi: run
  - xong: nhảy lên
  - đang tắt: thở chậm
- Chỉ hiện ở theme Chibi:
  - thẻ module có agent riêng, popup cài đặt, Agent dùng chung (Module & cài đặt)
  - mỗi phase của mỗi lần chạy, khối "Cần bạn" (Agent & phase)
  - phase đang chạy (Tổng quan)
- Nhân vật là tranh tự vẽ, không dựa trên nhân vật có bản quyền nào.

### Cảnh hoạt động

- Component `ChibiScene`, theo B4. Phase hoặc agent ở trạng thái `working` hiện cảnh thay cho nhân vật đứng yên:

  | Vai / agent | Cảnh |
  |---|---|
  | Develop | Ngồi gõ laptop, màn hình hắt sáng, ký hiệu code bay lên |
  | Planner | Vẽ plan lên bảng trắng, dòng xong có dấu tích |
  | Scribe | Ghi sổ, bút lông chạy trên trang |
  | Supervisor | Đóng dấu chấm grade, hiện dấu đạt và bậc PE |
  | Assistant | File bay từ inbox vào thư mục Họp, Ghi chú, 1on1 |
  | Team Lead | Rã ticket thành sticky note trên bảng ghim |
  | Design | Vẽ wireframe lên giá vẽ |
  | QA | Kính lúp quét test-report, từng test hiện đạt hoặc lỗi |

- **Mệt sau 90 phút:** khi phase hoặc lần chạy đã chạy quá 90 phút (tính từ `startedAt` của phase hay lần chạy, theo `Clock`):
  - mí mắt sụp, có quầng thâm, đầu gật gù chậm
  - cảnh code có thêm cốc cà phê bốc khói và đồng hồ ghi thời gian đã chạy
- Người dùng bật "giảm chuyển động" trong hệ điều hành (`prefers-reduced-motion`) thì mọi chuyển động dừng, nhân vật đứng yên ở trạng thái của mình.

### Trợ năng

- Mỗi nhân vật và cảnh có `role="img"` và nhãn tiếng Việt nói ai đang làm gì, ví dụ "Develop đang code, đã làm 1 giờ 12 phút, có vẻ mệt".
- Chữ trên nền pastel đạt tương phản 4.5:1.

## Success Criteria

1. Theme mặc định không đổi một điểm ảnh nào: ảnh chụp e2e của mọi trang trước và sau thay đổi giống nhau.
2. Chọn Chibi ở menu hoặc ở thẻ Giao diện thì mọi trang đổi ngay. Tải lại trang hay mở tab khác vẫn là Chibi.
3. Ở Chibi, chế độ demo hiện đúng B1 (Module & cài đặt) và B2 (Agent & phase). PROJ-142 Develop hiện cảnh code. PROJ-147 Develop chờ bạn. PROJ-149 QA lỗi.
4. Một phase chạy quá 90 phút (đồng hồ giả trong test) hiện biến thể mệt. Từ 90 phút trở xuống thì không.
5. Có unit test cho phần chọn nhân vật, trạng thái, cảnh và cờ mệt từ dữ liệu. Có e2e chụp toàn trang ở Chibi cho Tổng quan, Agent & phase, Module & cài đặt.
6. Bật `prefers-reduced-motion` trong Playwright thì không còn phần tử nào chuyển động.
7. Không có màu nào trong theme Chibi làm chữ dưới tương phản 4.5:1. Kiểm bằng script so cặp màu chữ và nền của bảng thay thế.

## Boundaries (thay đổi so với spec gốc)

- **Luôn làm:** giữ nguyên văn chuỗi style của prototype; mọi thay đổi màu của Chibi nằm trong một bảng thay thế duy nhất.
- **Hỏi trước:** thêm thư viện animation. Mặc định không thêm: dùng SVG và CSS.
- **Không làm:** đổi màu hay bố cục của theme mặc định; dùng nhân vật, hình ảnh có bản quyền.

## Out of Scope (Deferred)

- Theme thứ ba, cho người dùng tự chỉnh màu.
- Nhân vật cho các màn hình không có agent: Việc cá nhân, Grade roles, Lịch họp chỉ có lớp vỏ pastel.
- Âm thanh đi kèm hiệu ứng.

## Quyết định (30/11/2026)

1. Ngưỡng mệt là 90 phút, chung cho mọi vai (canvas B4 đã cập nhật: "Phiên trên 90 phút", ví dụ "1 giờ 42 phút").
2. Trên Tổng quan, khung "Phase đang chạy" dùng nhân vật nhỏ ở trạng thái `working`. Cảnh đầy đủ chỉ hiện ở Agent & phase.

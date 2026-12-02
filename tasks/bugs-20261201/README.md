# Đợt sửa lỗi 01/12/2026 — branch `bugs_20261201`

Kế hoạch chi tiết của từng ticket nằm cạnh file này. File này là phần **điều phối chung**: thứ tự làm, quy tắc chung và các điểm **sửa đổi** so với kế hoạch gốc. Khi file này và kế hoạch ticket khác nhau, **file này thắng**.

## Thứ tự (làm tuần tự, mỗi đợt xong trọn mới sang đợt sau)

| Đợt | Ticket | Kế hoạch | Ghi chú |
|---|---|---|---|
| 1 | KAN-19, KAN-28, KAN-30 | `KAN-19.md` + mục KAN-28, KAN-30 dưới đây | Popup chọn thư mục dùng chung (KAN-22 dùng lại) |
| 2 | KAN-24, KAN-27 | `KAN-24.md` + mục KAN-27 dưới đây | |
| 3 | KAN-26, KAN-29, KAN-31 | `KAN-26.md` + mục KAN-29, KAN-31 dưới đây | |
| 4 | KAN-25 | `KAN-25.md` | Đụng Lịch họp, Agent & phase (sau đợt 3), Grade 1on1, Việc cá nhân |
| 5 | KAN-20, KAN-21, KAN-32 | `KAN-20-21.md` + mục KAN-32 dưới đây | Sau KAN-25 (cùng màn Việc cá nhân) |
| 6 | KAN-22, KAN-23 | `KAN-22-23.md` + sửa đổi dưới đây | Dùng popup chọn thư mục của đợt 1, pager 1on1 của đợt 4 |

Mỗi kế hoạch được viết trên code của `main`. Trước khi sửa một file, đọc lại bản hiện tại: các đợt trước có thể đã đổi nó. Số dòng trong kế hoạch chỉ để tham khảo.

## Quy tắc chung

- Làm theo `CLAUDE.md`.
- **Design:** sửa `design/prototype/*.dc.html` trước, rồi mới mirror sang `apps/web`. Đợt này người dùng yêu cầu thay đổi design, nên được phép sửa các bản sao này, dù `spec/SPEC-foundation.md` (mục Boundaries) ghi là không được. Ghi mỗi điểm khác với design gốc vào bảng "Điểm lệch" của `spec/capability-map.md`, theo dạng các dòng có sẵn, kèm "(bạn yêu cầu 01/12/2026, KAN-xx)".
- **Id migration** (`apps/server/src/db/database.ts` áp theo tập id đã chạy, nên chỉ cần duy nhất):
  - KAN-22/23: `0034_grade_config`, `0035_grade_req_notes`
  - KAN-26: `0090_phase_reviews`
  - KAN-20/21: không có migration
  - Cần thêm id thì dùng `0091_…` trở lên, sau khi grep để chắc chưa ai dùng.
- **Commit:** nhỏ, mỗi bước kiểm được một commit. Message tiếng Anh theo kiểu của `git log` (`fix(settings): …`, `feat(jira-board): …`), có mã ticket ở cuối dòng đầu, ví dụ `fix(settings): pick folders in an in-page dialog (KAN-19)`. Kết thúc message bằng dòng:
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`
  Không push.
- **Xong một đợt** khi cả 5 lệnh đều sạch: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, rồi `npm run test:e2e`. `npm test` chạy từ PowerShell, không chạy từ Git Bash. Baseline trên `main`: 640 unit, 87 e2e, tất cả pass.
  - Không được xoá, bỏ qua hay nới một test đang fail cho qua.
  - Test cũ phải đổi vì hành vi đổi theo ticket thì sửa, và nêu lý do trong commit.
- **Không làm ngoài phạm vi:** chỉ sửa những gì kế hoạch và file này yêu cầu. Gặp lỗi khác thì ghi vào báo cáo cuối, không sửa.

## Sửa đổi và phần bổ sung theo ticket

### KAN-28 (đợt 1): chỉ nhận Origin của chính dashboard

`apps/server/src/security/local-only.ts`: hiện guard nhận mọi `localhost:*`. Từ KAN-19, API nhận đường dẫn thư mục từ trình duyệt và liệt kê thư mục, nên phải siết lại.

Request được nhận khi Host là local (như cũ) **và** thoả một trong các điều sau:
- không có `Origin`;
- `Origin` cùng origin với chính request: hostname là local và **cổng của Origin bằng cổng trong Host**;
- `Origin` là Vite dev server: hostname local, cổng `5173` (`apps/web/vite.config.ts`). Proxy của Vite giữ nguyên Origin của trình duyệt.

Không cần cấu hình mới.

Test trong file test sẵn có của guard (hoặc file mới cạnh nó):
- cùng cổng thì được nhận;
- cổng 5173 thì được nhận;
- `http://localhost:3000` khi server ở cổng khác thì bị 403;
- không có Origin thì được nhận;
- Host lạ thì bị 403.

Kiểm tra e2e, `startTestServer()` và test WebSocket `/ws` vẫn chạy.

Ghi vào `spec/SPEC-foundation.md`, phần bảo mật / local-only.

### KAN-30 (đợt 1): dùng `Clock` thay `new Date()`

- `apps/server/src/modules/jira/jira.service.ts`: thời điểm đồng bộ (dòng có `this.replace(issues, new Date())`) lấy từ `Clock` được truyền vào constructor. Nếu service đã có `clock` thì dùng, chưa có thì thêm vào constructor và nối ở `app.ts`. Test truyền `FakeClock` hoặc clock giả sẵn có.
- `apps/server/src/modules/teams/teams.service.ts`: `scannedAt` và giá trị mặc định `now` của `rescan` lấy từ `Clock`.
- Grep thêm `new Date()` trong `apps/server/src/modules/**` (trừ file test). Chỗ nào là "thời điểm hiện tại" của nghiệp vụ thì chuyển sang `Clock`. Chỗ nào chỉ là parse hay format một giá trị có sẵn thì để nguyên. Liệt kê các chỗ đã đổi trong báo cáo.

### KAN-27 (đợt 2): request Jira không chồng lên nhau

1. **Server** (`apps/server/src/modules/jira/jira.service.ts`):
   - `projectIssues(...)` và `description(key)` gộp request đang chạy theo khoá: project scope và issue key. Dùng `Map<string, Promise<…>>`, xoá khoá trong `finally`.
   - Cache khi thành công giữ như cũ.
   - Test: gọi song song N lần với source giả đếm số lần gọi thì chỉ gọi một lần. Lỗi thì lần gọi sau gọi lại được.
2. **Web**:
   - `apps/web/src/lib/use-resource.ts`: mỗi lần tải dùng một `AbortController`. Tải mới, đổi URL hay unmount thì huỷ request cũ. Lỗi `AbortError` không được hiện thành lỗi.
   - `api.*` (`apps/web/src/lib/api.ts` hoặc tương đương) nhận `signal` tuỳ chọn.
   - `JiraPage.tsx`: tải mô tả ticket thì huỷ request mô tả trước khi đổi ticket.
   - Test unit cho `useResource`, theo mẫu test hook hiện có nếu có, hoặc `@testing-library/react`: request cũ bị huỷ, kết quả cũ không ghi đè kết quả mới.
3. **Spec:** `spec/SPEC-jira.md`, phần "Quyết định": một dòng về gộp request và huỷ request cũ.

### KAN-29 (đợt 3): PLAN và GRADE "Chờ bạn" khi đề xuất còn chờ

Làm cùng đợt và theo cùng mô hình trạng thái của KAN-26 (`KAN-26.md` mục 6, dòng 1-2 và 6).

- **Lần chạy PLAN:**
  - Đề xuất của Planner còn "Chờ bạn duyệt" thì lần chạy ở trạng thái **"Chờ bạn"**, không phải "Hoàn tất". END ghi "Chờ bạn duyệt" (`tasks-plan.service.ts`, chỗ tạo đề xuất).
  - Áp dụng thì "Hoàn tất", END "Bạn đã duyệt · plan vN" như hiện có.
  - "Bỏ đề xuất" thì "Hoàn tất", END "Bạn đã bỏ đề xuất".
- **Lần chạy GRADE:**
  - Còn đề xuất điểm chưa "Chấp nhận" thì "Chờ bạn".
  - Chấp nhận hết, hoặc đề xuất bị thay bằng lần chạy mới, thì "Hoàn tất".
  - Nếu cách lưu hiện tại không cho biết một lần chạy GRADE còn đề xuất chờ hay không, thì chỉ làm phần PLAN và ghi rõ lý do trong báo cáo. Không thêm cơ chế lớn.
- **Nhãn lần chạy:** lần chạy đã có phase "Hoàn tất" nhưng phase sau chưa chạy thì không được mang nhãn "Chưa bắt đầu" (`packages/shared/src/agent-runs.ts`). Dùng nhãn của phase gần nhất đã xong, hoặc nhãn sẵn có gần nghĩa nhất trong `Agents.dc.html`. Nếu cần chữ mới thì thêm vào `Agents.dc.html` trước.
- **Design:** `Agents.dc.html` cần có mẫu PLAN "Chờ bạn" và END "Chờ bạn duyệt".
- **Test:** unit cho các chuyển trạng thái trên.

### KAN-31 (đợt 3): hạn chờ cho agent của dashboard

`apps/server/src/llm/claude-agent-sdk.client.ts`:
- Mỗi `complete()` tạo một `AbortController` và truyền vào `options.abortController` của `query` trong `@anthropic-ai/claude-agent-sdk`. Kiểm tên option trong file `.d.ts` của SDK trong `node_modules`.
- Hạn chờ (sửa sau khi review): 10 phút im lặng (mỗi tin nhắn của SDK đặt lại đồng hồ, `INACTIVITY_TIMEOUT_MS`) và trần 2 giờ (`MAX_REQUEST_MS`), inject được qua constructor để test; lần đánh giá Grade mẫu chạy 19 phút nên hạn tổng 20 phút là quá chặt.
- Hết hạn: abort, rồi ném `LlmTimeoutError('Agent không phản hồi trong 10 phút' | 'Agent chạy quá 2 giờ nên bị dừng')`; agent-runner không chạy lại lỗi này. Xoá timer trong `finally`.
- `agent-runner.ts` đã biến `LlmError` thành lần chạy lỗi và nhả cờ đang chạy. Kiểm lại điều đó, kể cả các cờ "đang chạy" riêng của grade, meetings và tasks-plan: chúng phải được nhả khi `complete()` ném lỗi.
- Không áp hạn chờ cho `apps/server/src/modules/sessions/session-messenger.ts`, vì đó là session Claude Code thật của người dùng.
- **Test:** client giả, hoặc test của chính `ClaudeAgentSdkClient` với `query` được mock nếu cấu trúc cho phép. Kiểm: treo thì báo lỗi sau hạn, lần chạy ở trạng thái "Lỗi", cờ đang chạy được nhả. Dùng fake timer của Vitest.

### KAN-32 (đợt 5): note họp nhiều dòng không bị nối thành một dòng

Lỗi nằm ở `apps/server/src/modules/meetings/meetings.service.ts`, nhánh `if (source === 'note')`. Ở đó các dòng bị nối bằng `join(' ')` và `material.replace(/\s+/g, ' ')`. Sửa như sau:

- **Dòng log:**
  - Lấy các dòng Scribe đã sửa (`output.lines`, bỏ dòng rỗng).
  - Nếu Scribe trả ít hơn 2 dòng mà note gốc có nhiều dòng, tách note gốc theo xuống dòng thay vì dùng kết quả của Scribe. Bỏ dòng rỗng, bỏ dấu đầu dòng `-`/`*`/`1.` bằng helper `planLines()` của KAN-20 nếu nó nằm ở `packages/shared`; nếu không, dùng helper tương đương đặt ở `packages/shared`.
  - Mỗi ý là một dòng log `{ time: 'note', speaker: 'Bạn', text }`.
- **Tóm tắt:** `sections = [{ title: NOTE_SUMMARY_TITLE, items: <các ý> }]`.
- **Note một dòng:** kết quả giữ y như cũ.
- **Hiển thị:** kiểm tra cả file log `.md` lẫn màn Lịch họp khi có nhiều dòng `note`. Nếu giao diện cần đổi để hiện nhiều dòng note, sửa `Meetings.dc.html` trước.
- **Test** trong `meetings.test.ts` (hoặc file test của service):
  - note 3 dòng cho 3 dòng log và 3 ý tóm tắt;
  - note 1 dòng giữ nguyên như cũ;
  - Scribe trả 1 dòng cho note 3 dòng thì vẫn ra 3 dòng.

### KAN-22/23 (đợt 6): bỏ ánh xạ Jaccard

Bỏ D5 (ánh xạ yêu cầu cũ sang mới bằng độ giống câu chữ, Jaccard ≥ 0,5). Thay bằng **khoá ổn định do trình sửa giữ**:
- Mỗi yêu cầu trong bản nháp mang `origKey`: khoá hiện tại của nó lúc tải vào trình sửa. Yêu cầu mới thêm thì không có `origKey`.
- Server ánh xạ theo `origKey`:
  - còn trong bản lưu thì dữ liệu đi theo khoá mới, dù câu chữ hay vị trí đổi;
  - không còn thì bị xoá (dữ liệu bị dọn);
  - không có `origKey` thì là yêu cầu mới.
- Áp dụng giống vậy cho topic, bậc và track nếu khoá của chúng dựa trên vị trí hoặc tên.
- Hết heuristic: thông báo "Lưu sẽ bỏ …" liệt kê chính xác những gì có `origKey` mà không còn trong bản lưu.
- Xoá các test Jaccard khỏi kế hoạch. Thay bằng test:
  - sửa câu chữ thì giữ dữ liệu;
  - đổi thứ tự thì giữ dữ liệu;
  - xoá thì mất dữ liệu;
  - thêm mới thì không có dữ liệu.

Trình sửa phải dùng popup chọn thư mục `FolderPickerDialog` của đợt 1, không tự làm cái khác.

## Báo cáo cuối của mỗi đợt

- Danh sách commit.
- Kết quả 5 lệnh, kèm số test.
- Những gì lệch so với kế hoạch và lý do.
- Lỗi khác gặp phải nhưng không sửa.

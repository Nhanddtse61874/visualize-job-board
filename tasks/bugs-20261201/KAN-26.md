# KAN-26 — [UX] Agent & phase: agent chạy xong tự hiện "Hoàn tất" dù bạn chưa duyệt

Ticket (nguyên văn): "Phần hiển thị agent & phase - khi agent chạy xong tự hiển thì done nhưng mà tôi chưa approve hay gì - hơi confuse - cần ý tưởng"

Branch: `bugs_20261201`. Ticket liên quan: KAN-18 (đếm lần chạy bỏ qua bộ lọc, câu báo trống sai ngữ cảnh) cùng sửa màn này. KAN-26 không đụng `runCount` hay `noRuns`, nhưng có đổi các con số trong `e2e/agents.spec.ts` (xem mục 7.3).

Quy ước khi làm: theo `CLAUDE.md`. Sửa design trong `design/prototype/` trước, rồi mới sửa app. Chạy `npm test` từ PowerShell. Định nghĩa "xong" ở bước 11.

---

## 1. Hiện trạng và nguyên nhân gốc

### 1.1 Chữ "Hoàn tất" đến từ đâu

Nguồn trạng thái chung là hook `Stop` của Claude Code. Hook này nghĩa là "Claude trả lời xong lượt này, đang chờ bạn gõ tiếp". Session vẫn mở. Hook không có nghĩa là bạn đã nhận kết quả.

- `apps/server/src/modules/sessions/sessions.service.ts:328-331`: `Stop` đặt `turn = 'stopped'`, `stopped_at = now`.
- Không có hook: trạng thái lấy từ transcript (`:417-423`).

| Loại lần chạy | Code quyết định trạng thái | Kết quả hiện nay |
|---|---|---|
| Phase AIDD (session tên `<ticket> · <agent>`) | `aidd-conventions.ts:153-160` `phaseStateOf`: `turn` khác `running` và `failed` thì trả `'done'`. Gọi ở `run-builder.ts:218-221`. | Agent vừa dừng lượt là phase thành "Hoàn tất". |
| Bàn giao AIDD giữa hai phase | `run-builder.ts:246-258`: chỉ `waiting` khi `waitsForUser` (A7, `aidd-conventions.ts:149,163-170`), tức có notification `idle_prompt`/`permission_prompt`… và session còn mở. | Node của phase vẫn ghi "Hoàn tất", chỉ thẻ bàn giao ghi "Chờ bạn xác nhận". |
| Phase cuối của lần chạy (QA, Team Lead của ticket cha, agent lạ cuối danh sách) | Không có bàn giao sau phase cuối (`packages/shared/src/agent-runs.ts:86-87`: `handoffs` có `phases.length - 1` phần tử). | Không bao giờ "chờ bạn". `runStateOf` (`agent-runs.ts:172-178`) trả `done`, nên lần chạy thành "Hoàn tất" (`:183`). |
| Session "Giao cho agent" (session Claude Code tên `PROJ-150` hoặc `PR #218`) | `run-builder.ts:363` `phaseStateOf(session, false)`, một phase, không có bàn giao. | Agent dừng lượt (kể cả khi đang hỏi bạn hoặc chờ bạn review) là "Hoàn tất" ngay. Đây gần như chắc chắn là trường hợp người dùng thấy: plugin AIDD thật chưa có, còn "Giao cho agent" đặt tên session theo ticket (`assign.service.ts:306`, `:336`). |
| Agent của dashboard (Supervisor, Scribe, Planner, Assistant) | `own-runs.service.ts:156-174` `finish` ghi `status = 'done'`. `agent-runner.ts:205` gọi khi Claude trả JSON hợp lệ. `run-builder.ts:73` dùng thẳng. | Đúng là xong: việc chỉ đọc, kết quả có cấu trúc đã được lưu vào màn sở hữu nó. |

Những chỗ hiện "xong" từ trạng thái này:

- Màn Agent & phase:
  - `apps/web/src/pages/agents/agents.view.ts:73-80`: pill, chấm, chú thích "Hoàn tất".
  - `:726-737`: KPI "Chờ bạn xác nhận" chỉ đếm bàn giao.
  - Đường vào END màu xanh khi `runStateOf === 'done'`.
- Tổng quan:
  - `agent-runs-adapters.ts:90-92`: "Hoàn tất · <END>" trên thẻ Jira.
  - `:180-188`: "Hoàn thành hôm nay · bởi agent".
- Màn Jira: `jira-board.service.ts:41-45` cho ra `done`, hiện là "Hoàn thành" / "Xong".
- Thông báo: `notification-rules.ts:42-49` báo "Phase hoàn thành".
- Theme Chibi: `apps/web/src/components/chibi/agent-look.ts:24-30` cho tâm trạng `done` (nhân vật nhảy mừng).

### 1.2 Design đã có khái niệm "chờ bạn", nhưng chỉ cho bàn giao AIDD

- `design/prototype/Agents.dc.html`:
  - `:388-389`: `S.waiting = 'Chờ bạn'`.
  - `:639`: chú thích đã có "Chờ bạn".
  - `:500`: `HC.waiting = 'Chờ bạn duyệt'`.
  - `:523-525` và `:194`: thẻ "Chờ bạn xác nhận → …" và nút "Mở session để xác nhận".
  - `:279`: dòng "AIDD đang chờ bạn xác nhận bàn giao cho … trong session này".
  - `:633`: KPI "Chờ bạn xác nhận".
- `Main.dc.html`:
  - `:493`: mục "Cần bạn xử lý" loại `approve` ("PROJ-147 · Design xong, chờ bạn xác nhận bàn giao → Develop").
  - `:395`: thẻ "Phase đang chạy" trạng thái `waiting`.
- `Jira.dc.html:423`: phase Design của PROJ-147 có trạng thái `waiting` ("Chờ bạn"). Vậy design đã coi phase xong mà đang chờ bạn là "Chờ bạn", không phải "Hoàn tất". App lại dựng node đó là "Hoàn tất" (`agent-runs.demo.ts:141`).
- `AgentsChibi.dc.html`:
  - `:149`: `STATE.waiting` ("Chờ bạn", tâm trạng `waiting`).
  - `:159-160`, `:214-215`: khối "Cần bạn" với "Chờ bạn duyệt".

Thiếu: chưa có trạng thái "chờ bạn" cho phase cuối và cho lần chạy một phase. Chưa có cách nào để bạn nói "tôi đã xem, được rồi".

### 1.3 Loại nào cần bạn duyệt

- **Cần duyệt:**
  - Phase cuối của lần chạy AIDD.
  - Team Lead của ticket cha khi chưa có sub-task nào chạy.
  - Session "Giao cho agent".

  Agent ở đây sửa repo, mở PR, viết nhận xét nháp. Kết quả là của bạn để xem.
- **Xác nhận trong session AIDD (đã có, A7):** phase giữa. AIDD hỏi bạn trong session rồi mới tạo session cho phase sau. Dashboard không bàn giao thay AIDD được.
- **Xong thật khi agent dừng:** bốn agent của dashboard. Kết quả của chúng được duyệt ở màn sở hữu: đề xuất Planner ở Việc cá nhân, đề xuất điểm ở Grade. Xem mục 6.

---

## 2. Ý tưởng và quyết định

### 2.1 Các phương án

1. **Chỉ đổi chữ:** "Hoàn tất" thành "Agent xong".
   - Rẻ.
   - Nhưng chỉ số, "Cần bạn xử lý", thông báo và màn Jira vẫn coi là xong, và không có chỗ để bạn xác nhận.
2. **Trạng thái suy ra, không lưu gì:** "Chờ bạn" cho tới khi session đóng, phase sau chạy hoặc PR merge.
   - Không cần bảng mới.
   - Nhưng session transcript-only (không có hook) không bao giờ "đóng".
   - Đóng terminal bằng nút X có thể không phát `SessionEnd`, nên mục treo mãi.
   - Bạn không có cách nói "được rồi".
3. **Chọn: "Chờ bạn" + nút "Duyệt kết quả" lưu trên dashboard + các tín hiệu ngầm.**
   - Phase cuối (và lần chạy một phase) dừng mà chưa được chấp nhận thì là "Chờ bạn".
   - Bạn bấm "Duyệt kết quả" ở panel session, hoặc một tín hiệu cho thấy việc đã đi tiếp (xem 2.2), thì thành "Hoàn tất".
   - Phase giữa của AIDD vẫn theo A7: "Chờ bạn" khi AIDD đang hỏi bạn trong session.
4. **Ghi file duyệt vào `.planning/<ticket>/` cho plugin AIDD đọc:**
   - Plugin thật chưa có, quy ước chưa biết (`aidd-conventions.ts`, A1–A11 chưa kiểm chứng).
   - Design nói dashboard "chỉ đọc" `.planning/`.
   - Ghi vào repo của bạn sinh thay đổi git.
   - Để sau, khi có plugin.

**Quyết định: phương án 3.** Lý do:

- Dùng lại đúng trạng thái và màu design đã có ("Chờ bạn", `#F2B33D`, KPI "Chờ bạn xác nhận", mục `approve` ở "Cần bạn xử lý").
- Không giả vờ điều khiển AIDD.
- Lịch sử không đổi.
- Mọi chỗ đang đếm `waiting` (Tổng quan, Jira, Chibi, bộ lọc "Chờ bạn") tự đúng theo.

### 2.2 Quy tắc trạng thái mới

Chỉ áp dụng cho phase có session đã dừng bình thường (`turn = 'stopped'`). `running`, `failed`, `pending`, `skipped` giữ nguyên.

| Phase | Trạng thái |
|---|---|
| Phase giữa (còn phase sau trong lần chạy), phase sau đã có session | Hoàn tất (như cũ, A8) |
| Phase giữa, AIDD đang hỏi bạn trong session (A7, chưa có phase sau) | **Chờ bạn** (mới; trước là "Hoàn tất" kèm thẻ "Chờ bạn xác nhận") |
| Phase giữa, còn lại | Hoàn tất (như cũ) |
| Phase cuối, hoặc lần chạy một phase | **Chờ bạn** cho tới khi được chấp nhận, rồi Hoàn tất |

Phase cuối được chấp nhận khi có **một** trong các điều sau:

1. Bạn bấm "Duyệt kết quả" sau lần dừng gần nhất của session (`approvedAt >= stoppedAt`).
2. Một phase khác của cùng lần chạy bắt đầu hoặc được chạy lại sau lần dừng đó: AIDD đi tiếp hoặc trả việc về. Với Team Lead của ticket cha: một sub-task của ticket đã có session.
3. Bạn đóng session (`SessionEnd`, cờ `ended`).
4. PR của ticket đã merge, hoặc ticket đã Done trên Jira (`statusCategory === 'done'`).
5. Phase dừng trước khi tính năng này có. Mốc là KV `agent-runs.reviews-since`, ghi một lần lúc server mới khởi động lần đầu sau khi cập nhật.

Agent của dashboard giữ nguyên ("Hoàn tất" khi `finish`).

### 2.3 "Duyệt" nghĩa là gì

- Chỉ là một dấu trên dashboard, lưu trong SQLite: bảng `phase_reviews`, khóa là session id, giá trị là lúc duyệt.
- Không ghi file, không nhắn vào session, không đổi Jira hay GitHub, không báo gì cho AIDD.
- Header "trang này chỉ hiển thị" vẫn đúng với AIDD và giữ nguyên văn.
- Phase đang chờ AIDD xác nhận trong session (A7) **không** có nút "Duyệt kết quả". Xác nhận ở đó (nút "Mở session để xác nhận" có sẵn). Server từ chối duyệt phase này (400).

### 2.4 Yêu cầu làm lại

- Không thêm nút. Dùng ô "Nhắn cho agent" có sẵn: tin nhắn tiếp tục session qua SDK.
- Session chạy lại (`UserPromptSubmit` → "Đang chạy"). Khi dừng lần sau, phase lại "Chờ bạn": dấu duyệt cũ sớm hơn lần dừng mới.
- Dòng gợi ý cạnh nút nói rõ điều này: "Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent".

### 2.5 Lịch sử sau khi cập nhật

- Phase đã dừng trước mốc `agent-runs.reviews-since` vẫn "Hoàn tất" như trước.
- Session cũ mà PR đã merge, ticket đã Done hoặc session đã đóng cũng vậy.
- Lần chạy của agent dashboard không đổi.
- Chỉ phase dừng sau khi cập nhật mới cần duyệt.

---

## 3. Thay đổi design (làm trước, trong `design/prototype/`)

### 3.1 `Agents.dc.html`

1. **Mẫu dữ liệu PROJ-147** (`:316-318`): phase Design đổi `ph('design', 'done', …)` thành `ph('design', 'waiting', …)`. Khớp với `Jira.dc.html:423`.
2. **Lần chạy mẫu mới**, chèn ngay sau lần chạy `r12` (`:330-332`), trước `as1` (`:333`):
   ```js
           { id: 'cc1', team: 'Cá nhân', plugin: 'claude-code', key: 'PROJ-151', title: 'Cập nhật tài liệu deploy', type: 'Task', date: '20/11', end: 'Chưa có PR',
             phases: [ph('claude', 'waiting', { start: '09:30', time: '6m', tokens: '95k', cost: '$0.48', ctx: 11, out: ['deploy-guide.md'] })], handoffs: [] },
   ```
   - Câu chuyện: bạn "Giao cho agent" ticket tài liệu PROJ-151 (Thấp, To Do trong Main/Jira).
   - Claude Code làm xong lúc 09:36 và chờ bạn xem.
3. **`ROLE`** (`:377-386`): thêm vai của session "Giao cho agent", màu và icon lấy từ `apps/server/src/modules/agent-runs/roles.ts:65-74`. Không thêm vào `roster` (`:638`).
   ```js
         claude: { name: 'Claude Code', model: 'Opus 5.5', c: '#5FD49C', icon: 'M4 17l6-6-6-6 M12 19h8', task: 'làm việc được giao trong repo' }
   ```
4. **`runStatus`** (`:393-399`), dòng đầu thành:
   ```js
         if (r.handoffs.some(function (h) { return h.st === 'waiting'; }) || r.phases.some(function (p) { return p.st === 'waiting'; })) return 'waiting';
   ```
5. **`curPhaseLabel`** (`:400-406`), nhánh `waiting` thành:
   ```js
         if (s === 'waiting') { var i = r.handoffs.findIndex(function (h) { return h.st === 'waiting'; }); if (i >= 0) return 'Chờ xác nhận bàn giao → ' + ROLE[r.phases[i + 1].role].name; var w = r.phases.filter(function (x) { return x.st === 'waiting'; })[0]; return ROLE[w.role].name + ' xong · chờ bạn duyệt'; }
   ```
6. **`pickRun`** (`:428`): mở lần chạy tại phase đang chờ bạn:
   ```js
   … var idx = r0.phases.findIndex(function (p) { return p.st === 'running' || p.st === 'failed' || p.st === 'waiting'; }); …
   ```
7. **Dòng thời gian** (`:550-559`): thêm ngay sau dòng `if (p.st === 'failed') …`:
   ```js
         if (p.st === 'waiting' && i === P - 1) events.push({ t: 'bây giờ', who: role.name, c: '#F2B33D', text: 'đã xong, chờ bạn duyệt kết quả' + (p.out.length ? ': ' + p.out.join(', ') : '') + '.' });
   ```
   Phase giữa đang chờ (PROJ-147 Design) đã có dòng "đã xong, AIDD chờ bạn xác nhận…" từ bàn giao, nên không thêm.
8. **Chat** (`:578`): `if (p0.st === 'done')` thành `if (p0.st === 'done' || p0.st === 'waiting')`.
9. **`sel`** (`:596-609`): thêm hai trường, ngay sau `approve: approveAt(pi),`:
   ```js
         canReview: p0.st === 'waiting' && pi === P - 1,
         review: function () { var rs = clone(self.state.runs); rs.filter(function (x) { return x.id === R.id; })[0].phases[pi].st = 'done'; self.setState({ runs: rs }); },
   ```
10. **Đếm KPI** (`:623-629`): "Chờ bạn xác nhận" đếm phase `waiting` thay cho bàn giao.
    - Trong `r.phases.forEach` thêm `if (p.st === 'waiting') counts.waiting++;`.
    - Bỏ dòng `r.handoffs.forEach(function (h) { if (h.st === 'waiting') counts.waiting++; });`.
11. **Hàng nút của panel session** (`:277-280`): thêm sau thẻ `sc-if` của `sel.canApprove`. Cùng kiểu inline style, màu đã có trong palette:
    ```html
    <sc-if value="{{sel.canReview}}" hint-placeholder-val="{{false}}"><button type="button" onClick="{{sel.review}}" style="height: 38px; padding: 0 14px; border-radius: 9px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer">Duyệt kết quả</button><span style="display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; color: #F2D08A; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.4)">Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent</span></sc-if>
    ```
    - Nút dùng màu của nút "Mở session để xác nhận" (`:194`) và khung của nút "Mở session" (`:278`).
    - Dòng gợi ý chép nguyên style của dòng "AIDD đang chờ…" (`:279`).

Kết quả trên canvas:

- Có 18 lần chạy. Trang 1 gồm PROJ-140, PROJ-146, PROJ-151, ASSIST, PROJ-138. Có 12 nhóm, 3 trang.
- KPI: "Lần chạy đang mở 6", "Chờ bạn xác nhận 2".
- PROJ-151 ghi "Claude Code xong · chờ bạn duyệt" (màu `#F2B33D`).
- Node Design của PROJ-147 ghi "Chờ bạn".

### 3.2 `Main.dc.html` (Tổng quan, cho khớp mẫu mới)

1. `:388` KPI "Phase đang chạy": `value: '4'`, `sub: '2 bàn giao chờ bạn xác nhận'`.
2. `:393-398` mảng `agents`: thêm thẻ cuối:
   ```js
         { name: 'PROJ-151 · Claude Code', model: 'Opus 5.5', task: 'PROJ-151', title: 'Cập nhật tài liệu deploy', s: 'waiting', p: 100, step: 'Xong · chờ bạn duyệt kết quả', time: '6m', cost: '$0.48', ctx: '11%', icon: I.layers }
   ```
3. `:452` thẻ Jira PROJ-151 đổi thành:
   ```js
   card('PROJ-151', 'Cập nhật tài liệu deploy', 'Thấp', 'waiting', 'Claude Code xong · chờ bạn duyệt', I.layers, 'Task')
   ```
   Thẻ PROJ-150 vẫn là mẫu "Giao cho agent".
4. `:492-497` "Cần bạn xử lý": chèn mục thứ hai, ngay sau mục PROJ-147:
   ```js
         { tag: 'Chờ bạn xác nhận', t: 'approve', when: '39 phút trước', title: 'PROJ-151 · Claude Code xong, chờ bạn duyệt kết quả', action: 'Xem kết quả' },
   ```
   Lúc này là 10:15, phase dừng lúc 09:36. Chuông giữ "Thông báo, 4 chưa đọc" (`:72`), không thêm thông báo mẫu.

### 3.3 `Jira.dc.html`

`:420` dòng PROJ-151 thành:

```js
      ['PROJ-151', 'Cập nhật tài liệu deploy', 'Task', 'Thấp', 'To Do', 'todo', 'waiting', 'Claude Code xong · chờ bạn duyệt', null, null, 'Bạn', null, { d: '20/11', p: [ph('Claude Code', 'Opus 5.5', 'waiting', '6m', '95k', '$0.48')] }],
```

KPI và biểu đồ tự tính lại. Không có chuỗi cứng nào cần sửa. PROJ-147 Design đã là `waiting` (`:423`).

### 3.4 `AgentsChibi.dc.html`: không sửa

- `STATE.waiting` đã có: chip "Chờ bạn", tâm trạng `waiting`.
- Theme Chibi trong app giữ bố cục của màn mặc định và chỉ gắn nhân vật vào node (`spec/SPEC-chibi-theme.md` "Bố cục, chữ và số liệu của mọi trang giữ nguyên"). Lane và khối "Cần bạn" của B2 không được dựng riêng, nên không có gì để sao lại.
- Quy tắc nhân vật giữ đúng B2: Design của PROJ-147 nhảy "Xong", Develop vẫy tay "Chờ bạn". Phase cuối chờ duyệt (PROJ-151) vẫy tay.

### 3.5 Chữ mới (tiếng Việt, dùng y nguyên ở mọi nơi)

| Chỗ | Chữ |
|---|---|
| Nút ở panel session | `Duyệt kết quả` |
| Dòng gợi ý cạnh nút | `Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent` |
| Trạng thái lần chạy (cột trạng thái, thẻ Jira ở Tổng quan, màn Jira) | `<Agent> xong · chờ bạn duyệt` |
| Dòng thời gian bàn giao | `<Agent> đã xong, chờ bạn duyệt kết quả: <file>.` (không có file thì `… duyệt kết quả.`) |
| Thẻ "Phase đang chạy" | `Xong · chờ bạn duyệt kết quả` |
| Mục "Cần bạn xử lý" | `<ticket> · <Agent> xong, chờ bạn duyệt kết quả`, nút `Xem kết quả` |
| Thông báo (quy tắc nDone) | tiêu đề `Agent xong, chờ bạn duyệt`, nội dung `<session> xong[ · bàn giao <file>]` |
| Lỗi API | `Phase này không chờ bạn duyệt` · `AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận` · `Phase này chưa có session` |

Pill và chú thích dùng "Chờ bạn" có sẵn (`#F2B33D`).

---

## 4. Thay đổi server / shared / web

### 4.1 `packages/shared/src/agent-runs.ts`

- `PhaseState = 'done' | 'waiting' | 'running' | 'failed' | 'pending' | 'skipped'`. Thêm doc cho `waiting`: "the agent stopped and its result waits for the user: their review on the dashboard (last phase), or AIDD's confirmation in the session (`handoffs[i].st === 'waiting'`)".
- `PHASE_STATE_LABELS: Record<PhaseState, string>`: bỏ `| 'waiting'`, giữ nguyên các mục.
- `runStateOf`, dòng đầu:
  ```ts
  if (run.handoffs.some((handoff) => handoff.st === 'waiting') || run.phases.some((phase) => phase.st === 'waiting'))
    return 'waiting';
  ```
- `currentPhaseLabel`, nhánh `waiting`:
  ```ts
  if (state === 'waiting') {
    const index = run.handoffs.findIndex((handoff) => handoff.st === 'waiting');
    if (index >= 0) return `Chờ xác nhận bàn giao → ${run.phases[index + 1]?.role.name ?? 'END'}`;
    const phase = run.phases.find((candidate) => candidate.st === 'waiting');
    return `${phase?.role.name ?? 'Agent'} xong · chờ bạn duyệt`;
  }
  ```
- `AgentRunsSummary.waitingHandoffs` đổi tên thành `waitingPhases`, doc "Phases whose result waits for the user". `summarizeRuns` đếm `phase.st === 'waiting'` và bỏ vòng đếm `handoffs`. Bất biến: bàn giao `waiting` thì phase nguồn cũng `waiting` (mục 4.2), nên con số không đổi với mẫu cũ.
- `ActivePhase.status` doc: `waiting` là kết quả chờ bạn. `next` khác null nghĩa là AIDD chờ xác nhận bàn giao cho agent đó.
- `PhaseNotice.kind`: thêm `'review'` = "the last phase of a run finished and its result waits for the user's review". Doc của `'done'`: "a phase finished and needs nothing from the user".

### 4.2 Server: `apps/server/src/modules/agent-runs/`

**File mới `run-review.ts` (hàm thuần):**

```ts
import type { SessionInfo } from '@dev-cockpit/shared';

/** What the dashboard knows about the user's reviews of finished phases. */
export interface Reviews {
  /** Session id → ISO time at which the user pressed "Duyệt kết quả". */
  approvals: ReadonlyMap<string, string>;
  /** Phases that stopped before this ISO moment finished before reviews existed and count as accepted; null: none. */
  since: string | null;
}

export const NO_REVIEWS: Reviews = { approvals: new Map(), since: null };

/** When the session last stopped (the last sign of life when the stop time is unknown). */
export function stopOf(session: Pick<SessionInfo, 'stoppedAt' | 'updatedAt'>): string {
  return session.stoppedAt ?? session.updatedAt;
}

/**
 * Whether the user accepted the result of a stopped session: they approved it on the dashboard after
 * it last stopped, closed the session, or it stopped before reviews existed. Signals of the run itself
 * (another phase active since, a merged PR, a ticket done in Jira) are checked by the run builder.
 */
export function sessionAccepted(
  session: Pick<SessionInfo, 'id' | 'ended' | 'stoppedAt' | 'updatedAt'>,
  reviews: Reviews,
): boolean {
  if (session.ended) return true;
  const stop = Date.parse(stopOf(session));
  if (reviews.since !== null && stop < Date.parse(reviews.since)) return true;
  const approved = reviews.approvals.get(session.id);
  return approved !== undefined && Date.parse(approved) >= stop;
}
```

**File mới `phase-reviews.ts` (migration + repo):**

- Migration `{ id: '0090_phase_reviews', sql: 'CREATE TABLE phase_reviews (subject TEXT PRIMARY KEY, approved_at TEXT NOT NULL)' }`, export `phaseReviewsMigrations`.
  - Các id đang có: 0001, 0002, 0003, 0010, 0020, 0030–0033, 0040, 0050, 0060, 0070, 0080.
  - Trước khi gộp, chạy `grep -rn "id: '0" apps/server/src`. Nếu ticket khác của đợt này đã lấy `0090` thì dùng `0091_phase_reviews`.
- `class PhaseReviewsRepo { constructor(db: DbHandle, kv: KvRepo) }`. Mỗi lần dùng đều gọi `db.get()`, không giữ statement trong field.
  - `since(now: Date): string`:
    - Đọc KV `agent-runs.reviews-since`. Là chuỗi thì trả về.
    - Không có thì ghi `now.toISOString()` và trả về.
  - `approvals(): Map<string, string>`: `SELECT subject, approved_at FROM phase_reviews`.
  - `approve(subject: string, at: string): void`: `INSERT … ON CONFLICT(subject) DO UPDATE SET approved_at = excluded.approved_at`.

**`aidd-conventions.ts`:**

- Viết lại doc A6, cùng chỗ với đoạn hiện có ở `:25-28`:
  > Turn ended normally: "hoàn tất", except that it "chờ bạn" (waiting) while its result still waits for the user. A phase that hands over to a later one waits only while AIDD asks the user in its session (A7). The last phase of a run waits until the user accepts its result (run-review.ts).
- `phaseStateOf(session, laterPhaseStarted, accepted: boolean): PhaseState`, tham số mới là bắt buộc:
  ```ts
  if (!session) return laterPhaseStarted ? 'skipped' : 'pending';
  if (session.turn === 'failed') return 'failed';
  if (session.turn === 'running') return 'running';
  return laterPhaseStarted || accepted ? 'done' : 'waiting';
  ```

**`run-builder.ts`:**

- `AiddRunsInput`: thêm `reviews: Reviews` (bắt buộc).
- Thêm helper:
  ```ts
  /** Another phase of the run started or was resumed after this session last stopped: the work moved on, or came back. */
  function movedOnAfter(session: SessionInfo, sessions: readonly (SessionInfo | null)[]): boolean {
    const stop = Date.parse(stopOf(session));
    return sessions.some(
      (other) =>
        other !== null &&
        other.id !== session.id &&
        [other.startedAt, ...other.resumes].some((at) => Date.parse(at) > stop),
    );
  }
  ```
- `buildRun`:
  - Tham số `subtasks` thêm `started: boolean`. Cho ticket cha: `children.some((child) => byWork.has(child.key))`. Sub-task và ticket đơn: `false`.
  - Trước `agents.map` thêm `const closedOut = pr?.review === 'merged' || issue?.statusCategory === 'done';`.
  - Trong `agents.map` thay `:218-221` bằng:
    ```ts
    const laterStarted =
      sessions.slice(index + 1).some((later) => later !== null) || (shape === 'parent' && subtasks.started);
    const last = index === agents.length - 1;
    const accepted =
      session === null
        ? true
        : last
          ? closedOut || movedOnAfter(session, sessions) || sessionAccepted(session, input.reviews)
          : !waitsForUser(session); // A7: AIDD asks the user in this session before handing over
    const st = phaseStateOf(session, laterStarted, accepted);
    ```
  - Bàn giao (`:255`): `from.st === 'done'` thành `(from.st === 'done' || from.st === 'waiting')`.
  - `doneAt` (`:277-280`): `lead?.st === 'done'` thành `(lead?.st === 'done' || lead?.st === 'waiting')`. Lúc Team Lead dừng vẫn hiện trên dòng thời gian Tổng quan.
- `buildSessionRuns` (`:363`):
  ```ts
  const accepted =
    pr?.review === 'merged' || issue?.statusCategory === 'done' || sessionAccepted(session, input.reviews);
  const st = phaseStateOf(session, false, accepted);
  ```
- `activePhasesOf` (`:490-498`): thay hai vòng bằng một vòng theo phase:
  ```ts
  run.phases.forEach((phase, index) => {
    if (phase.st === 'running' || phase.st === 'failed') card(index, phase.st, null);
    else if (phase.st === 'waiting')
      card(index, 'waiting', run.handoffs[index]?.st === 'waiting' ? (run.phases[index + 1]?.role.name ?? null) : null);
  });
  ```
  Bỏ vòng `run.handoffs.forEach`. Phase giữa chờ thì không có phase sau nào có session, nên không có phase `skipped` xen giữa và bàn giao là `handoffs[index]`.

**`agent-runs.demo.ts`:**

- `r2` PROJ-147: phase Design đổi `'done'` thành `'waiting'`.
- Export `DEMO_SESSION_RUNS: AgentRun[]` với một lần chạy:
  - `id: 'cc1'`, `team: OWN_TEAM`, `plugin: SESSION_PLUGIN` (import từ `./run-builder.js`).
  - `key: 'PROJ-151'`, `title: 'Cập nhật tài liệu deploy'`, `type: 'Task'`, `date: '2026-11-20'`, `end: 'Chưa có PR'`.
  - `lead: false`, `manual: 0`, `parent: null`, `job: null`, `doneAt: null`, `loops: []`, `handoffs: []`.
  - Một phase:
    - `role: sessionRole('Opus 5.5')` (import từ `./roles.js`).
    - `st: 'waiting'`, `startedAt: at('20/11', '09:30')`, `durationMs: 6 * MINUTE`.
    - `tokens: 95_000`, `costUsd: 0.48`, `contextPercent: 11`, `rounds: 1`.
    - `out: ['deploy-guide.md']`, `error: null`, `sessionId: null`.
- `demoChat` (`:451`): `phase.st === 'done'` thành `phase.st === 'done' || phase.st === 'waiting'`.
- Export:
  ```ts
  export const demoReviewSubject = (runId: string, phaseIndex: number): string => `demo:${runId}:${phaseIndex}`;
  /** Demo mode: a sample phase the user approved shows as done. */
  export function withDemoApprovals(run: AgentRun, approvals: ReadonlyMap<string, string>): AgentRun
  ```
  Đổi `st` thành `'done'` cho phase `waiting` có `approvals.has(demoReviewSubject(run.id, i))` và `run.handoffs[i]?.st !== 'waiting'`. Nếu không có gì đổi thì trả lại chính `run`.

**`agent-runs.service.ts`:**

- `AgentRunsDeps`: thêm `phaseReviews: PhaseReviewsRepo`.
- Constructor: `this.reviewsSince = deps.phaseReviews.since(deps.clock.now());` (field `private readonly reviewsSince: string`).
- `build()`:
  - `const approvals = deps.phaseReviews.approvals();`
  - Demo: `aidd = [...DEMO_AIDD_RUNS, ...DEMO_SESSION_RUNS].map((run) => withDemoApprovals(run, approvals));`
  - Thật: thêm `reviews: { approvals, since: this.reviewsSince }` vào `input`.
- Phương thức mới:
  ```ts
  /** "Duyệt kết quả": the user accepts what the last phase of a run produced. Nothing is sent to AIDD. */
  approve(runId: string, phaseIndex: number): AgentRunsOverview {
    const { run, phase } = this.phaseOf(runId, phaseIndex);
    if (phase.st !== 'waiting') throw new AgentRunError('Phase này không chờ bạn duyệt', 400);
    if (phaseIndex !== run.phases.length - 1 || run.handoffs[phaseIndex]?.st === 'waiting')
      throw new AgentRunError('AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận', 400);
    const subject = this.deps.demo ? demoReviewSubject(runId, phaseIndex) : phase.sessionId;
    if (!subject) throw new AgentRunError('Phase này chưa có session', 400);
    this.deps.phaseReviews.approve(subject, this.deps.clock.now().toISOString());
    return this.refresh();
  }
  ```
  `refresh()` phát `agent-runs.changed` với toàn bộ overview mới. Đây là sự kiện realtime sau khi ghi, không cần loại sự kiện mới.
- `noticesBetween` (`:211-216`):
  ```ts
  run.phases.forEach((phase, index) => {
    if (old.phases[index]?.st !== 'running') return;
    const kind = phase.st === 'done' ? 'done' : phase.st === 'waiting' ? 'review' : phase.st === 'failed' ? 'failed' : null;
    if (!kind) return;
    const created = notice(kind, index, run.phases[index + 1]?.role.name ?? null);
    if (created) notices.push(created);
  });
  ```
  - `running` thành `waiting` ở phase giữa không xảy ra trong một bước, vì phải có Notification A7 sau `Stop`. Nếu cả hai đến cùng lúc thì có `review` cộng `waiting`, như trước là `done` cộng `waiting`.
  - `waiting` thành `done` (sau khi duyệt) không sinh thông báo.

**`agent-runs.routes.ts`:**

```ts
app.post('/api/agent-runs/:runId/phases/:phase/approve', async (request) => {
  const { runId, phase } = phaseParamsSchema.parse(request.params);
  return runs.approve(runId, phase);
});
```

**`agent-runs-adapters.ts`:**

- `phaseCard` (`:51-56`), nhánh `waiting`:
  ```ts
  phase.next ? `Xong · chờ bạn xác nhận bàn giao → ${phase.next}` : 'Xong · chờ bạn duyệt kết quả'
  ```
- `agentAttention` (`:157-166`): với `waiting`:
  - `title = phase.next ? \`${phase.key} · ${phase.agent} xong, chờ bạn xác nhận bàn giao → ${phase.next}\` : \`${phase.key} · ${phase.agent} xong, chờ bạn duyệt kết quả\``
  - `action = phase.next ? { label: 'Mở session', link: '/agents' } : { label: 'Xem kết quả', link: '/agents' }`
  - `id` giữ nguyên (`approve:<run>:<phase>:<lúc dừng>`).
- `ticketWork`, `doneByAgentToday`: không sửa (xem mục 5).

**`apps/server/src/modules/jira-board/jira-board.service.ts:41-45`:**

```ts
const waiting = phase?.st === 'waiting' || (phase?.st === 'done' && run.handoffs[index]?.st === 'waiting');
const state = waiting ? 'waiting' : !phase || phase.st === 'skipped' ? 'pending' : phase.st;
```

**`apps/server/src/modules/notifications/notification-rules.ts:39-65`:** viết lại `onPhase` bằng `switch (notice.kind)`, đủ bốn nhánh:

| Kind | Quy tắc | Tiêu đề | Nội dung |
|---|---|---|---|
| `done` | nDone | `Phase hoàn thành` | như cũ |
| `review` | nDone | `Agent xong, chờ bạn duyệt` | `${notice.session} xong${files}` (`files` tính như nhánh `done`) |
| `waiting` | nConfirm | như cũ | như cũ |
| `failed` | nFail | như cũ | như cũ |

Không để nhánh `else` bắt mọi kind lạ thành "Phase lỗi".

**`apps/server/src/app.ts`:**

- Import `PhaseReviewsRepo, phaseReviewsMigrations` từ `./modules/agent-runs/phase-reviews.js`.
- Thêm `...phaseReviewsMigrations` cuối danh sách `migrate(...)` (sau `...assignMigrations`).
- Truyền `phaseReviews: new PhaseReviewsRepo(db, kv)` vào `new AgentRunsService({...})`.

**Mẫu demo của các màn khác** (khớp 3.2, 3.3):

- `overview/overview.demo.ts`:
  - Helper `phase(...)`: tham số `parent: string | null`; `model: parent ? \`${model} · sub-task của ${parent}\` : model`.
  - Thêm phase cuối:
    ```ts
    phase('PROJ-151', 'Claude Code', 'Opus 5.5', null, 'Cập nhật tài liệu deploy', 'waiting', 100, 'Xong · chờ bạn duyệt kết quả', '6m', '$0.48', '11%')
    ```
  - `WORK` thêm `['PROJ-151', 'waiting', 'Claude Code xong · chờ bạn duyệt']`.
  - `agentAttention` chèn ở vị trí thứ hai:
    ```ts
    { id: 'approve:demo-proj-151:0', kind: 'approve', when: '39 phút trước', title: 'PROJ-151 · Claude Code xong, chờ bạn duyệt kết quả', action: { label: 'Xem kết quả', link: '/agents' } }
    ```
- `jira-board/jira-board.demo.ts`:
  - `RUNS` thêm `['PROJ-151', '2026-11-20', [phase('Claude Code', OPUS, 'waiting', 6, 95_000, 0.48)]]` (sau PROJ-153).
  - `WORK` thêm `['PROJ-151', 'waiting', 'Claude Code xong · chờ bạn duyệt']`.
- `notifications/notifications.demo.ts`: chỉ sửa comment. Chuông có bốn thông báo, ứng với bốn trong năm mục "Cần bạn xử lý".

### 4.3 Web

- **`apps/web/src/components/chibi/agent-look.ts`:** `MOOD` thêm `waiting: 'waiting'`.
- **`apps/web/src/pages/agents/agents.view.ts`:**
  - `S: Record<PhaseState, …>`: bỏ `| 'waiting'`, mục giữ nguyên.
  - `openingPhaseOf`: `phase.st === 'running' || phase.st === 'failed' || phase.st === 'waiting'`. Sửa doc: "running, failed or waiting for the user".
  - `AgentsActions`: thêm `/** "Duyệt kết quả" of the last phase of a run. */ approve(runId: string, phase: number): void;`.
  - `lookOf`: phase giữa đang chờ AIDD (`R.handoffs[index]?.st === 'waiting'`) dùng tâm trạng `done` như B2, phase sau vẫn `waitingForYou`:
    ```ts
    const handsOver = R.handoffs[index]?.st === 'waiting';
    return chibiOfPhase({ roleId: p.role.id, st: handsOver ? 'done' : p.st, startedAt: p.startedAt, waitingForYou }, data.now);
    ```
  - Dòng thời gian: sau khối `if (p.st === 'failed') {…}` thêm:
    ```ts
    if (p.st === 'waiting' && i === R.phases.length - 1) {
      add(null, 'bây giờ', role.name, '#F2B33D', `đã xong, chờ bạn duyệt kết quả${p.out.length ? `: ${p.out.join(', ')}` : ''}.`);
    }
    ```
  - `sel`: thêm `canReview: p0.st === 'waiting' && pi === P - 1` và `review: () => actions.approve(R.id, pi)`. Giữ `canApprove` cho dòng AIDD.
  - KPI "Chờ bạn xác nhận": `counts.waitingPhases`.
- **`apps/web/src/pages/agents/use-agent-runs.ts`:** `EMPTY.summary.waitingHandoffs` đổi thành `waitingPhases`.
- **`apps/web/src/pages/agents/AgentsPage.tsx`:** thêm action:
  ```ts
  approve: (runId, phase) => {
    api.post(`${phaseUrl(runId, phase)}/approve`).catch(() => undefined);
  },
  ```
  Màn tải lại nhờ `agent-runs.changed`.
- **`apps/web/src/pages/agents/AgentsContent.tsx:848-858`:** sau khối `{sel.canApprove && (…)}` thêm:
  ```tsx
  {sel.canReview && (
    <>
      <button
        type="button"
        onClick={sel.review}
        style={css('height: 38px; padding: 0 14px; border-radius: 9px; background: #F2B33D; border: 0; color: #0B0D11; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer')}
      >
        Duyệt kết quả
      </button>
      <span
        style={css('display: inline-flex; align-items: center; height: 38px; padding: 0 12px; border-radius: 9px; font-size: 12px; color: #F2D08A; background: rgba(242,179,61,0.10); border: 1px solid rgba(242,179,61,0.4)')}
      >
        Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent
      </span>
    </>
  )}
  ```
- Không sửa `overview.view.ts`, `jira.view.ts`, `JiraContent.tsx`, `OverviewContent.tsx`. Chúng đã xử lý `waiting`. Chữ mới đến từ server.

---

## 5. Phân tích hồi quy (mọi chỗ dùng trạng thái phase/lần chạy)

| Chỗ dùng | Sau thay đổi | Giữ đúng nhờ |
|---|---|---|
| `runStateOf` / `currentPhaseLabel` / `summarizeRuns` (shared) | phase `waiting` làm lần chạy `waiting`. Nhãn mới cho phase cuối. Đếm theo phase. | Bất biến "bàn giao waiting ⇒ phase nguồn waiting" giữ đúng nhãn và con số cũ của PROJ-147. Test 7.1. |
| Thanh điều hướng (badge = `runningPhases`) | không đổi | chỉ đếm `running` |
| Agent & phase: dòng lần chạy, ticket cha ("n chờ bạn"), chấm phase, sibling, KPI, đường END | màu và chữ "Chờ bạn", END còn nét đứt tới khi duyệt | `S.waiting` và `RANK.waiting` có sẵn; `ls === 'done'` cho Team Lead |
| Phase mở mặc định khi chọn lần chạy | phase `waiting` | `openingPhaseOf` + `pickRun` của design |
| Tổng quan: "Phase đang chạy" và KPI | thẻ `waiting` cho phase chờ duyệt, `waitingConfirm` đếm thêm chúng | `overview.service.ts:155-157` không sửa. Bước chữ mới ở adapter. |
| Tổng quan: "Cần bạn xử lý" | mục `approve` mới. Nút X gỡ theo id lần dừng, dừng lại thì hiện lại. Duyệt xong thì tự mất. | id giữ dạng `approve:<run>:<phase>:<lúc dừng>` |
| Tổng quan: thẻ Jira (`ticketWork`) | "Claude Code xong · chờ bạn duyệt" thay cho "Hoàn tất · …". Ticket cha đếm sub-task chờ duyệt. Nút "Giao cho agent" ẩn với `waiting`. | `ticketWork` lấy `label`. `replace('Chờ xác nhận bàn giao', …)` không đụng nhãn mới. `assignLabelOf('waiting') === ''` |
| Tổng quan: "Hoàn thành hôm nay · bởi agent" | chỉ đếm lần chạy đã được chấp nhận | `runStateOf(run) !== 'done'` (`agent-runs-adapters.ts:183`) |
| Tổng quan: dòng thời gian (Team Lead rã ticket) | vẫn hiện lúc Team Lead dừng | `doneAt` nhận cả `waiting` |
| Màn Jira: pipeline, KPI "n chờ bạn", bộ lọc "Chờ bạn", biểu đồ | phase chờ duyệt là `waiting` | `BoardPhaseState` đã có `waiting`; `boardPhase` giữ luật cũ (`done` + bàn giao waiting) |
| Chibi: node Agent & phase, Tổng quan, Jira; biến thể mệt | phase chờ duyệt vẫy tay. Design PROJ-147 vẫn "Xong", Develop vẫy tay (SPEC-chibi tiêu chí 3). Mệt chỉ khi `running`. | `MOOD.waiting`, `handsOver` trong `lookOf`, `tired` không đổi |
| Thông báo | `review` thay cho `done` khi phase cuối dừng. A7 vẫn `waiting`. Không báo khi bạn duyệt. Demo không phát thông báo. | `switch` đủ bốn kind, có test |
| Dòng thời gian bàn giao, chat demo | dòng "bây giờ" mới, chat có "KẾT QUẢ" | chỉ thêm khi phase cuối `waiting` |
| Nhắn cho agent, Mở session | không đổi; nhắn khi đang `waiting` sẽ chạy lại và cần duyệt lại | so `approvedAt` với `stoppedAt` |
| Agent của dashboard (GRADE/LOG/PLAN/ASSIST) | không đổi | `ownRunToAgentRun` dùng `run.status` |
| Session chạy quá 12 giờ (stale) | thành `stopped` rồi "Chờ bạn" | `stoppedAt` lấy `updated_at` (`sessions.service.ts:220`) |
| MCP server, assign, logs, settings | không đọc trạng thái phase | đã kiểm (`mcp-server.ts` chỉ có tasks/plan/logs) |
| Tắt "Plugin AIDD" | không có lần chạy AIDD hay session, nên không có gì để duyệt | `agent-runs.service.ts:90` |
| Demo | thêm PROJ-151, PROJ-147 Design là "Chờ bạn". Duyệt chỉ ghi DB trong bộ nhớ. | `withDemoApprovals` |
| e2e | các con số đổi, xem 7.3 | — |

---

## 6. Vấn đề tương tự (trạng thái "xong" tự động khi bạn chưa xác nhận)

| # | Chỗ | Mô tả | Mức | Đợt này? |
|---|---|---|---|---|
| 1 | Lần chạy PLAN | Lần chạy "Hoàn tất" ngay khi Planner trả lời (`own-agents/agent-runner.ts:205`). Đề xuất của nó còn "Chờ bạn duyệt" ở Việc cá nhân (`tasks-plan.service.ts:698-726`). END hiện "—" tới khi áp dụng ("Bạn đã duyệt · plan vN", `:581-587`). "Bỏ đề xuất" (`:530-535`) để END "—" mãi. | Trung bình | Không. Ticket sau. Hướng: đặt END "Chờ bạn duyệt" khi tạo đề xuất và "Bạn đã bỏ đề xuất" khi bỏ. Cần thêm chữ vào `Agents.dc.html` (mẫu PLAN). |
| 2 | Lần chạy GRADE | "Hoàn tất" với END "Kết quả đánh giá" (`grade.service.ts:396`). Đề xuất điểm còn chờ "Chấp nhận" ở Grade (`:387`, `:465-483`). | Thấp | Không. Màn Grade đã hiện rõ đề xuất. |
| 3 | Lịch họp (Scribe) | Cuộc họp "Hoàn tất" ngay khi Scribe ghi log và tóm tắt (`meetings.service.ts:678-690`). Không có bước duyệt. | Thấp | Không. Design không có bước duyệt, log sửa được trực tiếp. |
| 4 | "Giao cho agent" với agent chỉ đọc | Câu trả lời vào khung Trợ lý, lần chạy "Hoàn tất" (`assign.service.ts:220-241`). | — | Không. Chỉ là thông tin. |
| 5 | Gợi ý buổi sáng | Khối tập trung hiện trên dòng thời gian (`daily-brief.service.ts:106`). | — | Không. Chỉ là gợi ý. |
| 6 | Lần chạy có phase xong nhưng phase sau chưa chạy (không có A7, ví dụ đã đóng session Design) | Nhãn "Chưa bắt đầu" (`packages/shared/src/agent-runs.ts:176-177,189`), dù đã có phase "Hoàn tất". | Thấp, có từ trước | Không. Cần chữ mới trong design. Ghi lại cho ticket sau. |
| 7 | Nút ở "Cần bạn xử lý" và "Phase đang chạy" | Dẫn tới `/agents` mà không chọn đúng lần chạy (`agent-runs-adapters.ts:164,173`). | Thấp | Không. Cần deep link `/agents?run=`. |
| 8 | Tổng quan "Hoàn thành hôm nay · bởi agent", thẻ Jira "Hoàn tất · …", màn Jira "Xong", thông báo "Phase hoàn thành" cho session một phase | Cùng gốc với ticket này | Cao | **Có**, sửa luôn qua trạng thái mới. Không cần code riêng (mục 5). |

---

## 7. Tests

### 7.1 Unit (server)

**`apps/server/src/modules/agent-runs/run-review.test.ts` (mới):**

- `accepts a result the user approved after it last stopped`:
  - Session `stoppedAt` 09:30, duyệt 09:31: `true`.
  - Duyệt 09:29: `false`.
- `takes a closed session as accepted`: `ended: true`, không duyệt: `true`.
- `keeps phases that stopped before reviews existed`:
  - `since` 10:00, `stoppedAt` 09:30: `true`.
  - `since` 09:00: `false`.
- `falls back to the last update when the stop time is unknown`: `stoppedAt: null`, `updatedAt` 09:30, duyệt 09:31: `true`.

**`apps/server/src/modules/agent-runs/phase-reviews.test.ts` (mới):** `DbHandle(IN_MEMORY)` + `migrate([...kvMigrations, ...phaseReviewsMigrations])`, như `agent-sessions.test.ts`.

- `remembers when reviews started, once`: `since(t1)` trả `t1.toISOString()`; `since(t2)` vẫn trả `t1`; `kv.read('agent-runs.reviews-since')` bằng `t1`.
- `keeps the latest approval per session`: `approve('s1','A')`, `approve('s1','B')`, `approve('s2','C')` → `approvals()` bằng `new Map([['s1','B'],['s2','C']])`.

**`aidd-conventions.test.ts` (`derives the phase state from the session`):** thêm tham số thứ ba ở các dòng cũ (`true`).

- `phaseStateOf(session('stopped'), false, true)` → `'done'`.
- `phaseStateOf(session('stopped'), false, false)` → `'waiting'`.
- `phaseStateOf(session('stopped'), true, false)` → `'done'`.
- `phaseStateOf(session('running'), false, false)` → `'running'`.

**`agent-runs.test.ts`:**

- `build()` đổi thành `build(sessions = designSessions(), reviews: Reviews = NO_REVIEWS)` và truyền `reviews` vào `buildAiddRuns`. `input()` của `buildSessionRuns` nhận thêm `reviews: Reviews = NO_REVIEWS`.
- Case nào cần id của session (để đặt dấu duyệt) thì giữ fixture vào biến trước, ví dụ `const lead = session(…)` rồi `new Map([[lead.id, at(20, 8, 12)]])`.
- Case cần issue khác `ISSUES` (ticket Done) thì gọi thẳng `buildAiddRuns({ …, issues: [...ISSUES, { ...issue('PROJ-150', 'x', 'Task'), statusCategory: 'done' }] })`.
- Hàm `overview(runs)` đang nằm trong case `notices a finished phase…`: chuyển lên mức `describe('derived views')` để case thông báo mới dùng lại.
- Đổi các case cũ:
  - `waits for the user when the finished session asks for them…`: `states(run)` bằng `['waiting','pending','pending']`. Phần còn lại giữ nguyên.
  - `summarises the runs…`: `{ openRuns: 4, runningPhases: 2, waitingPhases: 1, failedPhases: 1 }`.
  - Demo `lists exactly the runs of the design`:
    - Thêm `'cc1'` sau `'r12'`.
    - `summary` bằng `{ openRuns: 6, runningPhases: 3, waitingPhases: 2, failedPhases: 1 }`.
    - Nhãn thêm `'Claude Code xong · chờ bạn duyệt'` ở vị trí 9 (sau `'Develop · đang chạy'` của r12).
    - `active` thêm `['PROJ-151 · Claude Code', 'waiting']` ở cuối.
  - `is empty before any session…`: `waitingPhases: 0`.
  - `turns hook events into a run, live`: sau Stop + Notification `states(run)` bằng `['waiting','pending','pending']`. Thông báo giữ `[['done', …], ['waiting', …]]`.
- Case mới trong `describe('buildAiddRuns')`:
  - `a last phase waits for the user, a phase that hands over only while AIDD asks`:
    - `build([session('PROJ-150 · QA', at(20,9,0))])` → `['skipped','skipped','skipped','waiting']`; `currentPhaseLabel` bằng `'QA xong · chờ bạn duyệt'`.
    - `build([session('PROJ-150 · Develop', at(20,9,0))])` → `['skipped','skipped','done','pending']`.
  - `a merged PR, a ticket done in Jira or a closed session accept the last phase`:
    - Session `PROJ-138 · QA` một mình với PR #212 đã merge → `'done'`.
    - `PROJ-150 · QA` với `ended: true` → `'done'`.
    - Với issue PROJ-150 `statusCategory: 'done'` → `'done'`.
  - `the last phase is done once the work moves on`:
    - `PROJ-150 · Develop` (start 9:00, `turn: 'running'`, `resumes: [at(20,9,40)]`) + `PROJ-150 · QA` (start 9:20, `stoppedAt: at(20,9,30)`) → `['skipped','skipped','running','done']`.
    - Đổi QA `stoppedAt` thành `at(20,9,50)` → QA `'waiting'`.
  - `a Team Lead waits until a sub-task starts or the user approves`:
    - `build([session('PROJ-140 · Team Lead', at(20,7,55), { stoppedAt: at(20,8,11) })])` → PROJ-140 `['waiting']`, `doneAt` khác null.
    - Với `reviews.approvals` có id đó lúc `at(20,8,12)` → `['done']`.
    - Thêm session `PROJ-142 · Design` → `['done']`.
- Case mới trong `describe('buildSessionRuns')`:
  - `waits for the user after the session stopped, until they approve it`:
    - `KAN-4` `stoppedAt` 9:30 → `'waiting'`.
    - Duyệt 9:31 → `'done'`.
    - Duyệt 9:31 nhưng `stoppedAt` 9:40 → `'waiting'`.
  - `keeps a session that stopped before reviews existed as it was`: `since` 10:00, `stoppedAt` 9:30 → `'done'`.
- Case mới trong `describe('derived views')`:
  - `lists a last phase that waits for review on the Overview without a next agent`: `activePhasesOf` của một lần chạy session `waiting` → `{ status: 'waiting', next: null, phaseIndex: 0, phaseCount: 1 }`.
  - `notices a last phase that finished as waiting for review`:
    - Trước `turn: 'running'`, sau `'stopped'` cho `KAN-4` (qua `buildSessionRuns`).
    - `noticesBetween` → `[['review', 'KAN-4 · Claude Code', null]]`.
    - Từ `waiting` sang `done` (thêm duyệt) → `[]`.
- Case mới trong `describe('real data')`: `a Claude Code session that stopped waits for your review until you approve it`.
  - Chuẩn bị: fake `Date` 2026-11-20 09:00; `start()`; `app.jira.replace([issue('KAN-4','Thêm trang cài đặt','Task',null,true)], new Date())`; `await overviewOf(app)`.
  - Hook `SessionStart` (`session_title: 'KAN-4'`, id `11111111-0000-4000-8000-000000000003`); 09:20 `Stop`; 09:30 kiểm.
  - Phase là `'waiting'`; nhãn `'Claude Code xong · chờ bạn duyệt'`.
  - `app.overview.get().phases` khớp `[{ name: 'KAN-4 · Claude Code', status: 'waiting', step: 'Xong · chờ bạn duyệt kết quả', progress: 100 }]`.
  - `attention` bằng:
    ```ts
    [{ id: expect.stringMatching(/^approve:session:KAN-4:0:/), kind: 'approve', when: '10 phút trước', title: 'KAN-4 · Claude Code xong, chờ bạn duyệt kết quả', action: { label: 'Xem kết quả', link: '/agents' } }]
    ```
  - Thẻ Jira KAN-4 `{ status: 'waiting', text: 'Claude Code xong · chờ bạn duyệt' }`.
  - Thông báo `[['nDone', 'Agent xong, chờ bạn duyệt', 'KAN-4 · Claude Code xong']]`.
  - `POST /api/agent-runs/session%3AKAN-4/phases/0/approve`:
    - Trả 200, phase `'done'`.
    - Có sự kiện `agent-runs.changed` mới với phase `'done'`.
    - `attention` bằng `[]`.
    - Gọi lần hai trả 400.
  - 09:40 `UserPromptSubmit`, 09:45 `Stop` → lại `'waiting'`.
- Case mới: `refuses to approve a phase that does not wait for review`, demo:
  - `POST /api/agent-runs/r2/phases/0/approve` (AIDD chờ trong session) → 400 với message `AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận`.
  - `r1/phases/1/approve` (đang chạy) → 400.
  - `nope/phases/0/approve` → 404.
  - `cc1/phases/0/approve` → 200, phase `'done'`; `summary.waitingPhases` bằng 1.

**`overview.test.ts` (demo):**

- `kpis.runningPhases` 4, `waitingConfirm` 2.
- `phases` dài 5.
- Cột TO DO `tickets[2]` khớp `{ key: 'PROJ-151', status: 'waiting', text: 'Claude Code xong · chờ bạn duyệt' }`.
- Danh sách `attention` thêm phần tử thứ hai `['approve', '39 phút trước', 'PROJ-151 · Claude Code xong, chờ bạn duyệt kết quả', 'Xem kết quả']`.

**`jira-board.test.ts`:**

- Case mới trong `boardRunsByTicket`: `shows a last phase that waits for review as waiting` (phase `'waiting'`, không có bàn giao → `['waiting']`). Case cũ "done + handoff waiting" giữ nguyên.
- Demo: PROJ-151 có `work` `{ status: 'waiting', text: 'Claude Code xong · chờ bạn duyệt' }` và `runs[0].phases` bằng `[['Claude Code','waiting']]`.

**`notifications.test.ts`:** case mới `words each phase notice by its kind`.

- Gọi `app.notificationRules.onPhase` với bốn kind.
- Kiểm `[rule, title]`:
  - `nDone` / `Phase hoàn thành`
  - `nDone` / `Agent xong, chờ bạn duyệt`
  - `nConfirm` / `AIDD chờ bạn xác nhận`
  - `nFail` / `Phase lỗi`
- Nội dung của `review`: `'KAN-4 · Claude Code xong'`.

### 7.2 Unit (web)

**`agents.view.test.ts`:**

- Fixture `r2`: phase Design đổi thành `ph('design', 'waiting', …)`.
- `actions()` thêm `approve: vi.fn<AgentsActions['approve']>()`.
- `ROLES` thêm `claude` (`id: 'claude-code', name: 'Claude Code', model: 'Opus 5.5', color: '#5FD49C', icon: 'M6 6', task: 'làm việc được giao trong repo'`).
- Hằng mới:
  ```ts
  const REVIEW = run('cc1', 'PROJ-151', 'Cập nhật tài liệu deploy', { team: 'Cá nhân', plugin: 'claude-code', type: 'Task', phases: [ph('claude', 'waiting', { ...ran(20, 9, 30, 6, 95_000, 0.48, 11), out: ['deploy-guide.md'] })] })
  ```
  Dùng qua `buildAgentsView({ overview: overviewOf([...RUNS, REVIEW]), … }, { …, run: 'cc1' }, given)`. Không thêm vào `RUNS`, để các con số cũ giữ nguyên.
- Đổi case cũ:
  - `opens a run on its running or failed phase…` đổi tên thành `…running, failed or waiting phase, else on the last one`.
    - `openingPhaseOf(r2)` bằng 0.
    - Thêm `openingPhaseOf(r11)` bằng 2.
  - `knows a phase that has not started, was skipped, or waits for the user`: `view({ run: 'r2', phase: 0 }).sel` khớp `{ canApprove: true, canReview: false, statusLabel: 'Chờ bạn', toName: 'Develop' }`.
- Case mới:
  - `offers "Duyệt kết quả" on a last phase that waits for the user`:
    - `sel` khớp `{ statusLabel: 'Chờ bạn', canReview: true, canApprove: false, toName: 'END' }`.
    - `sel.pillStyle` chứa `color:#F2B33D`.
    - `sel.review()` → `given.approve` được gọi đúng một lần với `('cc1', 0)`.
    - `fl.nodes[0]` khớp `{ statusLabel: 'Chờ bạn', aria: 'Phase Claude Code, Chờ bạn' }`.
    - `fl.end.style` chứa `border:1px dashed #3A404D`.
    - `events.at(-1)` là `'bây giờ'` / `'Claude Code'` / `'đã xong, chờ bạn duyệt kết quả: deploy-guide.md.'`.
  - `lists a run that waits for review in amber and counts it`:
    - `REVIEW` đứng sau `RUNS` nên nằm ở trang 2. Lấy dòng bằng state `{ q: 'PROJ-151' }`.
    - Dòng PROJ-151 có `status: 'Claude Code xong · chờ bạn duyệt'`; `statusStyle` chứa `color:#F2B33D`; `dots[0].label` bằng `'Claude Code: Chờ bạn'`.
    - KPI `['Lần chạy đang mở','4']`, `['Chờ bạn xác nhận','2']`.
  - `an approved last phase is done`: `REVIEW` với `st: 'done'`.
    - `sel.canReview` false, `sel.statusLabel` `'Hoàn tất'`.
    - `events.at(-1)` là `'✓ END Chưa có PR.'`.
  - Chibi `waits with a waving character…`:
    - `r2` với `chibi: true` → mood của node `['done','waiting','idle']`.
    - `cc1` → `['waiting']`.

**`agent-look.test.ts`:** trong `turns the phase state into a mood` thêm `expect(of('waiting')).toBe('waiting')`.

### 7.3 E2E (`e2e/agents.spec.ts`, cần `npm run build` trước)

- Thêm server thứ ba: `flows = await startTestServer(4142, { DEMO: '1' })`. Dọn trong `afterAll`. Duyệt trên server này không làm lệch các test demo khác.
- **Đổi** `shows the Agent & phase screen of the design`:
  - KPI: `['Lần chạy đang mở6','Phase đang chạy3','Chờ bạn xác nhận2','Phase lỗi1','Token hôm nay2.41M','Chi phí hôm nay$15.52']`.
  - `'Lần chạy · 18'`.
  - Thay dòng `runRow(page, /PLAN · Giảm thời gian…/)).toBeVisible()` (đã sang trang 2) bằng:
    ```ts
    await expect(runRow(page, /PROJ-151 · Cập nhật tài liệu deploy/)).toHaveText('20/11TaskPROJ-151 · Cập nhật tài liệu deployClaude Code xong · chờ bạn duyệt$0.48');
    ```
  - `'Hiển thị 1–5 / 12'`.
- **Viết lại** `selecting a run that waits for confirmation shows the handoff card and the notice`:
  - Bấm dòng PROJ-147.
  - Node `Phase Design, Chờ bạn` có `aria-pressed="true"`.
  - Panel `Agent Design`. Thấy `AIDD đang chờ bạn xác nhận bàn giao cho Develop trong session này` và `Đã xong phase Design. Bàn giao: design.md, migration-plan.md`.
  - Nút `Duyệt kết quả` có 0 cái.
  - Mục cuối dòng thời gian giữ nguyên chữ cũ.
  - Bấm `Mở session để xác nhận` → vẫn `Agent Design`.
  - Bấm `Phase QA, Chưa tới` → thấy `Phase này chưa bắt đầu…` và 0 tab.
- **Đổi** `search, date range and pagination filter the run list`:
  - `'Hiển thị 6–10 / 12'`.
  - Trang 3 `'Hiển thị 11–12 / 12'`.
  - `7 ngày` → `'Hiển thị 1–5 / 9'`.
  - `Tháng này` → `'Hiển thị 1–5 / 11'`.
  - `Tất cả` → `'Hiển thị 1–5 / 12'`.
- **Mới** (server `flows`) `a finished agent waits for your review, and "Duyệt kết quả" marks it done`:
  - Bấm dòng PROJ-151.
  - Thấy node `Phase Claude Code, Chờ bạn` và panel `Agent Claude Code`.
  - Thấy dòng gợi ý `Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent` và `Đã xong phase Claude Code. Bàn giao: deploy-guide.md`.
  - Mục cuối dòng thời gian `'bây giờClaude Code đã xong, chờ bạn duyệt kết quả: deploy-guide.md.'`.
  - Chụp `test-results/agents-review-demo.png` (full page).
  - Bấm `Duyệt kết quả`:
    - Node `Phase Claude Code, Hoàn tất`.
    - Dòng PROJ-151 chứa `Hoàn tất`.
    - Nút `Duyệt kết quả` có 0 cái.
    - KPI thứ ba `'Chờ bạn xác nhận1'`.
    - Mục cuối dòng thời gian `'✓END Chưa có PR.'`.
- **Mới** (`real data`, đặt cuối) `a session that stopped waits for your review until you approve it`:
  - Hook `SessionStart` (id mới, `session_title: 'PROJ-151'`, `cwd: real.home`), rồi `Stop`.
  - Mở `/agents`; dòng `/PROJ-151/` chứa `Claude Code xong · chờ bạn duyệt`.
  - Bấm dòng → panel `Agent Claude Code`.
  - Bấm `Duyệt kết quả` → dòng chứa `Hoàn tất`.
  - Hook `UserPromptSubmit` rồi `Stop` → dòng lại chứa `Claude Code xong · chờ bạn duyệt`.
- **`e2e/overview.spec.ts`:** `'Cần bạn xử lý 4'` thành `'Cần bạn xử lý 5'`. Chuông giữ `4 chưa đọc`.
- **`e2e/attention.spec.ts`:**
  - Đầu test `5`.
  - Sau khi gỡ PROJ-149 là `4` (hai chỗ, trước và sau reload).
  - Vòng lặp `for (let left = 4; left > 0; left--)`.
- `chibi-theme.spec.ts`, `jira.spec.ts`: không đổi (đã kiểm: bộ lọc `failed` vẫn 2 mục, quá hạn vẫn `PROJ-153, PROJ-138`).
- Phối hợp với KAN-18: ticket nào gộp sau thì sửa lại các con số đếm trong `agents.spec.ts` theo con số đúng sau khi gộp cả hai.

---

## 8. Spec cần cập nhật

- **`spec/SPEC-agent-runs.md`:**
  - Mở đầu "cộng hai thao tác" thành "cộng ba thao tác: 'Mở session', nhắn cho agent và 'Duyệt kết quả' của phase cuối".
  - Thêm mục **Quyết định "Chờ bạn duyệt"**: quy tắc 2.2, ý nghĩa 2.3, mốc lịch sử 2.5, bảng `phase_reviews`, `POST /api/agent-runs/:runId/phases/:phase/approve`.
  - A6 mới.
  - Success Criteria 1: "18 lần chạy, 3 phase đang chạy, 2 chờ bạn (1 chờ xác nhận bàn giao, 1 chờ duyệt), 1 lỗi; … duyệt kết quả đều chạy".
  - Thêm tiêu chí: "Session dừng thì hiện 'Chờ bạn'; duyệt thì 'Hoàn tất'; agent chạy lại rồi dừng thì lại 'Chờ bạn'; phase dừng trước khi cập nhật vẫn 'Hoàn tất'".
  - Mục "Để sau": "Ghi dấu duyệt cho plugin AIDD đọc, khi có quy ước của plugin thật".
- **`spec/SPEC-overview.md`:**
  - Dòng "Cần bạn xử lý" thêm "phase cuối chờ bạn duyệt kết quả (nút 'Xem kết quả')".
  - "Hoàn thành hôm nay · bởi agent" thành "số ticket có phase cuối xong và đã được chấp nhận trong hôm nay".
- **`spec/SPEC-jira-board.md:81`:** "Phase chờ bạn (chờ duyệt kết quả hoặc chờ xác nhận bàn giao) hiện là 'Chờ bạn'".
- **`spec/SPEC-notifications.md:20`:** "phase hoàn thành (hoặc xong và chờ bạn duyệt: 'Agent xong, chờ bạn duyệt'), chờ xác nhận, lỗi".
- **`spec/capability-map.md`, bảng "Điểm lệch":** thêm dòng:

  | Trong design | Trong app | Lý do |
  |---|---|---|
  | Phase dừng là "Hoàn tất" ngay. Chỉ bàn giao AIDD mới "chờ bạn". | Phase cuối của lần chạy và session "Giao cho agent" dừng mà bạn chưa chấp nhận là "Chờ bạn", có nút "Duyệt kết quả" (chỉ ghi trên dashboard). Bản sao canvas trong `design/prototype/` (Agents, Main, Jira) đã cập nhật ngày 01/12/2026. | Bạn yêu cầu (KAN-26, 01/12/2026) |

---

## 9. Các bước implement (theo thứ tự, mỗi bước kiểm được)

1. **Design.** Sửa `Agents.dc.html` (3.1, 11 chỗ), `Main.dc.html` (3.2), `Jira.dc.html` (3.3). Không mở được trên trình duyệt: đọc lại source, so cú pháp JS (dấu phẩy giữa phần tử mảng).
2. **Shared + sửa lỗi biên dịch kéo theo.** Sửa `packages/shared/src/agent-runs.ts` (4.1). Sau đó sửa cho `npm run typecheck` sạch:
   - `agents.view.ts`: `S`, KPI `waitingPhases`.
   - `use-agent-runs.ts`.
   - `agent-look.ts`: `MOOD`.
   - `jira-board.service.ts`: `boardPhase`.
   - `notification-rules.ts`: `switch`, nhánh `review`.
   - `agent-runs.service.ts`: kiểu `kind`.

   Kiểm: `npm run typecheck`.
3. **Lưu dấu duyệt.**
   - Tạo `run-review.ts` và `phase-reviews.ts` (4.2).
   - Nối vào `app.ts`: migration, `PhaseReviewsRepo`, dep `phaseReviews` trong `AgentRunsService`, field `reviewsSince`.
   - Viết `run-review.test.ts` và `phase-reviews.test.ts`.

   Kiểm: `npm test -- run-review phase-reviews`.
4. **Quy tắc trạng thái.**
   - `aidd-conventions.ts` (`phaseStateOf`, doc A6).
   - `run-builder.ts`: `reviews` trong input, `movedOnAfter`, `buildRun`, `buildSessionRuns`, bàn giao, `doneAt`, `activePhasesOf`.
   - `agent-runs.service.ts`: truyền `reviews` vào `build()`.
   - Sửa và thêm test 7.1 phần `aidd-conventions` và `buildAiddRuns`/`buildSessionRuns`/`derived views`.

   Kiểm: `npm test -- agent-runs aidd-conventions`.
5. **Duyệt và thông báo.**
   - `approve()` trong service.
   - `noticesBetween` với kind `review`.
   - Route `approve`.
   - Demo (`agent-runs.demo.ts`: r2, `DEMO_SESSION_RUNS`, `demoChat`, `withDemoApprovals`).
   - Test 7.1 phần demo, `real data`, `refuses to approve…`, `notifications.test.ts`.
6. **Tổng quan, Jira, thông báo.**
   - `agent-runs-adapters.ts`: `phaseCard`, `agentAttention`.
   - `overview.demo.ts`, `jira-board.demo.ts`, comment trong `notifications.demo.ts`.
   - Test 7.1 phần `overview.test.ts`, `jira-board.test.ts`.

   Kiểm: `npm test` (toàn bộ, PowerShell).
7. **Web.**
   - `agents.view.ts`: `openingPhaseOf`, `lookOf`, dòng thời gian, `sel.canReview`/`review`, `AgentsActions.approve`.
   - `AgentsPage.tsx`, `AgentsContent.tsx`.
   - Test 7.2.

   Kiểm: `npm test`, `npm run typecheck`.
8. **Định dạng.** `npx prettier --write .` rồi `npm run lint`. Prettier sửa file, nên đọc lại file trước khi sửa tiếp.
9. **E2E.** Làm 7.3. `npm run build`, rồi `npm run test:e2e`. Mở `test-results/agents-review-demo.png` và `agents-demo.png`, so với `Agents.dc.html` đã sửa (nút, dòng gợi ý, pill).
10. **Spec.** Mục 8.
11. **Định nghĩa xong.** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` đều sạch. Không commit nếu chưa được yêu cầu.

---

## 10. Rủi ro và điểm chưa chốt

- **Đóng session = chấp nhận:** đây là một lựa chọn. Bạn `/exit` mà chưa đọc kết quả thì vẫn thành "Hoàn tất". Đóng cửa sổ terminal có thể không phát `SessionEnd`. Khi đó mục vẫn "Chờ bạn" cho tới khi bạn duyệt hoặc gỡ ở "Cần bạn xử lý".
- **Mốc `agent-runs.reviews-since`** dùng `Clock` của app. Cơ sở dữ liệu mới, hoặc bị xóa rồi quét lại transcript, sẽ coi mọi session cũ là đã xong. Đây là chủ ý.
- **A7 vẫn chưa kiểm chứng với plugin AIDD thật.** Phase giữa chỉ "Chờ bạn" khi có notification cần bạn.
- **Id migration `0090_phase_reviews`** có thể trùng với ticket khác của đợt này. Kiểm trước khi gộp.
- **KAN-18** sửa cùng file e2e. Thống nhất con số đếm khi gộp.
- **Canvas trên claude.ai** chưa được cập nhật. Chỉ bản sao trong `design/prototype/` được sửa. Nếu bạn muốn canvas gốc khớp, cần đưa ba file `.dc.html` đã sửa lên canvas.

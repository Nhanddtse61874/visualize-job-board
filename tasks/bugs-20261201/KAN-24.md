# KAN-24 — Jira: Danh sách và Bảng có mục đích riêng, hiển thị theo cha → con

- Ticket: KAN-24 "[UX] Jira: list (ticket & pipeline agent) và board không khác nhau, cần làm rõ mục đích và hiển thị theo cha con".
- Mô tả trên Jira: "Làm rõ mục đích của từng dạng xem: list ticket, pipeline agent, board. Thiết kế lại cho dễ nhìn hơn, nhóm theo quan hệ cha con (ticket cha → sub-task). Vẽ lại trên design canvas trước, sau đó mới đưa vào code."
- Nhánh: `bugs_20261201`. Kế hoạch này chỉ đọc code; chưa sửa file nào ngoài file này.
- Spec liên quan: `spec/SPEC-jira-board.md`, `spec/SPEC-jira.md`, `spec/SPEC-overview.md`, `spec/SPEC-agent-runs.md`, `spec/SPEC-chibi-theme.md`.

---

## 1. Hiện trạng

### 1.1 Màn Jira hôm nay có gì

`apps/web/src/pages/jira/JiraContent.tsx` (port của `design/prototype/Jira.dc.html`) xếp dọc các khung:

| Khung | Code | Prototype | Hiển thị |
|---|---|---|---|
| Bộ lọc | `JiraContent.tsx:93-234` | `Jira.dc.html:72-113` | Phạm vi, Người được giao, Loại, Ưu tiên, Agent, Hạn, Tìm |
| Chỉ số | `JiraContent.tsx:236-266` | `:115-126` | 5 thẻ |
| Biểu đồ | `JiraContent.tsx:268-372` | `:128-159` | 3 biểu đồ thanh + ticket xong 14 ngày |
| **Ticket & pipeline agent** (cây) | `JiraContent.tsx:374-495`, view `jira.view.ts:350-408` | `:161-210`, logic `:548-581` | Mỗi ticket một dòng; sub-task thụt vào dưới ticket cha; bên phải là pipeline phase của lần chạy gần nhất |
| Dòng thời gian theo hạn | `JiraContent.tsx:497-558` | `:212-237` | 22 cột ngày, mỗi ticket mở một chip |
| **Bảng** | `JiraContent.tsx:560-715`, view `jira.view.ts:436-480` | `:239-284`, logic `:608-632` | Cột theo trạng thái Jira; thẻ ticket (không phải sub-task) kèm danh sách SUB-TASK lồng bên trong |
| Panel chi tiết | `JiraContent.tsx:718-932` | `:288-357` | Thông tin, mô tả, sub-task, các lần chạy |

### 1.2 Vì sao "Ticket & pipeline agent" và "Bảng" trông như nhau

1. **Cùng một tập ticket, cùng một cách nhóm.** Cả hai đều liệt kê mọi ticket đang lọc (`visible`) và cả hai đều lồng sub-task dưới ticket cha theo `parentKey` (cây: `jira.view.ts:404-407`; bảng: `jira.view.ts:442`). Thẻ trên bảng và dòng trên cây mang cùng các nhãn: mã, loại, ưu tiên, tiêu đề, trạng thái agent.
2. **Bảng không thật sự là bảng theo trạng thái cho sub-task.** Sub-task không có thẻ riêng; nó nằm trong thẻ ticket cha, tức là ở cột trạng thái của ticket cha, không phải của chính nó. Ví dụ demo: PROJ-152 ("To Do") hiện trong thẻ PROJ-140 ở cột IN PROGRESS. Vì vậy bảng chỉ là "cây xếp theo trạng thái của ticket cha".
3. **Bảng trùng nguyên văn khung "Task Jira của tôi" ở Tổng quan** (`Main.dc.html:168-200`, `overview.view.ts:208-247`): cùng thẻ, cùng khối SUB-TASK lồng bên trong.
4. **Không có chỗ nào nói mỗi dạng dùng để làm gì.** Tiêu đề phụ của bảng chỉ mô tả cách vẽ ("Cột theo trạng thái Jira · ticket lớn gom sub-task bên trong…"); cây không có tiêu đề phụ.
5. **Trên dữ liệu thật, cả hai còn mất luôn quan hệ cha con** (mục 1.3), nên cây là một danh sách phẳng và bảng là đúng danh sách đó chia cột. Đây chính là "Jira hiện tại chỉ list out tất cả task".

### 1.3 Nguyên nhân gốc trên dữ liệu thật: dashboard không bao giờ đọc được ticket cha

Kiểm chứng ngày 01/12/2026 trên site thật `visualize-job-board.atlassian.net`, cùng Atlassian MCP v2 mà dashboard dùng (cùng dạng `getAccessibleAtlassianResources` `{ data: { resources } }` và `customFields` như `SPEC-jira.md` mô tả):

- `searchJiraIssuesUsingJql` có tham số `view` (`compact` mặc định / `evidence` / `full`). Mô tả công cụ: "Explicit fields remain view-filtered. Use evidence for parent, resolution date…".
- JQL `parent is not EMPTY`, `fields: [summary, issuetype, parent, status, assignee]`, **không có `view`** → 5 ticket SAM1-6…10 trả về **không có trường `parent`**.
- Cùng câu đó với `view: 'full'` → `parent: { id, key: 'SAM1-1', fields: { summary, status: { name, statusCategory: { key } }, issuetype: { name: 'Epic' } } }`, và `issuetype` có thêm `hierarchyLevel` (Epic = 1, Task = 0, sub-task = -1).
- `AtlassianMcpJiraSource.search()` (`apps/server/src/modules/jira/mcp-jira-source.ts:146-159`) gửi `jql`, `cloudId`, `fields`, `maxResults` nhưng **không gửi `view`**. Vì vậy `parseIssues` (`jira-source.ts:140`) luôn đọc `parentKey = null` trên dữ liệu thật.
- Hệ quả: cây phẳng; bảng không lồng sub-task; khung Jira ở Tổng quan không lồng sub-task; Agent & phase không gom lần chạy theo ticket cha (`run-builder.ts:162-176`); `list_tasks` của MCP server luôn trả `parent: null` (`mcp-server.ts:42`). Theo mô tả công cụ, dạng `compact` cũng bỏ `resolutiondate` (chưa quan sát được vì site chưa có ticket nào có resolution).
- Dữ liệu thật hiện tại của người dùng: project KAN có 26 ticket, tất cả là Task, không có Epic, không có sub-task; 4 ticket giao cho người dùng (KAN-1…4). "Của tôi" = 4 dòng phẳng, "Cả project" (nếu cấu hình KAN) = 26 dòng phẳng. Hàm JQL `issuetype in subTaskIssueTypes()` chạy được trên site này (trả 0 kết quả, không lỗi). Tên loại sub-task của site là "Subtask" (regex `SUBTASK_TYPE` đã khớp).

### 1.4 Chỗ nhóm cha → con bị vỡ (kể cả khi đã đọc được ticket cha)

Kiểm bằng seed demo (`jira.demo.ts`, `Jira.dc.html` dòng 417-445) và đường code dữ liệu thật:

| # | Trường hợp | Cây (Ticket & pipeline agent) | Bảng | Tổng quan |
|---|---|---|---|---|
| a | **Sub-task mồ côi**: sub-task của bạn, ticket cha giao cho người khác nên không nằm trong "Của tôi" (rất phổ biến khi team giao sub-task) | Thành dòng gốc, không có gì cho biết nó thuộc ticket nào (`jira.view.ts:404`) | **Biến mất** vì bảng chỉ lấy `type !== 'Sub-task'` (`jira.view.ts:440`) | **Biến mất**: vào `subtasks` (`overview.service.ts:143`) nhưng không có thẻ cha nào nhận (`:234-236`), dù vẫn được đếm trong "+ N sub-task" (`:151`). Hiện chưa lộ vì `parentKey` luôn null; **sẽ lộ ngay khi sửa mục 1.3** |
| b | **Bộ lọc ẩn ticket cha nhưng giữ sub-task**. Demo `?agent=running`: khớp PROJ-142, 146, 148, 154 | PROJ-142 thành dòng gốc, mất ngữ cảnh PROJ-140 | PROJ-142 **biến mất** (cha 140 bị lọc, 142 là sub-task) | — |
| c | Demo `?type=Sub-task`: "Hiện 7/21" | 7 dòng gốc mồ côi | **Mọi cột 0 thẻ** | — |
| d | "Cả project": tối đa 200 ticket `ORDER BY updated DESC`, ticket cha có thể nằm ngoài | như (a) | như (a) | — |
| e | Sub-task có trạng thái khác ticket cha (PROJ-152 To Do, cha In Progress) | đúng | Sai cột (nằm trong thẻ cha ở IN PROGRESS) | như bảng |
| f | Ba tầng Epic → Story → Sub-task (khi đã đọc `parent` cho mọi loại) | Cháu biến mất: chỉ vẽ con trực tiếp của dòng gốc (`jira.view.ts:405-407`) | Story vừa là thẻ riêng vừa nằm trong thẻ Epic (trùng) | Story của Epic là thẻ riêng (đúng) |
| g | Câu đọc sub-task `parent in (<ticket của bạn>)` (`mcp-jira-source.ts:83-87`) không giới hạn loại | Nếu bạn được giao một Epic, Story của đồng đội dưới Epic đó vào "Của tôi" như ticket phẳng, không phải của bạn | như cây | Thành thẻ và được đếm trong "Ticket Jira đang mở" |
| h | `parent.key` từ Jira không được kiểm tra dạng (`jira-source.ts:140`) | — | — | — (sẽ dùng để dựng link nên phải kiểm) |

---

## 2. Quyết định (chế độ tự quyết)

1. **Đọc ticket cha: gửi `view: 'full'` cho `searchJiraIssuesUsingJql` khi công cụ có tham số `view` và giá trị `full`.** Lý do: không có `parentKey` thì không màn nào nhóm cha → con được; `full` trả đúng các trường đã xin.
2. **Quan hệ cha con chỉ là ticket → sub-task.** `parentKey` chỉ được giữ khi ticket là sub-task (`subtask: true`, `hierarchyLevel === -1` hoặc tên khớp `SUBTASK_TYPE`); Epic của một Story/Task bị bỏ. Lý do: đúng yêu cầu "(ticket cha → sub-task)", đúng chú thích sẵn có của `JiraIssue.parentKey`, và giữ nguyên nghĩa của `parentKey` cho cách gom lần chạy AIDD (Team Lead → sub-task) ở Agent & phase. Nhóm theo Epic để V2.
3. **Câu đọc sub-task chỉ lấy loại sub-task** (`… AND issuetype in subTaskIssueTypes()`). Lý do: khớp `SPEC-jira.md` ("sub-task của các ticket đó") và chặn Story của đồng đội lọt vào "Của tôi" (1.4 g).
4. **Giữ tiêu đề ticket cha** (`parentTitle`, đọc từ `parent.fields.summary`). Lý do: đặt tên được cho ticket cha không nằm trong danh sách mà không phải gọi Jira thêm.
5. **Gộp "Ticket & pipeline agent" và "Bảng" thành một khung "Ticket" có nút "Cách xem": Danh sách | Bảng.** Mỗi lần chỉ một dạng, câu mục đích hiện ngay cạnh nút. Lý do: hai dạng không còn nằm chồng lên nhau trên cùng trang, và người xem biết mình đang xem theo trục nào.
6. **Mặc định là Danh sách; dạng đang xem nằm trên URL (`?view=board`).** Lý do: Danh sách mang đúng phần chỉ màn này có (cha → con + pipeline); bảng ticket của bạn đã có ở Tổng quan.
7. **Danh sách = "việc gì thuộc việc gì, agent đang làm tới đâu".** Dòng ticket cha có thanh tiến độ (mỗi sub-task một đoạn, màu theo trạng thái agent) và "x/n sub-task xong"; sub-task thụt vào, có nét nối. Pipeline agent giữ ở bên phải mỗi dòng. Lý do: pipeline thuộc về một ticket; tách thành dạng thứ ba sẽ là lần liệt kê thứ ba của cùng các ticket. Bộ lọc "Agent" đã đủ để chỉ xem ticket có agent đang chạy / chờ / lỗi.
8. **Tiến độ của ticket cha tính trên mọi sub-task của phạm vi, không theo bộ lọc.** Lý do: lọc không được làm "0/4 xong" thành "0/1 xong".
9. **Mở/gập:** mỗi ticket cha gập riêng như cũ; thêm nút "Gập tất cả" / "Mở tất cả". Mặc định mở hết. Trạng thái gập giữ trong trang (không lên URL) như hiện tại. Lý do: sub-task là nơi agent AIDD làm việc, gập mặc định sẽ giấu pipeline.
10. **Bộ lọc và quan hệ cha con:** bộ lọc vẫn chọn từng ticket. Ở Danh sách, ticket khớp mà ticket cha không hiện (bị lọc, hoặc ngoài phạm vi / ngoài 200 ticket) nằm dưới một **dòng ngữ cảnh** của ticket cha: mã, tiêu đề, "Ticket cha · không khớp bộ lọc" hoặc "Ticket cha · ngoài phạm vi đang xem", nút "Mở trong Jira". Dòng ngữ cảnh gập được, không tính vào "Hiện N/M ticket", không mở panel. Ticket cha khớp chỉ hiện các sub-task khớp. Lý do: giữ được cây mà không làm sai số đếm.
11. **Bảng = "việc đang ở bước nào của quy trình Jira".** Mỗi ticket và sub-task khớp là một thẻ ở cột trạng thái của chính nó, xếp theo thứ tự của Danh sách (sub-task đứng ngay sau ticket cha nếu cùng cột). Thẻ sub-task có dòng "Thuộc PROJ-140 · Lobby realtime v2"; thẻ ticket cha thay danh sách SUB-TASK lồng bằng một dòng "SUB-TASK ▮▮▮ x/n xong". Lý do: bảng nói đúng trạng thái của từng việc và không còn lặp lại cây. Nút "Giao cho agent" trên thẻ theo cùng quy tắc với panel (`assignLabelOf`).
12. **Panel:** dòng "Ticket cha" ghi cả tiêu đề ("PROJ-140 · Lobby realtime v2"). Lý do: rẻ, giúp đọc quan hệ khi mở một sub-task.
13. **Không đổi:** chỉ số, biểu đồ, dòng thời gian, panel (trừ mục 12), khung Jira ở Tổng quan (vẫn theo `Main.dc.html`). "Đi tới mục" thay hai mục cũ bằng một mục "Ticket".
14. **Tổng quan:** sub-task có ticket cha không nằm trên bảng vẫn là một thẻ riêng (giữ đúng cách nó hiện hôm nay trên dữ liệu thật). Lý do: sửa mục 1 không được làm sub-task biến khỏi Tổng quan.

---

## 3. Thay đổi design — `design/prototype/Jira.dc.html`

Sửa prototype trước, rồi mới sửa app. Giữ phong cách markup sẵn có (style inline, `sc-if` / `sc-for`, `renderVals()`), chỉ dùng màu đã có trong file (theme Chibi tự đổi mọi màu theo quy tắc trong `apps/web/src/styles/chibi-theme.ts`, nên không cần bảng màu mới).

### 3.1 Markup

1. **Xóa** khung `<section aria-labelledby="tree-title">` (dòng 161-210) và khung `<section aria-labelledby="board-title">` (dòng 239-284).
2. **Chèn** vào đúng chỗ khung cây cũ (sau khung Biểu đồ, trước "Dòng thời gian theo hạn") khung mới dưới đây. Các khối ghi "giữ nguyên dòng …" là chép y nguyên từ file hiện tại.

```html
<section aria-labelledby="tickets-title" style="background: #12141A; border: 1px solid #262A33; border-radius: 14px; overflow: hidden">
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px">
<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px">
<h2 id="tickets-title" style="margin: 0; font-size: 16px; font-weight: 600">Ticket</h2>
<div role="group" aria-label="Cách xem" style="display: flex; padding: 3px; border-radius: 10px; background: #0D0F13; border: 1px solid #262A33">
<button type="button" onClick="{{pickList}}" aria-pressed="{{listOn}}" style="{{listStyle}}">Danh sách</button>
<button type="button" onClick="{{pickBoard}}" aria-pressed="{{boardOn}}" style="{{boardStyle}}">Bảng</button>
</div>
</div>
<span style="font-size: 12px; color: #8A93A2">{{viewHint}}</span>
</div>

<sc-if value="{{isList}}" hint-placeholder-val="{{true}}">
<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; padding: 10px 18px; border-top: 1px solid #232731">
<div style="display: flex; gap: 14px; font-size: 12px; color: #A0A8B6; flex-wrap: wrap">
<!-- giữ nguyên 5 chú thích Xong / Đang chạy / Chờ bạn / Lỗi / Chưa tới (dòng 165-169 cũ) -->
</div>
<sc-if value="{{canFoldAll}}" hint-placeholder-val="{{true}}">
<button type="button" onClick="{{foldAll}}" style="height: 32px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; font-weight: 500; cursor: pointer">{{foldAllLabel}}</button>
</sc-if>
</div>
<ul style="list-style: none; margin: 0; padding: 0; border-top: 1px solid #232731">
<sc-if value="{{treeEmpty}}" hint-placeholder-val="{{false}}">
<li style="padding: 16px 18px; font-size: 13px; color: #8A93A2">Không có ticket nào khớp bộ lọc.</li>
</sc-if>
<sc-for list="{{tree}}" as="t" hint-placeholder-count="8">
<li style="{{t.rowStyle}}">
<span style="width: 28px; flex-shrink: 0; display: flex; justify-content: center">
<sc-if value="{{t.canToggle}}" hint-placeholder-val="{{false}}">
<!-- giữ nguyên nút gập (dòng 180 cũ) -->
</sc-if>
<sc-if value="{{t.isChild}}" hint-placeholder-val="{{false}}">
<span aria-hidden="true" style="width: 10px; height: 14px; margin-top: -14px; box-sizing: border-box; border-left: 1.5px solid #3A404D; border-bottom: 1.5px solid #3A404D; border-bottom-left-radius: 5px"></span>
</sc-if>
</span>
<sc-if value="{{t.ghost}}" hint-placeholder-val="{{false}}">
<span style="flex: 1 1 300px; min-width: 0; display: flex; flex-direction: column; gap: 4px">
<span style="display: flex; align-items: center; gap: 8px; min-width: 0">
<span style="font-size: 12px; font-family: 'JetBrains Mono', monospace; color: #9CC2FF; flex-shrink: 0">{{t.key}}</span>
<span style="font-size: 13px; font-weight: 500; color: #A0A8B6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{t.title}}</span>
</span>
<span style="font-size: 12px; color: #8A93A2">{{t.ghostNote}}</span>
</span>
<a href="{{t.url}}" aria-label="{{t.linkLabel}}" style="flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font-size: 12px; font-weight: 500; text-decoration: none">Mở trong Jira <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6 M15 3h6v6 M10 14L21 3"></path></svg></a>
</sc-if>
<sc-if value="{{t.real}}" hint-placeholder-val="{{true}}">
<button type="button" onClick="{{t.open}}" style="{{t.mainStyle}}">
<!-- giữ nguyên dòng 1: mã, loại, ưu tiên, tiêu đề (dòng 184-189 cũ) -->
<span style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 12px; color: #A0A8B6">
<span>{{t.status}}</span>
<span>{{t.who}}</span>
<span style="{{t.dueStyle}}">{{t.dueText}}</span>
<sc-if value="{{t.hasKids}}" hint-placeholder-val="{{false}}">
<span style="display: inline-flex; align-items: center; gap: 6px"><span aria-hidden="true" style="display: flex; gap: 2px; width: 96px; height: 6px; flex-shrink: 0"><sc-for list="{{t.kidSegs}}" as="g" hint-placeholder-count="3"><span title="{{g.tip}}" style="{{g.style}}"></span></sc-for></span>{{t.kidsInfo}}</span>
</sc-if>
</span>
</button>
<!-- giữ nguyên khối pipeline bên phải (dòng 196-206 cũ) -->
</sc-if>
</li>
</sc-for>
</ul>
</sc-if>

<sc-if value="{{isBoard}}" hint-placeholder-val="{{false}}">
<sc-if value="{{boardEmpty}}" hint-placeholder-val="{{false}}">
<p style="margin: 0; padding: 16px 18px; font-size: 13px; color: #8A93A2; border-top: 1px solid #232731">Không có ticket nào khớp bộ lọc.</p>
</sc-if>
<!-- giữ nguyên khung cuộn và lưới cột (dòng 244-248 cũ: nền chấm, grid 4 cột, tiêu đề cột {{col.name}} / {{col.count}}) -->
<sc-for list="{{col.cards}}" as="c" hint-placeholder-count="4">
<div style="{{c.cardStyle}}">
<sc-if value="{{c.isChild}}" hint-placeholder-val="{{false}}">
<div style="font-size: 11px; color: #8A93A2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{c.parentLine}}</div>
</sc-if>
<!-- giữ nguyên: hàng mã/loại/ưu tiên, tiêu đề, dòng trạng thái agent, nút giao việc (dòng 251-263 cũ) -->
<sc-if value="{{c.hasKids}}" hint-placeholder-val="{{false}}">
<div style="border-top: 1px solid #2A2F3A; padding-top: 8px; display: flex; align-items: center; gap: 8px">
<span style="font-size: 10px; font-weight: 700; letter-spacing: 0.06em; color: #8A93A2">SUB-TASK</span>
<span aria-hidden="true" style="flex: 1; min-width: 0; display: flex; gap: 2px; height: 6px"><sc-for list="{{c.kidSegs}}" as="g" hint-placeholder-count="3"><span title="{{g.tip}}" style="{{g.style}}"></span></sc-for></span>
<span style="font-size: 11px; font-family: 'JetBrains Mono', monospace; color: #A0A8B6">{{c.kidsInfo}}</span>
</div>
</sc-if>
</div>
</sc-for>
<!-- đóng các thẻ của cột / lưới / khung cuộn như cũ (dòng 280-283 cũ) -->
</sc-if>
</section>
```

   Khối SUB-TASK lồng cũ của thẻ (dòng 264-277) bị **bỏ**, vì sub-task giờ là thẻ riêng. Câu phụ cũ của khung Bảng ("Cột theo trạng thái Jira · ticket lớn gom sub-task bên trong · cột Done giữ 14 ngày") được thay bằng `{{viewHint}}`.

3. **"Đi tới mục"** (dòng 363-367): bỏ hai link `#tree-title` và `#board-title`; thêm sau link "Biểu đồ":

```html
<a href="#tickets-title" onClick="{{closeNav}}" style="display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 0 10px; border-radius: 9px; color: #E7E9EE; text-decoration: none; font-size: 13px"><span style="width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: #7FB2FF"></span>Ticket</a>
```

   Thứ tự còn lại: Bộ lọc · Biểu đồ · Ticket · Dòng thời gian theo hạn.

### 3.2 `renderVals()`

1. `this.state` thêm `view: 'list'`.
2. Thay dòng `var inScope = ALL.filter(...)` (dòng 455) bằng:

```js
    var scoped = ALL.filter(function (t) { return st.scope === 'project' || t.mine; });
    var scopedKeys = {};
    scoped.forEach(function (t) { scopedKeys[t.key] = true; });
    var inScope = scoped.filter(function (t) { return st.scope !== 'project' || !st.who || t.who === st.who; });
```

3. Thay toàn bộ từ `function rowOf(t, child, hasKids)` tới hết vòng dựng `tree` (dòng 561-581) bằng:

```js
    // Progress of a parent: every sub-task of the scope, one segment each, whatever the filters.
    function progressOf(key) {
      var kids = scoped.filter(function (c) { return c.parent === key; });
      return {
        n: kids.length,
        done: kids.filter(function (x) { return x.s === 'done'; }).length,
        segs: kids.map(function (x) { return { tip: x.key + ' · ' + x.agent, style: 'flex:1;min-width:2px;height:100%;border-radius:999px;background:' + S[x.s].bar }; })
      };
    }
    function foldOf(key, foldable) {
      var expanded = foldable && !st.collapsed[key];
      return {
        canToggle: foldable, expanded: expanded ? 'true' : 'false', toggleLabel: (expanded ? 'Gập ' : 'Mở ') + 'sub-task của ' + key,
        chevron: expanded ? I.down : I.right,
        toggle: function () { var c = Object.assign({}, st.collapsed); c[key] = !c[key]; self.setState({ collapsed: c }); }
      };
    }
    function rowOf(t, depth, foldable) {
      var selected = st.sel === t.key;
      var pr = progressOf(t.key);
      return Object.assign(foldOf(t.key, foldable), {
        ghost: false, real: true, isChild: depth > 0,
        key: t.key, title: t.title, type: t.type, prio: t.prio, status: t.status, who: t.who,
        dueText: dueText(t), dueStyle: dueStyle(t), agent: t.agent, noRun: !t.run, phases: phasesOf(t),
        hasKids: pr.n > 0, kidsInfo: pr.done + '/' + pr.n + ' sub-task xong', kidSegs: pr.segs,
        open: pick(t.key), typeStyle: typeStyle, prioStyle: prioStyle(t.prio),
        rowStyle: 'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:10px 18px 10px ' + (18 + 28 * depth) + 'px;border-bottom:1px solid #1E222B;' + (selected ? 'background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF' : depth ? 'background:#101217' : ''),
        mainStyle: 'flex:1 1 300px;min-width:0;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:left;padding:4px 6px;margin:-4px -6px;border-radius:8px;background:transparent;border:0;font:inherit;color:#E7E9EE;cursor:pointer'
      });
    }
    // Context row: the parent of a shown sub-task, itself not shown (filtered out, or outside the scope).
    function ghostOf(key, sample) {
      var p = byKey[key];
      return Object.assign(foldOf(key, true), {
        ghost: true, real: false, isChild: false, key: key,
        title: p ? p.title : (sample.parentTitle || ''),
        ghostNote: scopedKeys[key] ? 'Ticket cha · không khớp bộ lọc' : 'Ticket cha · ngoài phạm vi đang xem',
        url: 'https://acme.atlassian.net/browse/' + key, linkLabel: 'Mở ' + key + ' trong Jira',
        rowStyle: 'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:8px 18px;border-bottom:1px solid #1E222B;background:#0D0F13'
      });
    }
    // Reading order: roots in Jira's order, each followed by its sub-tasks. folds=false also walks folded parents (the board).
    function walk(folds) {
      var out = [], seen = {}, ghosts = {};
      function kidsOf(key) { return visible.filter(function (c) { return c.parent === key; }); }
      function visit(t, depth) {
        if (seen[t.key]) return;
        seen[t.key] = true;
        var kids = kidsOf(t.key);
        out.push({ t: t, depth: depth, foldable: kids.length > 0 });
        if (!folds || !st.collapsed[t.key]) kids.forEach(function (c) { visit(c, depth + 1); });
      }
      visible.forEach(function (t) {
        if (t.parent && visibleKeys[t.parent]) return;
        if (!t.parent) { visit(t, 0); return; }
        if (ghosts[t.parent]) return;
        ghosts[t.parent] = true;
        out.push({ ghost: t.parent, sample: t });
        if (!folds || !st.collapsed[t.parent]) kidsOf(t.parent).forEach(function (c) { visit(c, 1); });
      });
      return out;
    }
    var tree = walk(true).map(function (e) { return e.ghost ? ghostOf(e.ghost, e.sample) : rowOf(e.t, e.depth, e.foldable); });
    var foldKeys = [];
    visible.forEach(function (t) { if (t.parent && foldKeys.indexOf(t.parent) < 0) foldKeys.push(t.parent); });
    var allFolded = foldKeys.length > 0 && foldKeys.every(function (k) { return st.collapsed[k]; });
```

4. Thay khối `// Board` (dòng 608-632) bằng:

```js
    // Board: every ticket in the column of its own status, in the order of the list.
    var colsDef = [['TO DO', 'To Do'], ['IN PROGRESS', 'In Progress'], ['IN REVIEW', 'In Review'], ['DONE', 'Done']];
    var boardOrder = walk(false).filter(function (e) { return !e.ghost; }).map(function (e) { return e.t; });
    var cols = colsDef.map(function (cd) {
      var cards = boardOrder.filter(function (t) { return t.status === cd[1]; }).map(function (t) {
        var a = assignLabel(t);
        var s = t.s;
        var pr = progressOf(t.key);
        var pt = t.parent ? (byKey[t.parent] ? byKey[t.parent].title : (t.parentTitle || '')) : '';
        return {
          key: t.key, title: t.title, prio: t.prio, type: t.type, agent: t.agent, open: pick(t.key),
          icon: s === 'idle' ? I.dash : s === 'you' ? I.user : s === 'done' ? I.check : I.layers,
          assign: a, hasAssign: a !== '',
          isChild: !!t.parent, parentLine: t.parent ? 'Thuộc ' + t.parent + (pt ? ' · ' + pt : '') : '',
          hasKids: pr.n > 0, kidsInfo: pr.done + '/' + pr.n + ' xong', kidSegs: pr.segs,
          // typeStyle, prioStyle, avatarStyle, agentTextStyle, dotStyle, cardStyle: giữ nguyên dòng 624-628 cũ
        };
      });
      var subs = cards.filter(function (c) { return c.isChild; }).length;
      return { name: cd[0], count: subs ? (cards.length - subs) + ' · ' + subs + ' sub' : String(cards.length), cards: cards };
    });
```

5. Panel (dòng 646): `['Ticket cha', t0.parent ? t0.parent + (byKey[t0.parent] ? ' · ' + byKey[t0.parent].title : '') : '—']`.
6. `return { … }` thêm (giữ mọi trường cũ, `tree`/`treeEmpty` giữ tên):

```js
      isList: st.view !== 'board', isBoard: st.view === 'board',
      listOn: st.view !== 'board' ? 'true' : 'false', boardOn: st.view === 'board' ? 'true' : 'false',
      listStyle: seg(st.view !== 'board'), boardStyle: seg(st.view === 'board'),
      pickList: function () { self.setState({ view: 'list' }); }, pickBoard: function () { self.setState({ view: 'board' }); },
      viewHint: st.view === 'board' ? 'Cột theo trạng thái Jira · mỗi ticket và sub-task nằm ở cột của chính nó · cột Done giữ 14 ngày' : 'Ticket cha → sub-task · bên phải là pipeline agent của lần chạy gần nhất',
      canFoldAll: foldKeys.length > 0, foldAllLabel: allFolded ? 'Mở tất cả' : 'Gập tất cả',
      foldAll: function () { var c = {}; if (!allFolded) foldKeys.forEach(function (k) { c[k] = true; }); self.setState({ collapsed: c }); },
      boardEmpty: boardOrder.length === 0,
```

   `t.real` chỉ có trong prototype (vì `sc-if` không có nhánh "else"); view model của app không cần trường này.

7. Dữ liệu mẫu (`ALL`) **không đổi**: seed demo trên server vẫn trùng prototype, nên Tổng quan demo không lệch `Main.dc.html`. Dòng ngữ cảnh xuất hiện trong prototype khi chọn bộ lọc (ví dụ Agent = Lỗi → dòng ngữ cảnh PROJ-140 trên PROJ-149).

### 3.3 Canvas

Ticket yêu cầu vẽ trên canvas trước. Nếu phiên implement có công cụ của canvas (`Mz7iYZZtUjng7uvjyzZEjG`, artboard `Jira.dc.html`), áp đúng các thay đổi 3.1-3.2 lên canvas rồi chép lại vào `design/prototype/`. Nếu không có, sửa `design/prototype/Jira.dc.html` như trên và ghi rõ trong báo cáo cuối rằng canvas cần được chép tay (không chặn các bước sau).

---

## 4. Thay đổi server / shared / web

### 4.1 `packages/shared/src/jira.ts`

```ts
  /** Key of the parent of a sub-task; null for any other issue (the Epic of a story is not kept). */
  parentKey: string | null;
  /** Summary of that parent, as Jira sends it with the sub-task; names a parent that is not in the list. Absent in lists cached before 01/12/2026. */
  parentTitle?: string | null;
```

Không đổi `events.ts` (payload `jira.changed` là `JiraIssue[]`, tự mang trường mới). Không có zod schema nào cho `JiraIssue`.

### 4.2 `apps/server/src/modules/jira/jira-source.ts` — `parseIssues`

```ts
    const parentFields = isObject(parent.fields) ? parent.fields : {};
    const subtask =
      issueType.subtask === true ||
      issueType.hierarchyLevel === -1 ||
      SUBTASK_TYPE.test(text(issueType.name) ?? '');
    // Only the parent of a sub-task is a "ticket cha"; the key is checked before it is used in a link.
    const rawParent = subtask ? text(parent.key) : undefined;
    const parentKey = rawParent && ISSUE_KEY.test(rawParent) ? rawParent : null;
```

và trong object trả về: `type: subtask ? 'Sub-task' : (text(issueType.name) ?? 'Task')`, `parentKey`, `parentTitle: parentKey ? (text(parentFields.summary) ?? null) : null`.

### 4.3 `apps/server/src/modules/jira/mcp-jira-source.ts`

1. Hàm mới cạnh `findFields`:

```ts
/**
 * Whether the search tool offers the 'full' view. Atlassian MCP v2 trims results to 'compact' by
 * default, which drops `parent` (and the resolution date) even when they are asked for in `fields`
 * (observed 01/12/2026); 'full' returns exactly the fields asked for.
 */
function offersFullView(properties: Record<string, unknown> | undefined): boolean {
  const view = properties?.view;
  if (typeof view !== 'object' || view === null) return false;
  const values = (view as { enum?: unknown }).enum;
  return !Array.isArray(values) || values.includes('full');
}
```

2. Trong `search()`, sau dòng `fields`: `if (offersFullView(search.inputSchema.properties)) args.view = 'full';`
3. Trong `listMyIssues()`, câu đọc sub-task:

```ts
        `parent in (${parents.slice(0, MAX_PARENTS).join(', ')}) AND issuetype in subTaskIssueTypes() ORDER BY key ASC`,
```

4. `getIssueDescription()` không đổi (đã kiểm: `getJiraIssue` với `fields: ['description']` trả mô tả mà không cần `view`).

### 4.4 `apps/server/src/modules/overview/overview.service.ts` — `get()` (dòng 142-143)

```ts
    // A sub-task sits on its parent's card only when the parent is on the board; otherwise it is a card of its own.
    const parentKeys = new Set(issues.filter((issue) => issue.type !== 'Sub-task').map((issue) => issue.key));
    const nested = (issue: JiraIssue): boolean =>
      issue.type === 'Sub-task' && issue.parentKey !== null && parentKeys.has(issue.parentKey);
    const tickets = issues.filter((issue) => !nested(issue));
    const subtasks = issues.filter(nested);
```

`columns()` không đổi. Thẻ của sub-task mồ côi giữ trạng thái mặc định `IDLE_TICKET` như hôm nay (không đổi hành vi).

`jira-board.service.ts`, `jira.service.ts`, `app.ts`, demo seed: **không đổi**.

### 4.5 `apps/web/src/pages/jira/jira.view.ts`

1. Kiểu và action:

```ts
/** "Danh sách" (parent → sub-task with agent pipelines) or "Bảng" (one column per Jira status). */
export type JiraViewMode = 'list' | 'board';

export interface JiraUiState extends JiraFilters {
  sel: string;
  collapsed: Record<string, boolean>;
  /** In the URL as `view=board`; the list when absent. Not a filter: "Xóa lọc" keeps it. */
  view: JiraViewMode;
}

export interface JiraActions {
  // …các action cũ…
  setView(view: JiraViewMode): void;
  /** Folds exactly these parents; an empty list unfolds every parent. */
  setFolded(keys: string[]): void;
}

const LIST_HINT = 'Ticket cha → sub-task · bên phải là pipeline agent của lần chạy gần nhất';
const BOARD_HINT =
  'Cột theo trạng thái Jira · mỗi ticket và sub-task nằm ở cột của chính nó · cột Done giữ 14 ngày';
```

   `EMPTY_FILTERS` **không** thêm `view` (nếu thêm, "Xóa lọc" sẽ xóa luôn cách xem).

2. Thay phần "Tree with agent pipelines" (dòng 375-408; giữ `phasesOf` 351-374) bằng:

```ts
  // ---- Parent → sub-task ------------------------------------------------------------------------
  const byKey = new Map(data.tickets.map((ticket) => [ticket.key, ticket]));
  const kidsOf = (key: string, list: BoardTicket[]): BoardTicket[] =>
    list.filter((entry) => entry.parentKey === key);
  const parentTitleOf = (ticket: BoardTicket): string | null =>
    ticket.parentKey ? (byKey.get(ticket.parentKey)?.title ?? ticket.parentTitle ?? null) : null;
  /** Every sub-task of the scope counts, whatever the filters: the progress of a parent never hides work. */
  function progressOf(key: string) {
    const kids = kidsOf(key, data.tickets);
    return {
      hasKids: kids.length > 0,
      done: kids.filter((kid) => kid.work.status === 'done').length,
      n: kids.length,
      kidSegs: kids.map((kid) => ({
        key: kid.key,
        tip: `${kid.key} · ${kid.work.text}`,
        style: `flex:1;min-width:2px;height:100%;border-radius:999px;background:${STATUS[kid.work.status].bar}`,
      })),
    };
  }
  const foldOf = (key: string, foldable: boolean) => {
    const expanded = foldable && !ui.collapsed[key];
    return {
      canToggle: foldable,
      expanded,
      toggleLabel: `${expanded ? 'Gập' : 'Mở'} sub-task của ${key}`,
      chevron: expanded ? CHEVRON_DOWN : CHEVRON_RIGHT,
      toggle: () => actions.toggle(key),
    };
  };

  type Entry =
    | { ticket: BoardTicket; depth: number; foldable: boolean }
    | { ghostKey: string; sample: BoardTicket };
  /**
   * The tickets in reading order: roots in Jira's order, each followed by its sub-tasks. A matching
   * ticket whose parent is not shown comes under a context row of that parent. Every matching ticket
   * appears once; `honourFolds` leaves out the sub-tasks of folded parents (the list, not the board).
   */
  function walk(honourFolds: boolean): Entry[] {
    const out: Entry[] = [];
    const seen = new Set<string>();
    const ghosts = new Set<string>();
    const unfolded = (key: string): boolean => !honourFolds || !ui.collapsed[key];
    const visit = (ticket: BoardTicket, depth: number): void => {
      if (seen.has(ticket.key)) return;
      seen.add(ticket.key);
      const kids = kidsOf(ticket.key, visible);
      out.push({ ticket, depth, foldable: kids.length > 0 });
      if (unfolded(ticket.key)) for (const kid of kids) visit(kid, depth + 1);
    };
    for (const ticket of visible) {
      const parent = ticket.parentKey;
      if (parent && visibleKeys.has(parent)) continue; // drawn under its parent
      if (!parent) {
        visit(ticket, 0);
        continue;
      }
      if (ghosts.has(parent)) continue;
      ghosts.add(parent);
      out.push({ ghostKey: parent, sample: ticket });
      if (unfolded(parent)) for (const kid of kidsOf(parent, visible)) visit(kid, 1);
    }
    return out;
  }

  const rowOf = (ticket: BoardTicket, depth: number, foldable: boolean) => {
    const selected = ui.sel === ticket.key;
    const progress = progressOf(ticket.key);
    return {
      ghost: false as const,
      isChild: depth > 0,
      ...foldOf(ticket.key, foldable),
      key: ticket.key,
      title: ticket.title,
      type: ticket.type,
      prio: ticket.priority,
      status: ticket.status,
      who: whoOf(ticket),
      dueText: dueText(ticket),
      dueStyle: dueStyle(ticket),
      agent: ticket.work.text,
      noRun: ticket.runs.length === 0,
      phases: phasesOf(ticket),
      hasKids: progress.hasKids,
      kidsInfo: `${progress.done}/${progress.n} sub-task xong`,
      kidSegs: progress.kidSegs,
      open: pick(ticket.key),
      typeStyle: TYPE_STYLE,
      prioStyle: prioStyle(ticket.priority),
      rowStyle: `display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:10px 18px 10px ${18 + 28 * depth}px;border-bottom:1px solid #1E222B;${selected ? 'background:rgba(91,155,255,0.08);box-shadow:inset 3px 0 0 #5B9BFF' : depth > 0 ? 'background:#101217' : ''}`,
      mainStyle: /* giữ nguyên chuỗi mainStyle cũ (dòng 399-400) */,
    };
  };
  const ghostOf = (key: string, sample: BoardTicket) => ({
    ghost: true as const,
    isChild: false,
    ...foldOf(key, true),
    key,
    title: parentTitleOf(sample) ?? '',
    ghostNote: byKey.has(key) ? 'Ticket cha · không khớp bộ lọc' : 'Ticket cha · ngoài phạm vi đang xem',
    url: sample.url.replace(/[^/]+$/, key),
    linkLabel: `Mở ${key} trong Jira`,
    rowStyle:
      'display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:8px 18px;border-bottom:1px solid #1E222B;background:#0D0F13',
  });
  const tree = walk(true).map((entry) =>
    'ghostKey' in entry ? ghostOf(entry.ghostKey, entry.sample) : rowOf(entry.ticket, entry.depth, entry.foldable),
  );
  const foldKeys = [...new Set(visible.flatMap((ticket) => (ticket.parentKey ? [ticket.parentKey] : [])))];
  const allFolded = foldKeys.length > 0 && foldKeys.every((key) => ui.collapsed[key]);
```

   Chú ý: trong hàm đã có biến `open` (ticket chưa xong, dòng 183), nên hàm trong `walk` phải tên khác (`unfolded`). `rowStyle` với `depth` 0/1 cho ra đúng chuỗi cũ (`18px` / `46px`).

3. Thay phần "Board" (dòng 436-480) bằng:

```ts
  // ---- Board: every matching ticket in the column of its own status, in the order of the list ----
  const boardOrder = walk(false).flatMap((entry) => ('ticket' in entry ? [entry.ticket] : []));
  const cardOf = (ticket: BoardTicket) => {
    const state = ticket.work.status;
    const assign = assignLabelOf(state, ticket.title);
    const progress = progressOf(ticket.key);
    const parentTitle = parentTitleOf(ticket);
    return {
      key: ticket.key,
      title: ticket.title,
      prio: ticket.priority,
      type: ticket.type,
      agent: ticket.work.text,
      open: pick(ticket.key),
      icon: state === 'idle' ? I.dash : state === 'you' ? I.user : state === 'done' ? I.check : I.layers,
      assign,
      hasAssign: assign !== '',
      openAssign: () => actions.assign(ticket.key),
      isChild: ticket.parentKey !== null,
      parentLine: ticket.parentKey ? `Thuộc ${ticket.parentKey}${parentTitle ? ` · ${parentTitle}` : ''}` : '',
      hasKids: progress.hasKids,
      kidsInfo: `${progress.done}/${progress.n} xong`,
      kidSegs: progress.kidSegs,
      // typeStyle, prioStyle, avatarStyle, agentTextStyle, dotStyle, cardStyle: giữ nguyên dòng 467-472 cũ
    };
  };
  const cols = statuses.map(([status]) => {
    const cards = boardOrder.filter((ticket) => ticket.status === status).map(cardOf);
    const subs = cards.filter((card) => card.isChild).length;
    return {
      name: status.toUpperCase(),
      count: subs ? `${cards.length - subs} · ${subs} sub` : String(cards.length),
      cards,
    };
  });
```

   Bỏ các trường `hasSubs`, `subInfo`, `subs` của thẻ.

4. Panel: fact "Ticket cha" →
   `['Ticket cha', ticket.parentKey ? [ticket.parentKey, parentTitleOf(ticket)].filter(Boolean).join(' · ') : '—', '#E7E9EE']`.
   (`panelOf` khai báo bằng `function` nên gọi được `parentTitleOf` khai báo trước nó; đặt khối "Parent → sub-task" trước khối panel.)
5. `return { … }` thêm:

```ts
    isList: ui.view !== 'board',
    isBoard: ui.view === 'board',
    listOn: ui.view !== 'board',
    boardOn: ui.view === 'board',
    listStyle: segment(ui.view !== 'board'),
    boardStyle: segment(ui.view === 'board'),
    pickList: () => actions.setView('list'),
    pickBoard: () => actions.setView('board'),
    viewHint: ui.view === 'board' ? BOARD_HINT : LIST_HINT,
    canFoldAll: foldKeys.length > 0,
    foldAllLabel: allFolded ? 'Mở tất cả' : 'Gập tất cả',
    foldAll: () => actions.setFolded(allFolded ? [] : foldKeys),
    boardEmpty: boardOrder.length === 0,
```

   `tree`, `treeEmpty`, `emptyLine`, `cols` giữ tên. Mọi chuỗi style cũ giữ nguyên văn.

### 4.6 `apps/web/src/pages/jira/JiraContent.tsx`

1. `JUMP_TARGETS`:

```ts
const JUMP_TARGETS: JumpTarget[] = [
  { id: 'sec-filter', label: 'Bộ lọc', color: '#C9CED8' },
  { id: 'charts-title', label: 'Biểu đồ', color: '#5FD49C' },
  { id: 'tickets-title', label: 'Ticket', color: '#7FB2FF' },
  { id: 'due-title', label: 'Dòng thời gian theo hạn', color: '#F2B33D' },
];
```

2. Thêm hằng: `ELBOW` (style nét nối của prototype), `GHOST_LINK` (style link "Mở trong Jira" của prototype), `KID_BAR = 'display: flex; gap: 2px; width: 96px; height: 6px; flex-shrink: 0'`.
3. Thay hai `<section>` cũ (dòng 374-495 và 560-715) bằng **một** `<section aria-labelledby="tickets-title">` ở chỗ khung cây cũ, theo đúng markup 3.1:
   - Đầu khung: `<h2 id="tickets-title">Ticket</h2>`, `<div role="group" aria-label="Cách xem">` với hai nút `aria-pressed={v.listOn}` / `{v.boardOn}`, `onClick={v.pickList}` / `{v.pickBoard}`, style `css(v.listStyle)` / `css(v.boardStyle)`; `<span>{v.viewHint}</span>`.
   - `{v.isList && (<>…</>)}`: thanh chú thích (chép 5 chú thích dòng 388-407) + `{v.canFoldAll && <button type="button" onClick={v.foldAll}>{v.foldAllLabel}</button>}`; `<ul>` với `{v.treeEmpty && <li>{v.emptyLine}</li>}` và `v.tree.map((t) => <li key={t.key} style={css(t.rowStyle)}>…</li>)`:
     - ô 28px: nút gập như cũ khi `t.canToggle`; `{t.isChild && <span aria-hidden="true" style={css(ELBOW)}></span>}`;
     - `t.ghost ? (<>khối mã + tiêu đề + {t.ghostNote}; <a href={t.url} target="_blank" rel="noopener noreferrer" aria-label={t.linkLabel} style={css(GHOST_LINK)}>Mở trong Jira <Svg d={EXTERNAL_ICON} size={13} /></a></>) : (<>nút chính như cũ + đoạn tiến độ; khối pipeline như cũ dòng 459-491 (giữ Chibi)</>)`. TypeScript thu hẹp kiểu nhờ `ghost: true as const / false as const`.
     - Đoạn tiến độ trong dòng thứ hai của nút chính: `{t.hasKids && (<span style={css('display: inline-flex; align-items: center; gap: 6px')}><span aria-hidden="true" style={css(KID_BAR)}>{t.kidSegs.map((g) => <span key={g.key} title={g.tip} style={css(g.style)}></span>)}</span>{t.kidsInfo}</span>)}`.
   - `{v.isBoard && (<>…</>)}`: `{v.boardEmpty && <p style={css('margin: 0; padding: 16px 18px; font-size: 13px; color: #8A93A2; border-top: 1px solid #232731')}>{v.emptyLine}</p>}`; khung cuộn + lưới + cột như cũ (dòng 578-608); trong mỗi thẻ: `{c.isChild && <div style={css('font-size: 11px; color: #8A93A2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis')}>{c.parentLine}</div>}` đứng đầu; các phần cũ (dòng 611-657, giữ `aria-label` của nút giao việc); thay khối SUB-TASK lồng (dòng 658-708) bằng dòng tiến độ của 3.1 (`{c.hasKids && …}`).
4. Có thể chạy `node scripts/dc-to-jsx.mjs design/prototype/Jira.dc.html > <thư mục tạm>/jira-draft.tsx` để đối chiếu markup; không commit file nháp.

### 4.7 `apps/web/src/pages/jira/JiraPage.tsx` (URL)

1. `ui` thêm `view: params.get('view') === 'board' ? 'board' : 'list'`.
2. `actions` thêm:

```ts
      setView: (next) => update({ view: next === 'board' ? 'board' : null }),
      setFolded: (keys) => setCollapsed(Object.fromEntries(keys.map((key) => [key, true]))),
```

3. Trả focus khi đóng panel: phần tử mở panel có thể đã rời DOM (đổi Danh sách ↔ Bảng trong lúc panel mở):

```ts
    } else if (opener.current) {
      if (opener.current.isConnected) opener.current.focus();
      opener.current = null;
    }
```

4. Không đổi: `scope`, bộ lọc, `ticket` trên URL; `setScope` chỉ xóa `who`; `clearFilters` chỉ xóa `FILTER_NAMES` (không có `view`); Esc; mô tả; `AssignDialog`.

---

## 5. Regression analysis

| Nơi dùng | Ảnh hưởng | Vì sao vẫn đúng / cách kiểm |
|---|---|---|
| Tổng quan, khung "Task Jira của tôi" | Trên dữ liệu thật, sub-task có cha trên bảng bắt đầu được lồng vào thẻ cha (đúng design `Main.dc.html`); sub-task mồ côi vẫn là thẻ riêng nhờ 4.4 | Demo không có sub-task mồ côi → không đổi (test `overview.test.ts` "groups tickets into the columns of the design…" và `e2e/overview.spec.ts` giữ nguyên). Test mới cho sub-task mồ côi |
| Chỉ số Tổng quan (`jiraOpen`, `jiraSubtasks`) | Sub-task mồ côi tính là ticket (như hôm nay); sub-task lồng tính là sub-task | Khớp với cái đang hiện trên bảng |
| `JiraService.list()` | Khi Jira trả `resolutiondate`, `finishedBefore` bắt đầu có hiệu lực → Tổng quan chỉ còn ticket xong hôm nay (đúng `SPEC-jira.md`) | Logic không đổi; test "keeps tickets finished in the last 14 days for the Jira screen only" đã phủ |
| Thông báo (`notification-rules.ts:131`) | Không dùng `parentKey`/`resolvedAt` | Không đổi |
| MCP server `list_tasks` (`mcp-server.ts:42`) | `parent` có giá trị cho sub-task trên dữ liệu thật | Schema không đổi; chỉ thêm thông tin đúng |
| Trợ lý (snapshot `jira.list()` lọc `mine` + chưa xong) | Story của đồng đội dưới Epic của bạn không còn lọt vào (quyết định 3) | Đúng spec |
| Agent & phase (`run-builder.ts:162-176`, `agents.view.ts:663-712`) | Trên dữ liệu thật, lần chạy AIDD bắt đầu được gom theo ticket cha như `SPEC-agent-runs.md` dòng 17 mô tả | Đã có test trong `agent-runs.test.ts` với `parentKey`; Epic bị bỏ (quyết định 2) nên Story dưới Epic không bị dựng thành "sub-task" của Epic. Phối hợp với KAN-26/KAN-18 (cùng màn) nếu làm song song |
| "Giao cho agent" | Thẻ sub-task trên Bảng có nút theo cùng quy tắc với panel (`assignLabelOf`); dialog `AssignDialog` không đổi | Unit test thẻ PROJ-152; e2e "Giao lại cho agent" từ panel giữ nguyên; `e2e/assign.spec.ts` (Tổng quan) không đổi |
| Panel chi tiết | Mở từ dòng Danh sách, mã trên thẻ Bảng, chip dòng thời gian, sub-task trong panel; dòng ngữ cảnh không mở panel | `panelOf` vẫn tìm trong `data.tickets`; e2e panel giữ |
| Esc / focus | Esc không đổi; focus chỉ trả về phần tử còn trong DOM | 4.7 mục 3; e2e "Esc closes" giữ `toBeFocused()` |
| URL | Thêm `view`; bộ lọc, `scope`, `ticket` giữ; "Xóa lọc" không đổi cách xem | Unit test `pickBoard` + e2e reload giữ `view=board` |
| Theme Chibi | Pipeline ở Danh sách vẫn là nhân vật (`look`); dòng ngữ cảnh và Bảng không có nhân vật; mọi màu mới đã có trong bảng màu, theme đổi theo quy tắc | `e2e/chibi-theme.spec.ts` mở `/jira` (mặc định Danh sách) và tìm `button svg[viewBox="0 0 120 140"]` → vẫn qua; xem `test-results/chibi-jira.png` |
| Module Jira tắt (`e2e/modules.spec.ts`) | Không đổi | — |
| Danh sách đã lưu trước khi đổi | Thiếu `parentTitle` (trường tùy chọn); lần đồng bộ kế tiếp (2 phút) đọc lại | View dùng `?? null` |
| Atlassian MCP không có `view` hoặc không có `full` | Không gửi `view` → như hôm nay | Unit test "sends only the arguments the server advertises" + test enum |

---

## 6. Vấn đề tương tự (cùng loại: dữ liệu cha → con bị vẽ phẳng, hoặc hai dạng xem trùng nhau)

| # | Chỗ | Vấn đề | Mức | Đợt này |
|---|---|---|---|---|
| 1 | `apps/server/src/modules/jira/mcp-jira-source.ts:146-159` | Không gửi `view` → `parent` (và theo mô tả công cụ, `resolutiondate`) bị cắt → mọi màn phẳng trên dữ liệu thật | High | Sửa (4.3) |
| 2 | `apps/server/src/modules/overview/overview.service.ts:142-143, 234-236` | Sub-task mồ côi bị bỏ khỏi bảng Tổng quan nhưng vẫn được đếm "+ N sub-task". Sẽ lộ ngay khi sửa #1 | High | Sửa (4.4) |
| 3 | `apps/web/src/pages/jira/jira.view.ts:404-408, 437-442` | Cây chỉ 2 tầng, sub-task mồ côi mất ngữ cảnh; bảng bỏ sub-task mồ côi và để sub-task sai cột | High | Sửa (chính ticket này) |
| 4 | `apps/server/src/modules/jira/mcp-jira-source.ts:83-87` | Câu đọc "con" lấy cả Story của Epic → ticket của đồng đội vào "Của tôi" và chỉ số Tổng quan | Medium | Sửa (4.3) |
| 5 | `apps/server/src/modules/agent-runs/run-builder.ts:162-176`, `apps/web/src/pages/agents/agents.view.ts:663-712` | "Ticket cha gom các sub-task" của Agent & phase không bao giờ xảy ra trên dữ liệu thật (cùng nguyên nhân #1) | Medium | Tự khỏi nhờ #1, không sửa code; kiểm bằng test có sẵn |
| 6 | `apps/server/src/modules/jira/jira.service.ts:36-51` | `resolvedAt` luôn null trên dữ liệu thật → Tổng quan giữ ticket xong 14 ngày ở cột DONE; biểu đồ "Ticket xong · 14 ngày" luôn trống | Medium | Tự khỏi nhờ #1 (chưa kiểm được: site chưa có ticket nào có resolution) |
| 7 | `apps/server/src/modules/mcp-server/mcp-server.ts:42` | `list_tasks` trả `parent: null` cho mọi ticket | Low | Tự khỏi nhờ #1 |
| 8 | `apps/server/src/modules/jira/jira-source.ts:140` | `parent.key` từ Jira không được kiểm dạng | Low | Sửa (4.2) |
| 9 | `overview.service.ts:226` so với `jira-board.service.ts:33-38` | Sub-task mồ côi của bạn: Tổng quan ghi "Chưa chạy agent" + "Giao cho agent", màn Jira ghi "Bạn làm" | Low | Không sửa (đổi sẽ bỏ nút "Giao cho agent" ở Tổng quan; nên tách ticket) |
| 10 | `Main.dc.html:168-200` + `Jira.dc.html:239-284` | Hai bảng giống hệt nhau trên hai màn | Medium | Hết sau đợt này: Bảng ở màn Jira khác (thẻ sub-task theo trạng thái riêng), Tổng quan giữ dạng tóm tắt theo design |
| 11 | `mcp-jira-source.ts:32, 96-103` | `MAX_PROJECT_RESULTS = 200` trong khi công cụ ghi tối đa 100, không phân trang; server nhận 200 không lỗi (đã thử với 26 ticket), chưa biết có trả quá 100 không | Low | Không sửa; ticket cha bị cắt sẽ hiện thành dòng ngữ cảnh |

Đã xem và không có vấn đề cùng loại: Việc cá nhân (group → task đã phân cấp, `tasks.view.ts:288`), Lịch họp, Grade roles (không có dữ liệu cha con vẽ phẳng; không có hai dạng xem trùng nhau).

---

## 7. Tests

### 7.1 Server — `apps/server/src/modules/jira/jira.test.ts`

- Sửa "reads the fields the dashboard shows": object mong đợi thêm `parentTitle: null`.
- Mới `parseIssues` › **"keeps the parent of a sub-task with its title, and no other parent"** — đầu vào dạng `view: 'full'` (ghi chú "observed from mcp.atlassian.com/v2/mcp on 01/12/2026"):
  - `KAN-30` `issuetype: { name: 'Subtask', hierarchyLevel: -1 }`, `parent: { id: '1', key: 'KAN-24', fields: { summary: 'Màn Jira theo cha con', status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } }, issuetype: { name: 'Task' } } }`
  - `KAN-31` `issuetype: { name: 'Technical task', hierarchyLevel: -1 }`, `parent: { key: 'KAN-24' }`
  - `SAM1-6` `issuetype: { name: 'Task', hierarchyLevel: 0 }`, `parent: { key: 'SAM1-1', fields: { summary: 'Epic', issuetype: { name: 'Epic' } } }`
  - `KAN-32` `issuetype: { name: 'Subtask' }`, `parent: { key: 'KAN-1) OR project = SECRET' }`
  - Kỳ vọng `[key, type, parentKey, parentTitle]`: `['KAN-30','Sub-task','KAN-24','Màn Jira theo cha con']`, `['KAN-31','Sub-task','KAN-24',null]`, `['SAM1-6','Task',null,null]`, `['KAN-32','Sub-task',null,null]`.
- Sửa "lists my tickets plus the sub-tasks of my tickets…": `searches[1]?.jql` = `'parent in (PROJ-140) AND issuetype in subTaskIssueTypes() ORDER BY key ASC'`.
- Mới `AtlassianMcpJiraSource` › **"asks for the full view, so Jira does not trim the parent of a sub-task"**: `fakeSession({ cloudId: {}, jql: {}, fields: {}, maxResults: {}, view: { enum: ['compact', 'evidence', 'full'] } }, calls)` → mọi lần gọi `searchJiraIssuesUsingJql` có `view: 'full'`; lần hai với `view: { enum: ['compact'] }` → không có khóa `view`.
- Giữ "sends only the arguments the server advertises" (`['jql', 'limit']`).

### 7.2 Server — `apps/server/src/modules/overview/overview.test.ts`

- Mới `real data` › **"keeps a sub-task whose parent is not on the board as a card of its own"**: `app.jira.replace([issue('PROJ-3', { type: 'Story', status: 'In Progress', statusCategory: 'doing' }), issue('PROJ-5', { type: 'Sub-task', parentKey: 'PROJ-3' }), issue('PROJ-8', { type: 'Sub-task', parentKey: 'PROJ-99', status: 'In Progress', statusCategory: 'doing' })], new Date())` →
  - `overview.jira.columns.flatMap((c) => c.tickets.map((t) => t.key))` = `['PROJ-3', 'PROJ-8']`
  - thẻ PROJ-3 có `subtasks` = `['PROJ-5']`
  - `overview.kpis` khớp `{ jiraOpen: 2, jiraSubtasks: 1 }`.

### 7.3 Web — `apps/web/src/pages/jira/jira.view.test.ts`

Chuẩn bị: `UI` thêm `view: 'list'`; `actions()` thêm `setView: vi.fn()`, `setFolded: vi.fn()`.

`tree` giờ là mảng hợp của hai kiểu (dòng ticket / dòng ngữ cảnh), nên các test đọc `phases`, `dueText`, `kidSegs`… phải thu hẹp kiểu, nếu không `npm run typecheck` báo lỗi. Thêm helper và dùng nó ở "draws each phase as its character…", "shows the phases of the latest run…", "writes the due date…" và các test mới:

```ts
/** The ticket row of a key (not a context row), for fields only ticket rows have. */
const rowIn = (v: JiraView, key: string) => {
  const row = v.tree.find((entry) => entry.key === key);
  return row && !row.ghost ? row : undefined;
};
```

(`JiraView` import từ `./jira.view`.)

Sửa:
- "filters by type, priority, agent state, due date and text…":
  - `{ agent: 'failed' }` → `tree` keys `['PROJ-153', 'PROJ-140', 'PROJ-149']`, và dòng PROJ-140 có `ghost: true`.
  - `{ q: 'proj-15' }` → `['PROJ-150', 'PROJ-153', 'PROJ-140', 'PROJ-152']` (PROJ-140 là dòng ngữ cảnh).
  - Các kỳ vọng khác giữ (`type: 'Sub-task'` → `shown` `'2'`; `prio: 'Cao'` → `['PROJ-150','PROJ-140','PROJ-149']`; …; `['3','6',true]`).
- "has a column per Jira status…" → `cols.map([name, count])` = `[['TO DO', '2 · 1 sub'], ['IN PROGRESS', '1 · 1 sub'], ['DONE', '1']]`; phần "Giao lại cho agent" PROJ-153 giữ.
- "shows the facts…" → fact `['Ticket cha', 'PROJ-140 · Việc PROJ-140']`.

Mới, `describe('list and board')`:
- **"shows the list by default and says what each view is for"**: `[isList, isBoard, listOn, boardOn]` = `[true, false, true, false]`; `viewHint` = LIST_HINT nguyên văn; `pickBoard()` → `setView('board')`; với `{ view: 'board' }`: `[isList, isBoard]` = `[false, true]`, `viewHint` = BOARD_HINT nguyên văn, `boardStyle` chứa `background:#2A3142`.
- **"shows every matching ticket exactly once, in the list and on the board"**: với mỗi `ui` trong `[{}, { agent: 'failed' }, { q: 'proj-15' }, { type: 'Sub-task' }, { prio: 'Cao' }]`: key các dòng không phải ngữ cảnh có độ dài `Number(v.shown)`, không trùng, và (đã sort) bằng key mọi thẻ của `cols` (đã sort).

Mới, `describe('list: parent → sub-task')`:
- **"sums up the sub-tasks on their parent, one segment each, whatever the filters"**: dòng PROJ-140 `hasKids: true`, `kidsInfo: '0/2 sub-task xong'`, `kidSegs.map(tip)` = `['PROJ-149 · QA · lỗi 3/24 test', 'PROJ-152 · Chưa chạy agent']`, `kidSegs[0].style` chứa `background:#FF7F7F`, `kidSegs[1].style` chứa `background:#6B7280`; với `{ prio: 'Cao' }` (PROJ-152 bị lọc) `kidsInfo` vẫn là `'0/2 sub-task xong'`.
- **"indents sub-tasks and marks them as children"**: PROJ-149 `isChild: true`, `rowStyle` chứa `padding:10px 18px 10px 46px` và `background:#101217`; PROJ-140 `isChild: false`, chứa `10px 18px 10px 18px`.
- **"keeps the parent of a matching sub-task as a context row"**: `{ agent: 'failed' }` → dòng PROJ-140 khớp `{ ghost: true, title: 'Việc PROJ-140', ghostNote: 'Ticket cha · không khớp bộ lọc', url: 'https://acme.atlassian.net/browse/PROJ-140', linkLabel: 'Mở PROJ-140 trong Jira', canToggle: true }`; `shown` = `'2'`.
- **"names a parent outside the scope from its sub-tasks, once"**: `board({ tickets: [ticket('PROJ-160', { type: 'Sub-task', parentKey: 'PROJ-99', parentTitle: 'Story của Minh Anh' }), ticket('PROJ-161', { type: 'Sub-task', parentKey: 'PROJ-99', parentTitle: 'Story của Minh Anh' })] })` → `tree` keys `['PROJ-99', 'PROJ-160', 'PROJ-161']`; dòng đầu `{ ghost: true, title: 'Story của Minh Anh', ghostNote: 'Ticket cha · ngoài phạm vi đang xem', url: 'https://acme.atlassian.net/browse/PROJ-99' }`; thẻ PROJ-160 trên Bảng `parentLine: 'Thuộc PROJ-99 · Story của Minh Anh'`.
- **"folds a context row like a parent, and folds or unfolds every parent at once"**: `{ agent: 'failed' }` → `foldAllLabel: 'Gập tất cả'`, `foldAll()` → `setFolded(['PROJ-140'])`; với thêm `collapsed: { 'PROJ-140': true }` → keys `['PROJ-153', 'PROJ-140']`, `foldAllLabel: 'Mở tất cả'`, `foldAll()` → `setFolded([])`; `{ q: 'PROJ-153' }` → `canFoldAll: false`.
- Giữ "nests sub-tasks under their ticket, and folds them away on request", "draws each phase as its character in the Chibi theme only", "shows the phases of the latest run…", "writes the due date relative to today".

Mới, `describe('board')`:
- **"puts every sub-task in the column of its own status, with its parent named"**: thẻ cột TO DO = `['PROJ-150', 'PROJ-153', 'PROJ-152']`; PROJ-152 `{ isChild: true, parentLine: 'Thuộc PROJ-140 · Việc PROJ-140', assign: 'Giao cho agent' }`; cột IN PROGRESS = `['PROJ-140', 'PROJ-149']`; PROJ-140 `{ hasKids: true, kidsInfo: '0/2 xong' }` và `kidSegs` có 2 đoạn.
- **"says when nothing matches"**: `board({ tickets: [] })` → `boardEmpty: true`; `view()` → `boardEmpty: false`.

### 7.4 E2E — `e2e/jira.spec.ts`

Dùng `page.getByRole('region', { name: 'Ticket', exact: true })` thay cho `'Ticket & pipeline agent'` ở mọi chỗ.

- Sửa **'"Jira" in the menu opens the Jira screen of the design'**:
  - tiêu đề h2 `['Biểu đồ', 'Ticket', 'Dòng thời gian theo hạn']` với `exact: true`; `getByRole('heading', { level: 2, name: 'Bảng', exact: true })` có `toHaveCount(0)`;
  - `page.getByRole('group', { name: 'Cách xem' }).getByRole('button', { name: 'Danh sách' })` có `aria-pressed="true"`;
  - dòng có chữ "Lobby realtime v2" chứa `'0/4 sub-task xong'`;
  - giữ kiểm nút `QA` của dòng "E2E test lobby" và ảnh `test-results/jira-demo.png`.
- Sửa **'filters change every part of the screen and stay in the URL'**: sau `agent=failed`, `listitem` = **3**; dòng có chữ "Ticket cha · không khớp bộ lọc" chứa "Lobby realtime v2" và link `Mở PROJ-140 trong Jira` có `href` khớp `/\/browse\/PROJ-140$/`; sau reload vẫn 3; `Hiện 2/` giữ; phần "Cả project" giữ.
- Mới **'"Bảng" puts every ticket and sub-task in the column of its own status'**: vào `/jira`, bấm "Bảng" trong nhóm "Cách xem" → URL có `view=board`; vùng "Ticket" có `listitem` = 0; thấy `3 · 1 sub` (TO DO, có PROJ-152) và `2 · 6 sub` (IN PROGRESS); thấy `Thuộc PROJ-140 · Lobby realtime v2` (`.first()`); chụp `test-results/jira-demo-board.png` (fullPage); reload → vẫn `view=board`; bấm "Danh sách" → URL không còn `view=`.
- Mới **'parents fold one by one or all at once'**: bấm "Gập sub-task của PROJ-140" → không còn chữ "E2E test lobby" trong vùng; bấm "Gập tất cả" → không còn "UI bảng kết quả cuối ván"; bấm "Mở tất cả" → "E2E test lobby" hiện lại.
- Sửa nhẹ **'a ticket opens the detail panel…'**: chỉ đổi tên vùng; thêm `panel.getByText('PROJ-140 · Lobby realtime v2')` hiện.
- Giữ **'a ticket whose agent failed is handed over again from the panel'**.
- Sửa **real data › 'starts empty…'**: thêm `page.goto(\`${real.url}/jira?view=board\`)` → thấy "Không có ticket nào khớp bộ lọc.".
- `e2e/chibi-theme.spec.ts`: không sửa; xem lại ảnh `test-results/chibi-jira.png`.

---

## 8. Các bước implement

Mỗi bước nhỏ, kiểm được ngay. Chạy `npm test` từ PowerShell (CLAUDE.md, mục Pitfalls). Sau `npx prettier --write`, đọc lại file trước khi sửa tiếp.

1. **Design.** Sửa `design/prototype/Jira.dc.html` theo 3.1-3.2 (và canvas theo 3.3). Kiểm: `node scripts/dc-to-jsx.mjs design/prototype/Jira.dc.html` chạy không lỗi; đọc lại `renderVals()`: `walk`, `progressOf`, `ghostOf`, `cols`, các trường `return` mới.
2. **Shared.** `packages/shared/src/jira.ts`: `parentKey` (chú thích mới), `parentTitle?`. Kiểm: `npm run typecheck`.
3. **Server — đọc Jira (test trước).** Viết/sửa test 7.1 (đỏ), rồi sửa `jira-source.ts` (4.2) và `mcp-jira-source.ts` (4.3). Kiểm: `npm test -- apps/server/src/modules/jira` xanh.
4. **Server — Tổng quan (test trước).** Test 7.2 (đỏ), sửa `overview.service.ts` (4.4). Kiểm: `npm test -- apps/server/src/modules/overview` và `npm test -- apps/server/src/modules/agent-runs` xanh.
5. **Web — view model (test trước).** Sửa/viết test 7.3 (đỏ), rồi sửa `jira.view.ts` (4.5). Kiểm: `npm test -- apps/web/src/pages/jira` xanh; `npm run typecheck`.
6. **Web — markup và URL.** `JiraContent.tsx` (4.6), `JiraPage.tsx` (4.7). Kiểm: `npm run typecheck`, `npm run lint`; `npm run dev` với `DEMO=1` rồi xem `/jira`, `/jira?view=board`, `/jira?agent=running` ở cả theme Mặc định và Chibi.
7. **E2E.** Sửa `e2e/jira.spec.ts` theo 7.4. Kiểm: `npm run build` rồi `npm run test:e2e`; xem `test-results/jira-demo.png`, `jira-demo-board.png`, `jira-demo-panel.png`, `chibi-jira.png`.
8. **Spec.**
   - `spec/SPEC-jira-board.md`: gộp "### 2. Bảng" và "### 3. Cây ticket + pipeline agent" thành "### 2. Ticket: Danh sách và Bảng" (mục đích của từng dạng, nút "Cách xem", `?view=board`, tiến độ ticket cha, dòng ngữ cảnh và bộ lọc, gập tất cả, thẻ sub-task theo trạng thái riêng, "Thuộc …"); đánh lại số các mục sau; "Panel chi tiết" ghi "Ticket cha" kèm tiêu đề; Testing thêm danh sách cha → con, dòng ngữ cảnh, bảng theo trạng thái, ảnh `jira-demo-board.png`; Success Criteria 2 đổi "bảng, cây" thành "danh sách, bảng" và thêm "cách xem" vào những gì URL giữ; thêm "## Quyết định (01/12/2026, KAN-24)" chép các quyết định 2, 5-11 ở mục 2; Out of Scope thêm "Nhóm theo Epic".
   - `spec/SPEC-jira.md`: "Ticket được lấy" ghi câu đọc sub-task chỉ lấy loại sub-task; "Mỗi ticket" thêm "ticket cha và tiêu đề của nó (chỉ với sub-task; Epic không được giữ)"; thêm "**Đã chạy thật (01/12/2026):**" (dạng `compact` mặc định bỏ `parent` dù đã xin trong `fields`; dashboard gửi `view: 'full'` khi công cụ có; dạng `parent` và `hierarchyLevel` quan sát được; `subTaskIssueTypes()` chạy được); "Chưa chạy thật" giữ "sub-task thật" và thêm "ticket có `resolutiondate`".
   - `spec/SPEC-overview.md` dòng 12: thêm "; sub-task có ticket cha không nằm trên bảng là một thẻ riêng".
   - `spec/capability-map.md` dòng 58 (`jira-board`): "cây ticket với pipeline phase agent, dòng thời gian theo hạn, bảng" → "danh sách ticket cha → sub-task kèm pipeline phase agent và bảng theo trạng thái (một khung, nút Danh sách / Bảng), dòng thời gian theo hạn". Không cần thêm điểm lệch vì prototype đã đổi theo.
9. **Định nghĩa xong.** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` đều sạch.

---

## Rủi ro và điều chưa giải quyết

- **Canvas:** nếu không có công cụ canvas, canvas sẽ lệch `design/prototype/Jira.dc.html` cho tới khi người dùng chép tay.
- **`view: 'full'`** đã kiểm trên site thật bằng connector Atlassian của claude.ai (cùng server MCP v2). Nếu bản server mà dashboard kết nối không công bố `view`, code không gửi tham số này và hành vi như hôm nay (vẫn phẳng); khi đó cần đọc ticket cha bằng câu `key in (…)` (để sau).
- **Chưa có dữ liệu thật có sub-task hoặc `resolutiondate`** trên site (KAN chỉ có Task); phần "ticket cha → sub-task" thật chỉ kiểm được qua Epic → Task của SAM1 và qua test.
- **Agent & phase trên dữ liệu thật đổi cách gom lần chạy** khi `parentKey` có giá trị (đúng spec, nhưng là thay đổi nhìn thấy được). Nếu KAN-26 hoặc KAN-18 sửa cùng màn trong đợt này, cần đọc lại bản mới nhất trước khi gộp.

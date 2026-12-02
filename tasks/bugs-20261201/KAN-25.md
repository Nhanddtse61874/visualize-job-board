# KAN-25 — Danh sách phân trang: thêm sắp xếp, thứ tự và trang mặc định theo hướng người dùng

Ticket (lời bạn): "Danh sách phân trang đang không có sắp xếp (đặc biệt giá trị default lại rất ngáo - ví dụ meeting lại sắp xếp từ cuối tháng đến mốc hiện tại - trang cuối ms show ngày hôm nay ???) -> thêm sort, cài đặt giá trị mặc định theo góc độ user tiện dụng".

Nhánh: `bugs_20261201`. Tài liệu này là kế hoạch để implement đúng như viết; chưa sửa code.

Quy ước đọc: đường dẫn tính từ gốc repo; số dòng là số dòng ở commit `260978d` (trước khi sửa).

---

## 1. Hiện trạng và nguyên nhân gốc

### 1.1. Các danh sách phân trang trong app (6 danh sách)

Tìm theo `paginate`, `PagerButtons`, hàm `pager()` riêng của từng view và `aria-label="Trang trước"` trong 6 prototype.

| # | Màn hình · danh sách | Web (file:dòng) | Server (file:dòng) | Thứ tự hiện tại | Trang mở mặc định | Có ô sắp xếp? |
|---|---|---|---|---|---|---|
| 1 | Lịch họp · "Tất cả cuộc họp trong kỳ" (8 dòng/trang, phân trang ở server) | `apps/web/src/pages/meetings/meetings.view.ts:515` (`paginate`), `MeetingsPage.tsx:96,117-123` (luôn gửi `page`), `MeetingsContent.tsx:466-472` (pager) | `apps/server/src/modules/meetings/meetings.service.ts:181-204` (`list`, `.reverse()` ở dòng 199), `:718-730` (`between` / `periodMeetings`, `ORDER BY start_at, id`), `meetings.routes.ts:9-16` (`page` mặc định 0, không có `sort`) | Giờ bắt đầu **muộn → sớm** trên toàn kỳ (01/10 → 31/03), gồm mọi buổi tương lai của họp lặp lại | Trang 1 (= các buổi xa nhất ở cuối kỳ) | Không |
| 2 | Agent & phase · "Lần chạy" (5 nhóm/trang, ở trình duyệt) | `apps/web/src/pages/agents/agents.view.ts:589-608` (gom nhóm, `paginate`), `:656` (cắt trang), `AgentsContent.tsx:119-137, 255-263` | `apps/server/src/modules/agent-runs/run-builder.ts:408-447` (`orderRuns`) | Ngày mới nhất trước; trong một ngày: ticket AIDD theo giờ bắt đầu, rồi lần chạy của dashboard mới nhất trước (đúng design) | Trang 1 | Không |
| 3 | Grade · 1on1 của member gọn (2 buổi/trang) | `apps/web/src/pages/grade/grade.view.ts:757-806` (lọc, `pager`, chấm sáng `i === 0` ở 797-798), `GradeDetailSection.tsx:333-347` | `apps/server/src/modules/grade/grade.repo.ts:469` (`ORDER BY date DESC, created_at DESC, rowid DESC`) | Mới nhất trước | Trang 1 | Không |
| 4 | Việc cá nhân · task trong từng group (4 task/trang/group) | `apps/web/src/pages/tasks/tasks.view.ts:288-292` (trang = `ui.taskPages[g.id] ?? 0`), `:314` (cắt trang) | `apps/server/src/modules/tasks-plan/tasks-plan.store.ts:301` (`ORDER BY group_id, position`) | Thứ tự thêm vào (task mới ở cuối) | Trang 1 của mọi group | Không |
| 5 | Việc cá nhân · "Nhật ký hằng ngày" (3 mục/trang) | `tasks.view.ts:600-609, 630` | `tasks-plan.store.ts:435-436` (`ORDER BY seq DESC`) | Mới nhất trước | Trang 1 | Không |
| 6 | Việc cá nhân · "Lịch sử phiên bản" (4 mục/trang) | `tasks.view.ts:592-629` (chấm sáng `i === 0` ở 626-627) | `tasks-plan.store.ts:394-396` (`ORDER BY seq DESC`) | Mới nhất trước | Trang 1 | Không |

Đã xem và **không** phân trang (ngoài phạm vi ticket): cây / bảng / dòng thời gian của Jira (`jira.view.ts`), các khối Tổng quan (dòng thời gian tăng dần theo giờ là đúng design, `overview.view.ts:156`; Jira, PR, "Cần bạn xử lý", việc cá nhân), các danh sách ở Module & cài đặt, thông báo (`notifications.service.ts:69`, mới nhất trước), lịch tuần ở Lịch họp.

### 1.2. Nguyên nhân gốc ở Lịch họp

1. **Server xếp muộn → sớm trên cả kỳ.** `MeetingsService.list()` (`meetings.service.ts:181` "One page of the period's meetings, newest first") lấy `periodMeetings()` (sớm → muộn, `:727-730`) rồi `.reverse()` (`:199`).
2. **"Kỳ" là nửa năm tài chính và có cả tương lai.** `periodMeetings()` = `between(period.from, period.to)` với `periodOf(clock.now())` (`packages/shared/src/period.ts:36-41`) = 01/10/2026 – 31/03/2027. `CalendarSync.poll()` (`calendar-sync.ts:38-43`) đồng bộ cả khoảng đó, nên mọi buổi tương lai của họp lặp lại (daily, weekly…) nằm trong bảng `meetings`. Xếp muộn → sớm thì trang 1 là các buổi ở cuối khoảng đã đồng bộ; hôm nay nằm sau toàn bộ tương lai, tức gần trang cuối — đúng như bạn thấy.
3. **Web luôn mở trang 1.** `MeetingsPage.tsx:96` khởi tạo `page: 0`, `:118` luôn gửi `page`; mọi thay đổi lọc đều về `page: 0` (`meetings.view.ts:546, 717, 751-753, 765`). Không có tham số sắp xếp ở route (`meetings.routes.ts:9-16`) hay kiểu `MeetingsQuery` (`packages/shared/src/meetings.ts:119-129`).
4. **Gốc ở design.** Prototype cũng xếp muộn → sớm (`design/prototype/Meetings.dc.html:553`, `return vb - va`), nhưng dữ liệu mẫu dừng ở 27/11 nên không lộ ra. Bộ so sánh đó còn tính `tháng*100 + ngày`, sai khi kỳ qua năm mới (01–03/2027 xếp trước 10–12/2026).
5. **Không phải do múi giờ hay `Clock`:** `Meeting.date` là ngày local của giờ bắt đầu (`toIsoDate(start)`, `meetings.service.ts:377, 407`), `today()` dùng `clock.now()` (`:215-220`); demo dùng `DEMO_NOW` 20/11/2026 10:15 (`apps/server/src/clock.ts:9`).

---

## 2. Quyết định

Chung cho cả 6 danh sách:

- **Một ô "Sắp xếp" dùng chung** (`<select>` có nhãn "Sắp xếp"), đặt trong hàng bộ lọc sẵn có, ngay **trước "Từ ngày"**. Một component web `SortSelect` và một file helper `apps/web/src/lib/sort.ts`; mỗi màn hình chỉ nối dây. Lý do: cùng một chỗ, cùng một kiểu ở mọi danh sách.
- **Không lưu lựa chọn** (không URL, không settings, không localStorage): nằm trong state của màn hình như bộ lọc ngày và số trang hiện có; tải lại trang thì về mặc định. Lý do: đơn giản, nhất quán với bộ lọc hiện có; mặc định đã là lựa chọn tiện nhất.
- **Đổi cách sắp xếp hoặc bộ lọc thì về trang mặc định** của danh sách đó (như bộ lọc hiện nay về trang 1).
- **Sau khi tạo một mục mới** (phiên bản plan, nhật ký được áp dụng, 1on1 vừa lưu) danh sách mở trang chứa mục mới nhất: trang 1 khi "Mới nhất trước", trang cuối khi "Cũ nhất trước". Lý do: vừa làm gì thì thấy ngay cái đó.
- **Chấm sáng "mới nhất"** ở Lịch sử phiên bản và 1on1 luôn ở mục mới nhất (theo mục, không theo vị trí), dù xếp chiều nào.

| Danh sách | Lựa chọn (giá trị · nhãn) | Mặc định | Trang mở mặc định | Lý do |
|---|---|---|---|---|
| Lịch họp | `asc` · "Sớm → muộn", `desc` · "Muộn → sớm" | `asc` | **Trang bắt đầu từ hôm nay** (xem 2.1) | Danh sách có cả quá khứ lẫn tương lai; người dùng cần hôm nay và các buổi sắp tới trước, trang trước là các buổi đã qua — như agenda của Outlook. "Mới/cũ" mơ hồ với buổi tương lai nên dùng "Sớm/muộn". |
| Agent & phase · Lần chạy | `desc` · "Mới nhất trước", `asc` · "Cũ nhất trước" | `desc` | Trang 1 | Lần chạy là lịch sử; thứ tự hiện có đã đúng design. "Cũ nhất trước" đảo ngược toàn bộ thứ tự nhóm. |
| Grade · 1on1 | như trên | `desc` | Trang 1 | Buổi gần nhất là buổi cần xem lại action. |
| Việc cá nhân · task trong group | `todo` · "Cần làm trước", `added` · "Thứ tự thêm" | `todo` | Trang chứa task đang chọn (nếu task đó thuộc group), còn lại trang 1 | "Cần làm trước": task chưa xong trước, theo hạn gần nhất (không hạn xếp sau), task đã xong xuống cuối; hòa thì giữ thứ tự thêm. "Thứ tự thêm" = thứ tự cũ của design. Một ô cho mọi group, đặt ở đầu mục "Group & task". |
| Việc cá nhân · Nhật ký hằng ngày | `desc` · "Mới nhất trước", `asc` · "Cũ nhất trước" | `desc` | Trang 1 | Nhật ký mới nhất là thứ Planner vừa đọc. |
| Việc cá nhân · Lịch sử phiên bản | như trên | `desc` | Trang 1 | "Hoàn tác" chỉ có ở phiên bản mới nhất. |

### 2.1. Lịch họp: trang mở "bắt đầu từ hôm nay"

Danh sách vẫn chia trang 8 dòng, nhưng **ranh giới trang được đặt sao cho có một trang bắt đầu đúng ở cuộc họp đầu tiên của hôm nay** (điểm neo); các mục trước điểm neo dồn thành trang đầu (có thể ít hơn 8 dòng). Không truyền `page` thì server trả trang bắt đầu ở điểm neo.

- Điểm neo, với `today = toIsoDate(clock.now())`:
  - `asc`: chỉ số của cuộc họp đầu tiên có `date >= today`; không có thì `total` (tất cả đã qua).
  - `desc`: chỉ số của cuộc họp đầu tiên có `date <= today`; không có thì `total` (tất cả ở tương lai).
- Nếu sau điểm neo còn ít hơn 8 cuộc họp, trang mở lùi lại để vẫn đủ 8 dòng (là 8 dòng cuối danh sách). `total <= 8` thì chỉ một trang.
- Kết quả theo chiều nào cũng là "mở ở những cuộc họp gần hôm nay nhất": tab "Sắp họp" + `asc` mở trang 1; tab "Đã có log" + `asc` mở trang cuối (các buổi gần nhất); `desc` thì ngược lại.
- Người dùng bấm số trang thì giữ trang đó (cả khi có sự kiện realtime). Đổi lọc, tìm, khoảng ngày, sắp xếp, hoặc bấm banner "Xem cuộc họp cần tải tay" thì quay về trang mở mặc định.

Demo (29 cuộc họp, hôm nay 20/11):
- `asc`: 4 trang `[0–4] [5–12] [13–20] [21–28]`, mở **trang 4** "Hiển thị 22–29 / 29": Daily standup 20/11 09:00, Sprint Review 23, 1on1 với Team Lead, Tech sync · kiến trúc thông báo, Sprint planning 24, Sharing: testing (Minh Anh), 1on1 Quang Huy, Demo khách hàng v2 — một nhóm "Tháng 11/2026 · 8 cuộc họp".
- `desc`: 5 trang `[0–3] [4–11] [12–19] [20–27] [28]`, mở **trang 2** "Hiển thị 5–12 / 29": Tech sync · kiến trúc thông báo (20/11 16:00), 1on1 với Team Lead, Sprint Review 23, Daily standup (20/11), Lookback sprint 23, 1on1 Minh Anh (19/11), Họp team mobile & backend, Security review: API đăng nhập.

Lý do chọn neo thay cho "trang chứa hôm nay" với ranh giới cố định: với ranh giới cố định, các cuộc họp hôm nay bị cắt đôi giữa hai trang (demo: 3 buổi ở cuối trang 3, 1 buổi ở trang 4).

---

## 3. Thay đổi design (làm trước, trong `design/prototype/*.dc.html`)

Prototype không mở được trên trình duyệt (thiếu `support.js`): kiểm tra bằng cách đọc nguồn. Sau khi sửa, bạn đồng bộ lại lên canvas nếu canvas là bản gốc (repo chỉ giữ bản sao).

Hai kiểu ô "Sắp xếp", dùng lại đúng kiểu của ô ngày cùng hàng (bỏ `color-scheme: dark` như các `<select>` khác của design, ví dụ `#new-group-kind` ở `Tasks.dc.html` và bộ lọc ở `Jira.dc.html`); option sinh bằng `<sc-for>` như `Jira.dc.html:82-84`.

**Kiểu gọn** (hàng 32px cạnh "Từ ngày"/"Đến ngày" ở Agents, Grade, Tasks):

```html
<label style="display: flex; flex-direction: column; gap: 4px; font-size: 10px; color: #8A93A2">Sắp xếp<select value="{{X.value}}" onChange="{{X.onChange}}" style="height: 32px; padding: 0 6px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 12px; box-sizing: border-box"><sc-for list="{{X.options}}" as="so" hint-placeholder-count="2"><option value="{{so.value}}">{{so.label}}</option></sc-for></select></label>
```

**Kiểu thường** (hàng 36px ở Lịch họp và đầu mục "Group & task"):

```html
<label style="display: flex; flex-direction: column; gap: 5px; font-size: 11px; color: #8A93A2">Sắp xếp
<select value="{{X.value}}" onChange="{{X.onChange}}" style="height: 36px; padding: 0 8px; border-radius: 9px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box">
<sc-for list="{{X.options}}" as="so" hint-placeholder-count="2"><option value="{{so.value}}">{{so.label}}</option></sc-for>
</select></label>
```

`X` là tên đối tượng của từng danh sách (bên dưới). Trong `renderVals()` của Agents, Grade, Tasks thêm hằng:

```js
var DATE_ORDER = [{ value: 'desc', label: 'Mới nhất trước' }, { value: 'asc', label: 'Cũ nhất trước' }];
```

### 3.1. `Meetings.dc.html`

- Markup: chèn ô kiểu thường với `X = sort` giữa nhãn "Tìm theo tên" (kết thúc dòng 142) và nhãn "Từ ngày" (dòng 143).
- State (dòng 332): `page: 0` → `page: null`, thêm `sort: 'asc'`.
- Thay hàm `pager` (dòng 372-383) bằng `pagerAround` (cùng nút, cùng style; chỉ khác cách tính trang):

```js
function pagerAround(total, size, anchor, page, go) {
  var head = 0, lead = 0, pages = 1, opening = 0;
  if (total > size) {
    var opensAt = Math.min(Math.max(anchor, 0), total - size);
    lead = opensAt % size; head = lead > 0 ? 1 : 0;
    pages = head + Math.ceil((total - lead) / size);
    opening = head + (opensAt - lead) / size;
  }
  var p = page === null || page === undefined ? opening : Math.min(Math.max(page, 0), pages - 1);
  var start = p < head ? 0 : lead + (p - head) * size;
  var end = p < head ? lead : Math.min(total, start + size);
  var B = 'min-width:32px;height:32px;padding:0 8px;border-radius:8px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';
  var en = 'background:#161920;color:#C9CED8;border:1px solid #2A2F3A', dis = 'background:transparent;color:#4A5160;border:1px solid #232731;cursor:default';
  var list = [];
  for (var i = 0; i < pages; i++) (function (i) { var on = i === p; list.push({ label: String(i + 1), current: on ? 'page' : 'false', pick: function () { go(i); }, style: B + (on ? 'background:#5B9BFF;color:#0B0D11;border:0' : en) }); })(i);
  return { show: pages > 1, start: start, end: end, info: 'Hiển thị ' + (total ? start + 1 : 0) + '–' + end + ' / ' + total, pages: list,
    prev: function () { if (p > 0) go(p - 1); }, next: function () { if (p < pages - 1) go(p + 1); },
    prevStyle: B + (p > 0 ? en : dis), nextStyle: B + (p < pages - 1 ? en : dis) };
}
```

- Thay dòng 553-554:

```js
function cmp(a, b) { var da = iso(a), db = iso(b); return da < db ? -1 : (da > db ? 1 : a.start - b.start); }
var listed = all.filter(matches).slice().sort(cmp);
if (st.sort === 'desc') listed.reverse();
var TODAY = '2026-11-20';
var anchor = listed.findIndex(function (y) { return st.sort === 'desc' ? iso(y) <= TODAY : iso(y) >= TODAY; });
var listPager = pagerAround(listed.length, 8, anchor < 0 ? listed.length : anchor, st.page, function (i) { self.setState({ page: i }); });
```

- Mọi `page: 0` trong `renderVals()` → `page: null`: lọc trạng thái (dòng 537), `onQ`, `onFrom`, `onTo` (657-659), nút khoảng ngày (664), `showFailed` (667).
- Thêm vào object trả về:

```js
sort: { value: st.sort, options: [{ value: 'asc', label: 'Sớm → muộn' }, { value: 'desc', label: 'Muộn → sớm' }],
  onChange: function (e) { self.setState({ sort: e.target.value, page: null }); } },
```

### 3.2. `Agents.dc.html`

- Markup: chèn ô kiểu gọn với `X = rsort` ngay sau nhãn "Tìm" (dòng 86), trước "Từ ngày".
- State (dòng 309): thêm `sort: 'desc'`.
- Sau khi gom `groups` (dòng 419), trước `var rpg = pager(...)` (dòng 420): `if (st.sort === 'asc') groups.reverse();`.
- Trả về: `rsort: { value: st.sort, options: DATE_ORDER, onChange: function (e) { self.setState({ sort: e.target.value, page: 0 }); } },`.

### 3.3. `Grade.dc.html` (1on1 của member gọn)

- Markup: chèn ô kiểu gọn với `X = osort` làm phần tử đầu của hàng lọc ngày (`<div …>` dòng 366), trước "Từ ngày".
- State (dòng 677): thêm `ooSort: 'desc'`. Chọn member khác (dòng 874) **giữ** `ooSort`.
- Dòng 1109-1118: sau `var orr = rangeCtl(...)`:

```js
var oItems = orr.items.slice(), oNewest = oItems[0];
if (st.ooSort === 'asc') oItems.reverse();
var opg = pager(oItems.length, st.ooPage, 2, function (i) { self.setState({ ooPage: i }); });
var lightOO = oItems.slice(opg.start, opg.end).map(function (x) {
  var top = x === oNewest;
```

  và trong `dotStyle` thay hai chỗ `i === 0` bằng `top` (bỏ biến `i`).
- Lưu trích 1on1 (dòng 1140): `ooPage: 0` → `ooPage: self.state.ooSort === 'asc' ? 9999 : 0` (pager tự kẹp về trang cuối).
- Trả về (dòng 1410): thêm `osort: { value: st.ooSort, options: DATE_ORDER, onChange: function (e) { self.setState({ ooSort: e.target.value, ooPage: 0 }); } },`.

### 3.4. `Tasks.dc.html`

- **Đầu mục "Group & task"** (dòng 75-80): `<div>` ngoài thêm `flex-wrap: wrap` (thành `display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px`); bọc ô kiểu thường (`X = tsort`) và nút "Tạo group" (giữ nguyên) trong `<div style="display: flex; align-items: flex-end; gap: 8px">`.
- **Nhật ký** (hàng dòng 393) và **Lịch sử phiên bản** (hàng dòng 435): chèn ô kiểu gọn làm phần tử đầu, `X = lsort` và `X = hsort`.
- State (dòng 503): thêm `taskSort: 'todo', logSort: 'desc', histSort: 'desc'`.
- Thêm vào `renderVals()` (trước `var groups = st.groups.map(...)`, dòng 604):

```js
function newestPage(order) { return order === 'asc' ? 9999 : 0; }
function hasDue(t) { return /^\d{2}\/\d{2}$/.test(t.due); }
function sortTasks(list) {
  if (st.taskSort === 'added') return list.slice();
  return list.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) {
    var da = a.t.st === 'done' ? 1 : 0, db = b.t.st === 'done' ? 1 : 0;
    if (da !== db) return da - db;
    if (!da) { var ka = hasDue(a.t) ? isoOf(a.t.due) : '9999-12-31', kb = hasDue(b.t) ? isoOf(b.t.due) : '9999-12-31'; if (ka !== kb) return ka < kb ? -1 : 1; }
    return a.i - b.i;
  }).map(function (x) { return x.t; });
}
var shownPages = {};
st.groups.forEach(function (g) {
  var at = sortTasks(g.tasks).findIndex(function (t) { return t.id === st.selected; });
  shownPages[g.id] = g.id in st.taskPages ? st.taskPages[g.id] : (at < 0 ? 0 : Math.floor(at / 4));
});
function pagesExcept(id) { var o = {}; Object.keys(shownPages).forEach(function (k) { if (k !== id) o[k] = shownPages[k]; }); return o; }
```

- Trong `st.groups.map` (dòng 604-640): `var sorted = sortTasks(g.tasks);`, `var tpg = pager(sorted.length, shownPages[g.id], 4, …)` (hàm `go` giữ nguyên), `tasks: sorted.slice(tpg.start, tpg.end).map(...)`; `pick` thêm `taskPages: shownPages`; `addTask` thêm `taskPages: pagesExcept(g.id)` vào `setState` (task mới được chọn nên group của nó mở đúng trang chứa nó, các group khác đứng yên).
- `mutate` (dòng 601): `histPage: 0` → `histPage: newestPage(self.state.histSort)`. Áp dụng đề xuất (dòng 814): `logPage: 0` → `logPage: newestPage(self.state.logSort)`.
- Dòng 834-848 (sau `hr`, `lr`):

```js
var hItems = hr.items.slice(), hNewest = hItems[0];
if (st.histSort === 'asc') hItems.reverse();
var lItems = lr.items.slice();
if (st.logSort === 'asc') lItems.reverse();
var hpg = pager(hItems.length, st.histPage, 4, function (i) { self.setState({ histPage: i }); });
var lpg = pager(lItems.length, st.logPage, 3, function (i) { self.setState({ logPage: i }); });
var history = plan ? hItems.slice(hpg.start, hpg.end).map(function (h) {
  var top = h === hNewest;
```

  `dotStyle` dùng `top` thay cho `i === 0`; `canUndo` giữ `h === plan.history[0] && !!h.snap`. Trả về `logs: lItems.slice(lpg.start, lpg.end)`.
- Trả về thêm:

```js
tsort: { value: st.taskSort, options: [{ value: 'todo', label: 'Cần làm trước' }, { value: 'added', label: 'Thứ tự thêm' }],
  onChange: function (e) { self.setState({ taskSort: e.target.value, taskPages: {} }); } },
lsort: { value: st.logSort, options: DATE_ORDER, onChange: function (e) { self.setState({ logSort: e.target.value, logPage: 0 }); } },
hsort: { value: st.histSort, options: DATE_ORDER, onChange: function (e) { self.setState({ histSort: e.target.value, histPage: 0 }); } },
```

---

## 4. Thay đổi server / shared / web

### 4.1. Shared — `packages/shared/src/meetings.ts`

- Sau `MEETING_FILTERS` (dòng 49-50):

```ts
/** Order of the list by start time: earliest first (`asc`) or latest first (`desc`). */
export const MEETING_SORTS = ['asc', 'desc'] as const;
export type MeetingSort = (typeof MEETING_SORTS)[number];
export const DEFAULT_MEETING_SORT: MeetingSort = 'asc';
```

- `MeetingsQuery`: thêm `sort?: MeetingSort;`; sửa chú thích `page` thành "0-based; omitted: the page that starts at today (see `pageAround`)".
- `MeetingsPage`: đổi chú thích thành "One page of the list, in the order asked for." và thêm hai trường bắt buộc:

```ts
  /** Number of pages. The first page can be shorter: pages are cut so that one starts at today. */
  pages: number;
  /** Index of the first item of this page in the whole list. */
  start: number;
```

  (chú thích của `page`: "Page actually returned (clamped into range); without `page` in the query, the page that starts at today.")

### 4.2. Server

**File mới `apps/server/src/modules/meetings/page-around.ts`:**

```ts
export interface PageWindow {
  /** Page returned, 0-based, clamped into range. */
  page: number;
  pages: number;
  /** Index of the first item on the page. */
  start: number;
  /** Index after the last item on the page. */
  end: number;
}

/**
 * Pages of `size` items whose boundaries fall on `anchor`, so that the page opened by default starts at
 * the anchor; when fewer than `size` items follow it, that page is the last `size` items instead.
 * Items before the first boundary form a shorter first page. `page` picks another page (clamped);
 * undefined opens the anchored one.
 */
export function pageAround(total: number, size: number, anchor: number, page?: number): PageWindow {
  if (total <= size) return { page: 0, pages: 1, start: 0, end: total };
  const opensAt = Math.min(Math.max(anchor, 0), total - size);
  const lead = opensAt % size;
  const head = lead > 0 ? 1 : 0;
  const pages = head + Math.ceil((total - lead) / size);
  const opening = head + (opensAt - lead) / size;
  const current = page === undefined ? opening : Math.min(Math.max(page, 0), pages - 1);
  const start = current < head ? 0 : lead + (current - head) * size;
  const end = current < head ? lead : Math.min(total, start + size);
  return { page: current, pages, start, end };
}
```

**`apps/server/src/modules/meetings/meetings.service.ts`:**

- Import thêm `DEFAULT_MEETING_SORT` từ `@dev-cockpit/shared` và `pageAround` từ `./page-around.js`.
- `list()` (dòng 181-204): chú thích → "One page of the period's meetings in the asked order; without a page, the page that starts at today." Bỏ `.reverse()` ở cuối chuỗi `filter`, phần sau `filter` thành:

```ts
    const sort = query.sort ?? DEFAULT_MEETING_SORT;
    const ordered = sort === 'desc' ? matching.reverse() : matching;
    // Opens at today: the first meeting of today or later (asc), of today or earlier (desc).
    const today = toIsoDate(this.deps.clock.now());
    const found = ordered.findIndex((meeting) => (sort === 'asc' ? meeting.date >= today : meeting.date <= today));
    const size = query.size ?? DEFAULT_PAGE_SIZE;
    const window = pageAround(ordered.length, size, found < 0 ? ordered.length : found, query.page);
    return {
      items: ordered.slice(window.start, window.end),
      total: ordered.length,
      page: window.page,
      pages: window.pages,
      start: window.start,
      size,
    };
```

  (`matching` là mảng mới do `filter` tạo, `reverse()` tại chỗ không ảnh hưởng gì khác.) `today()`, `week()`, `needingManualUpload()`, `overview()` không đổi.

**`apps/server/src/modules/meetings/meetings.routes.ts`** (dòng 9-16): import `DEFAULT_MEETING_SORT`, `MEETING_SORTS`; schema:

```ts
  sort: z.enum(MEETING_SORTS).default(DEFAULT_MEETING_SORT),
  page: z.coerce.number().int().min(0).max(100_000).optional(),
```

Không có migration, sự kiện realtime mới hay thay đổi demo seed (dữ liệu mẫu giữ nguyên; chỉ thứ tự hiển thị đổi). Không có gì đụng tới OS.

### 4.3. Web — phần dùng chung

**`apps/web/src/lib/paginate.ts`:** thêm `pageInfo` và cho `paginate` dùng nó (hành vi của `paginate` không đổi):

```ts
/** PageInfo of a page whose bounds are already known, e.g. computed by the server. */
export function pageInfo(page: { page: number; pages: number; start: number; end: number }, total: number): PageInfo {
  return { ...page, show: page.pages > 1, info: `Hiển thị ${total ? page.start + 1 : 0}–${page.end} / ${total}` };
}

export function paginate(total: number, page: number, size: number): PageInfo {
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(page, 0), pages - 1);
  const start = current * size;
  return pageInfo({ page: current, pages, start, end: Math.min(total, start + size) }, total);
}
```

**File mới `apps/web/src/lib/sort.ts`:**

```ts
/** One choice of a "Sắp xếp" select. */
export interface SortOption<T extends string> {
  value: T;
  label: string;
}

/** Lists of past entries (runs, 1on1, daily logs, versions) arrive newest first; the user can flip them. */
export type DateOrder = 'desc' | 'asc';

export const DATE_ORDER_OPTIONS: readonly SortOption<DateOrder>[] = [
  { value: 'desc', label: 'Mới nhất trước' },
  { value: 'asc', label: 'Cũ nhất trước' },
];

/** `items` newest first, as the server sends them, in the chosen order. */
export function inDateOrder<T>(items: readonly T[], order: DateOrder): T[] {
  return order === 'asc' ? [...items].reverse() : [...items];
}

/** Page that shows the newest entry. The pagers clamp the page into range, so "last" is any large number. */
export function pageShowingNewest(order: DateOrder): number {
  return order === 'asc' ? Number.MAX_SAFE_INTEGER : 0;
}
```

**File mới `apps/web/src/components/SortSelect.tsx`:**

```tsx
import { css } from '../lib/css';
import type { SortOption } from '../lib/sort';

interface SortSelectProps<T extends string> {
  value: T;
  options: readonly SortOption<T>[];
  onChange: (value: T) => void;
  /** `compact` sits next to DateRangeFilter (32px rows); `regular` in the 36px rows of Lịch họp and "Group & task". */
  size?: 'compact' | 'regular';
}

const LABEL = {
  compact: 'display:flex;flex-direction:column;gap:4px;font-size:10px;color:#8A93A2',
  regular: 'display:flex;flex-direction:column;gap:5px;font-size:11px;color:#8A93A2',
};
const SELECT = {
  compact:
    'height:32px;padding:0 6px;border-radius:8px;background:#0D0F13;border:1px solid #2A2F3A;color:#E7E9EE;font:inherit;font-size:12px;box-sizing:border-box',
  regular:
    'height:36px;padding:0 8px;border-radius:9px;background:#0D0F13;border:1px solid #2A2F3A;color:#E7E9EE;font:inherit;font-size:13px;box-sizing:border-box',
};

/** "Sắp xếp" of a paged list. Renders one inline item for the parent's flex row. */
export function SortSelect<T extends string>({ value, options, onChange, size = 'compact' }: SortSelectProps<T>) {
  return (
    <label style={css(LABEL[size])}>
      Sắp xếp
      <select
        value={value}
        onChange={(event) => {
          const picked = options.find((option) => option.value === event.target.value);
          if (picked) onChange(picked.value);
        }}
        style={css(SELECT[size])}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
```

Mỗi view trả về một đối tượng `{ value, options, onChange }` cho ô của nó; Content render `<SortSelect value={v.x.value} options={v.x.options} onChange={v.x.onChange} />` (thêm `size="regular"` ở Lịch họp và "Group & task").

### 4.4. Web — Lịch họp

`apps/web/src/pages/meetings/meetings.view.ts`:
- `MeetingsUi`: `page: number` → `page: number | null` (chú thích: "null: the page that starts at today, chosen by the server"); thêm `sort: MeetingSort`.
- Export `MEETING_SORT_OPTIONS: readonly SortOption<MeetingSort>[] = [{ value: 'asc', label: 'Sớm → muộn' }, { value: 'desc', label: 'Muộn → sớm' }]`.
- Dòng 515: `const listPager = pageInfo({ page: data.list.page, pages: data.list.pages, start: data.list.start, end: Math.min(data.list.total, data.list.start + data.list.items.length) }, data.list.total);` (bỏ import `paginate`).
- `page: 0` → `page: null` ở dòng 546, 717, 751, 752, 753, 765.
- Trả về thêm `sort: { value: ui.sort, options: MEETING_SORT_OPTIONS, onChange: (sort: MeetingSort) => actions.setUi({ sort, page: null }) }`.
- `goPage` giữ nguyên (đặt số trang).

`apps/web/src/pages/meetings/MeetingsPage.tsx`:
- State khởi tạo (dòng 87-101): `page: null`, thêm `sort: DEFAULT_MEETING_SORT`.
- `listUrl` (dòng 117-123):

```ts
    const query = new URLSearchParams({ filter: ui.filter, sort: ui.sort, size: String(PAGE_SIZE) });
    if (ui.page !== null) query.set('page', String(ui.page));
```

  thêm `ui.sort` vào mảng phụ thuộc của `useMemo`.

`apps/web/src/pages/meetings/MeetingsContent.tsx`: chèn `<SortSelect value={v.sort.value} options={v.sort.options} onChange={v.sort.onChange} size="regular" />` giữa nhãn "Tìm theo tên" và nhãn "Từ ngày" (khoảng dòng 297-298).

### 4.5. Web — Agent & phase

`apps/web/src/pages/agents/agents.view.ts`:
- `AgentsState`: thêm `sort: DateOrder`; `INITIAL_AGENTS_STATE.sort = 'desc'`.
- Sau khi gom `groups` (dòng 606): `const shown = inDateOrder(groups, state.sort);` → `paginate(shown.length, …)` (dòng 607) và `shown.slice(rpg.start, rpg.end)` (dòng 656).
- Trả về thêm `rsort: { value: state.sort, options: DATE_ORDER_OPTIONS, onChange: (sort: DateOrder) => actions.setState({ sort, page: 0 }) }`.

`AgentsContent.tsx`: `<SortSelect … />` (kiểu gọn) giữa nhãn "Tìm" và `<DateRangeFilter>` (dòng 135-136).

### 4.6. Web — Grade (1on1)

`apps/web/src/pages/grade/grade.view.ts`:
- `GradeUiState`: thêm `ooSort: DateOrder`; `INITIAL_GRADE_UI.ooSort = 'desc'`. Chọn member (dòng 254-263) không đụng `ooSort`.
- Dòng 760-806: giữ `ooItems` (đã lọc, mới nhất trước) cho `orc`; thêm `const ooNewest = ooItems[0]; const ooShown = inDateOrder(ooItems, st.ooSort);`; `pager(ooShown.length, …)`; `ooShown.slice(opg.start, opg.end).map((x) => { const top = x === ooNewest; … })` và `dotStyle` dùng `top` thay `i === 0`.
- Dòng 833: `set({ extractOff: [], ooPage: pageShowingNewest(st.ooSort) })`.
- Trả về thêm `osort: { value: st.ooSort, options: DATE_ORDER_OPTIONS, onChange: (ooSort: DateOrder) => set({ ooSort, ooPage: 0 }) }`.

`GradeDetailSection.tsx`: `<SortSelect … />` (kiểu gọn) trước `<DateRangeFilter>` (dòng 334).

### 4.7. Web — Việc cá nhân

`apps/web/src/pages/tasks/tasks.view.ts`:
- `TasksUi` + `INITIAL_TASKS_UI`: `taskSort: TaskOrder` (`'todo'`), `logSort: DateOrder` (`'desc'`), `histSort: DateOrder` (`'desc'`).
- Export:

```ts
export type TaskOrder = 'todo' | 'added';
export const TASK_ORDER_OPTIONS: readonly SortOption<TaskOrder>[] = [
  { value: 'todo', label: 'Cần làm trước' },
  { value: 'added', label: 'Thứ tự thêm' },
];

/** "Cần làm trước": unfinished tasks by due date (no date last), then finished ones; ties keep the order they were added in. */
export function sortTasks(tasks: readonly Task[], order: TaskOrder): Task[] {
  if (order === 'added') return [...tasks];
  const done = (task: Task): number => (task.st === 'done' ? 1 : 0);
  const due = (task: Task): string => task.due ?? '9999-12-31';
  return tasks
    .map((task, index) => ({ task, index }))
    .sort(
      (a, b) =>
        done(a.task) - done(b.task) ||
        (done(a.task) ? 0 : due(a.task).localeCompare(due(b.task))) ||
        a.index - b.index,
    )
    .map(({ task }) => task);
}
```

- Trong `buildTasksView`, trước `const groups = board.groups.map(...)` (dòng 288):

```ts
  const sortedTasks = new Map(board.groups.map((g) => [g.id, sortTasks(g.tasks, ui.taskSort)]));
  // A group opens on the page of the selected task, unless the user paged it.
  const shownPages: Record<string, number> = {};
  for (const g of board.groups) {
    const at = (sortedTasks.get(g.id) ?? []).findIndex((t) => t.id === selectedId);
    shownPages[g.id] = ui.taskPages[g.id] ?? (at < 0 ? 0 : Math.floor(at / TASKS_PER_PAGE));
  }
  const pagesExcept = (groupId: string): Record<string, number> =>
    Object.fromEntries(Object.entries(shownPages).filter(([id]) => id !== groupId));
```

- Trong map group: `const tasks = sortedTasks.get(g.id) ?? [];`, `pager(tasks.length, shownPages[g.id] ?? 0, TASKS_PER_PAGE, (i) => actions.set({ taskPages: { ...ui.taskPages, [g.id]: i } }))` (hàm `go` giữ nguyên), `tasks.slice(tpg.start, tpg.end)`.
  - `addTask`: `if (name) { actions.set({ taskPages: pagesExcept(g.id) }); actions.addTask(g.id, name); }` — group nhận task mới đi theo task được chọn (task mới), các group khác đứng yên. `TasksPage.tsx` không đổi.
  - `pick` (dòng 333-346): thêm `taskPages: { ...shownPages }` (các group giữ đúng trang đang thấy khi chọn task ở group khác).
- `histPage: 0` sau khi sửa plan → `histPage: pageShowingNewest(ui.histSort)` ở dòng 451, 456, 798, 809; dòng 546 → `{ histPage: pageShowingNewest(ui.histSort), logPage: pageShowingNewest(ui.logSort) }`. `histPage: 0, logPage: 0` khi chọn task (dòng 343-344) giữ nguyên.
- Dòng 608-637:

```ts
  const hNewest = hr.items[0];
  const hItems = inDateOrder(hr.items, ui.histSort);
  const lItems = inDateOrder(lr.items, ui.logSort);
  const hpg = pager(hItems.length, ui.histPage, VERSIONS_PER_PAGE, (i) => actions.set({ histPage: i }));
  const lpg = pager(lItems.length, ui.logPage, LOGS_PER_PAGE, (i) => actions.set({ logPage: i }));
  const history = hItems.slice(hpg.start, hpg.end).map((h) => {
    const top = h === hNewest;
```

  `dotStyle` dùng `top`; `logs = lItems.slice(lpg.start, lpg.end).map(...)`.
- Trả về thêm `tsort` (`TASK_ORDER_OPTIONS`, `onChange: (taskSort) => actions.set({ taskSort, taskPages: {} })`), `lsort` (`onChange: (logSort) => actions.set({ logSort, logPage: 0 })`), `hsort` (`onChange: (histSort) => actions.set({ histSort, histPage: 0 })`).

`TasksContent.tsx`:
- Đầu mục "Group & task" (dòng 70-101): `<div>` ngoài thêm `flex-wrap: wrap`; bọc `<SortSelect value={v.tsort.value} options={v.tsort.options} onChange={v.tsort.onChange} size="regular" />` và nút "Tạo group" trong `<div style={css('display: flex; align-items: flex-end; gap: 8px')}>`.
- Hàng lọc nhật ký (dòng 1196) và lịch sử (dòng 1351): `<SortSelect … />` (kiểu gọn, `v.lsort` / `v.hsort`) trước `<DateRangeFilter>`.

---

## 5. Phân tích hồi quy

| Thứ bị đổi | Ai dùng | Còn đúng vì |
|---|---|---|
| Thứ tự mặc định và `page` không bắt buộc của `GET /api/meetings`; `MeetingsPage` thêm `pages`, `start` | Chỉ màn Lịch họp (`MeetingsPage.tsx`). Tổng quan, "Cần bạn xử lý", daily brief, `assign`, thông báo dùng `today()` / sự kiện (`app.ts:505`, `meetings-adapters.ts:8`, `assign.service.ts:287-290`, `notification-rules.ts`); MCP server không có công cụ về họp | `today()`, `week()`, `startingWithin()`, `needingManualUpload()`, `overview()` không đổi. Test cũ gọi `list()` không truyền `page` đều vừa một trang (size 100 hoặc ≤ 8 mục) nên chỉ đổi thứ tự mong đợi (mục 7). |
| `paginate()` viết lại qua `pageInfo()` | Agents | Cùng kết quả (`show: pages > 1` ⇔ `total > size`); test `components.test.tsx` "paginate" giữ nguyên và phải xanh. |
| Thứ tự task trong group (mặc định "Cần làm trước") | Chỉ view Việc cá nhân (sắp ở trình duyệt). `todoList()`, `counts()` của Tổng quan và `list_tasks` của MCP đọc store, không đổi | E2E demo tìm task theo tên, không theo vị trí. Unit test dựa vào vị trí được cập nhật (mục 7). |
| Trang mặc định của group = trang chứa task đang chọn | Tasks | Khi mở màn hình, task đang chọn (thay đổi gần nhất) giờ luôn thấy được. Bấm task hay thêm task thì các group khác giữ trang. |
| Chấm sáng, reset trang sau khi tạo mục | Grade, Tasks | Với mặc định `desc` kết quả y như cũ (mục mới nhất ở vị trí 0, trang 0). |
| Ô "Sắp xếp" mới trong các hàng lọc | E2E dùng `getByLabel('Từ ngày'/'Đến ngày'/'Tìm'/'Loại')` | Nhãn mới "Sắp xếp" và các option không chứa các chuỗi đó; mọi chỗ dùng `getByLabel` đều đã khoanh theo khu vực, trừ Lịch họp (`page.getByLabel('Từ ngày')`, vẫn duy nhất). |
| Theme Chibi | `css()` đổi màu mọi style inline | Ô mới đi qua `css()`, không có màu ngoài bảng màu sẵn có. |
| Realtime | `meetings.changed` tải lại danh sách | `page: null` thì server neo lại hôm nay; trang người dùng đã chọn được giữ và server kẹp vào khoảng hợp lệ. Không thêm sự kiện. |

Test sẵn có phải sửa: `apps/server/src/modules/meetings/meetings.test.ts` (dòng 205-210, 242, 375, 860-878), `apps/web/src/pages/meetings/meetings.view.test.ts` (helper `build` dòng 148-181, dòng 485, 488-494, 506-510, 528-532, 542, 548-553), `apps/web/src/pages/tasks/tasks.view.test.ts` (dòng 288-290, 292-303, 313-327), `e2e/meetings.spec.ts` (dòng 109, test "pages through the list" dòng 319-338). Các test e2e khác của Agents, Grade, Tasks giữ nguyên vì mặc định của chúng không đổi.

Rủi ro đã biết:
- Lịch họp: trang 1 có thể ít hơn 8 dòng (cố ý, để có trang bắt đầu từ hôm nay). Thông tin "Hiển thị 1–5 / 29" vẫn đúng.
- "Cũ nhất trước" ở Agent & phase đảo cả thứ tự trong ngày (ticket AIDD cùng ngày ra theo giờ bắt đầu giảm dần). Chấp nhận.

---

## 6. Vấn đề tương tự

| # | Vấn đề | Vị trí | Mức | Sửa trong batch này? |
|---|---|---|---|---|
| 1 | Task mới thêm vào group đã có ≥ 4 task nằm ở trang sau: đang được chọn mà không thấy trong danh sách | `tasks.view.ts:290` (trang luôn `?? 0`), `TasksPage.tsx:92-97`; prototype `Tasks.dc.html:606, 614-620` | Trung bình | Có (mục 4.7: group đi theo task được chọn) |
| 2 | Khi mở màn hình, task được chọn sẵn (thay đổi gần nhất, `pickSelected` `tasks.view.ts:222-233`) có thể ở trang 2 của group | như trên | Thấp | Có (cùng cơ chế) |
| 3 | Chấm sáng "mới nhất" tính theo vị trí `i === 0` — sai ngay khi đảo thứ tự | `grade.view.ts:797-798`, `tasks.view.ts:626-627`; `Grade.dc.html:1111,1118`, `Tasks.dc.html:839,844` | Thấp (thành lỗi khi có sắp xếp) | Có |
| 4 | Reset về trang 0 sau khi tạo phiên bản / áp dụng đề xuất / lưu 1on1 — với "Cũ nhất trước" sẽ không thấy mục vừa tạo | `tasks.view.ts:451,456,546,798,809`, `grade.view.ts:833`; `Tasks.dc.html:601,814`, `Grade.dc.html:1140` | Thấp (thành lỗi khi có sắp xếp) | Có (`pageShowingNewest`) |
| 5 | Bộ so sánh của prototype Lịch họp tính `tháng*100 + ngày`: 01–03/2027 xếp trước 10–12/2026 | `Meetings.dc.html:553` | Thấp (chỉ design) | Có (thay bằng so sánh ngày ISO) |
| 6 | "Xem cuộc họp cần tải tay" chọn cuộc họp lỗi sớm nhất; hàng của nó có thể không ở trang đang mở của tab "Cần xử lý" (panel chi tiết vẫn hiện nó) | `meetings.view.ts:761-768` | Thấp | Không (như trước khi sửa; panel đã hiện đúng cuộc họp) |
| 7 | Thời điểm đồng bộ Jira lấy `new Date()` thay vì `Clock` | `apps/server/src/modules/jira/jira.service.ts:139` | Thấp (không phải lỗi thứ tự; chỉ chạy khi có nguồn Jira thật, demo không đụng) | Không — ghi nhận cho ticket khác |
| 8 | `scannedAt` của team lấy `new Date()` | `apps/server/src/modules/teams/teams.service.ts:130,136` | Thấp | Không |
| 9 | Dòng thời gian Tổng quan xếp tăng dần; trong một ngày ticket AIDD ở Agent & phase theo giờ bắt đầu | `overview.view.ts:156`, `run-builder.ts:408-447` | — | Không phải lỗi: đúng design |

Đã kiểm tra, không có lỗi cùng loại: ngày của cuộc họp và lần chạy tính theo giờ local (`meetings.service.ts:377, 407`, `run-builder.ts:66,275,375`); `isRealDate` (`grade.service.ts:104-107`) dùng UTC nhất quán, chỉ để kiểm tra ngày hợp lệ; log, thông báo, 1on1, nhật ký, phiên bản đều mới nhất trước ở server; các pager đều kẹp trang khi dữ liệu realtime làm danh sách ngắn lại.

---

## 7. Test

### 7.1. Unit — server

**Mới `apps/server/src/modules/meetings/page-around.test.ts`** (`describe('pageAround')`):
- `it('keeps everything on one page when it fits')`: `pageAround(8, 8, 5)` → `{ page: 0, pages: 1, start: 0, end: 8 }`; `pageAround(0, 8, 0)` → `{ page: 0, pages: 1, start: 0, end: 0 }`; `pageAround(8, 8, 5, 3).page` → `0`.
- `it('opens on the page that starts at the anchor, after a shorter first page')`: `pageAround(29, 8, 21)` → `{ page: 3, pages: 4, start: 21, end: 29 }`; với page 0, 1, 2 → `start/end` = `0/5`, `5/13`, `13/21`.
- `it('fills the opening page when fewer items follow the anchor')`: `pageAround(11, 8, 7)` → `{ page: 1, pages: 2, start: 3, end: 11 }`; page 0 → `{ start: 0, end: 3 }`.
- `it('an anchor past the end opens the last full page; an anchor at 0 is plain paging')`: `pageAround(16, 8, 16)` → `{ page: 1, pages: 2, start: 8, end: 16 }`; `pageAround(20, 8, 0)` → `{ page: 0, pages: 3, start: 0, end: 8 }`; `pageAround(20, 8, 0, 2)` → `{ start: 16, end: 20 }`.
- `it('may end on a shorter last page')`: `pageAround(20, 8, 10)` → `{ page: 2, pages: 4, start: 10, end: 18 }`; page 3 → `{ start: 18, end: 20 }`.
- `it('clamps a page out of range')`: `pageAround(29, 8, 21, 99).page` → `3`; `pageAround(29, 8, 21, -1).page` → `0`.

**`apps/server/src/modules/meetings/meetings.test.ts`:**
- Dòng 205-210 (`stores meetings only…`): thứ tự mong đợi thành `m1, m3, m2` (sớm → muộn).
- Dòng 242: `['a2', 'a7', 'a8']`. Dòng 375: `['a2', 'a7']`.
- Test `lists with status filter, name search, date range and pages of 8` (dòng 860-883) đổi tên thành `lists with status filter, name search, date range, sort and pages of 8 that open at today` và viết lại phần đầu:
  - `GET /api/meetings` → `toMatchObject({ total: 29, page: 3, pages: 4, start: 21, size: 8 })`, id `['a7','a8','a9','a10','n1','n2','n3','n4']`.
  - `?page=0` → `['o1','o2','o3','o4','o5']`; `?page=2` → `['k6','a1','a2','a3','a11','a4','a5','a6']`; `?page=99` → `page` = 3.
  - `?sort=desc` → `toMatchObject({ page: 1, pages: 5, start: 4 })`, id `['a10','a9','a8','a7','a6','a5','a4','a11']`; `?sort=desc&page=0` → `['n4','n3','n2','n1']`.
  - `?filter=todo` → `['a4','a6','a7']`; `?filter=upcoming` → `['a8','a9','a10','n1','n2','n3','n4']`, `page` 0; `?filter=done` → `toMatchObject({ total: 16, page: 1, start: 8 })`.
  - Giữ các kiểm tra `q`, `from/to` (`october` → `['o1','o2','o3']`).
  - Vòng lặp 400: thêm `'/api/meetings?sort=nope'`.

### 7.2. Unit — web

**`apps/web/src/components/components.test.tsx`:**
- `describe('paginate')` giữ nguyên; thêm `it('pageInfo describes a page cut by someone else')`: `pageInfo({ page: 3, pages: 4, start: 21, end: 29 }, 29)` → `{ show: true, info: 'Hiển thị 22–29 / 29' }`; `pageInfo({ page: 0, pages: 1, start: 0, end: 0 }, 0)` → `{ show: false, info: 'Hiển thị 0–0 / 0' }`.
- `describe('SortSelect')`, `it('shows the choices under "Sắp xếp" and reports the picked value')`: render với `DATE_ORDER_OPTIONS`, `value="desc"`, `onChange = vi.fn()`; `screen.getByLabelText(/Sắp xếp/)` có giá trị `desc`, các option có chữ `['Mới nhất trước','Cũ nhất trước']`; `userEvent.selectOptions(select, 'asc')` → `onChange` gọi với `'asc'`; style: mặc định `height: 32px`, `size="regular"` → `height: 36px`.
- Mới `apps/web/src/lib/sort.test.ts`: `inDateOrder([3,2,1],'asc')` → `[1,2,3]`, `'desc'` → `[3,2,1]` và không sửa mảng gốc; `pageShowingNewest('desc')` → 0, `('asc')` → `Number.MAX_SAFE_INTEGER`.

**`apps/web/src/pages/meetings/meetings.view.test.ts`:**
- Helper `build`: nhận thêm `pages?`, `start?`; `list: { items, total, page: options.page ?? 0, pages: options.pages ?? Math.max(1, Math.ceil(total / 8)), start: options.start ?? (options.page ?? 0) * 8, size: 8 }`; `ui` mặc định thêm `sort: 'asc'`, `page: null`.
- Mọi `page: 0` mong đợi (dòng 485, 506, 508, 510, 528, 530, 532, 542, 550) → `page: null`.
- `it('shows the page the server cut around today')`: `build({ page: 3, pages: 4, start: 21 })` → `v.pg` `toMatchObject({ show: true, page: 3, pages: 4, start: 21, end: 29, info: 'Hiển thị 22–29 / 29' })`.
- `it('offers both orders and reopens the list at today when the order changes')`: `v.sort` → `{ value: 'asc', options: [{ value: 'asc', label: 'Sớm → muộn' }, { value: 'desc', label: 'Muộn → sớm' }] }`; `v.sort.onChange('desc')` → `setUi` gọi với `{ sort: 'desc', page: null }`.

**`apps/web/src/pages/agents/agents.view.test.ts`:**
- `it('orders the run groups newest or oldest first')` (fixture `RUNS` có 7 nhóm): `view({ sort: 'asc' }).runRows.map(key)` = `['PROJ-118','PROJ-120','PROJ-125','PROJ-131','LOG']`, `rpg.info` = `'Hiển thị 1–5 / 7'`; `view({ sort: 'asc', page: 1 }).runRows.map(key)` = `['PROJ-138','PROJ-140','PROJ-142','PROJ-147','PROJ-149','PROJ-152']` (ticket cha vẫn đứng trước sub-task của nó); `view().rsort` có `value: 'desc'`, `options: DATE_ORDER_OPTIONS`; `view({}, [], given).rsort.onChange('asc')` → `given.setState` gọi với `{ sort: 'asc', page: 0 }`.

**`apps/web/src/pages/grade/grade.view.test.ts`** (khối 1on1 quanh dòng 530-560):
- `it('sorts the 1on1 list and keeps the newest one marked')`: `build(state(), { member: 'm1', ooSort: 'asc' })` → `oneOnOnes.map(date)` bắt đầu bằng buổi cũ nhất; chấm sáng (`border:2px solid #B3A6FF;box-shadow`) nằm ở buổi mới nhất (trang 2 khi 3 buổi); `v.osort.onChange('asc')` → `setUi({ ooSort: 'asc', ooPage: 0 })`; với `ooSort: 'asc'`, `ex.apply()` → `setUi` gọi với `{ extractOff: [], ooPage: Number.MAX_SAFE_INTEGER }`.

**`apps/web/src/pages/tasks/tasks.view.test.ts`:**
- `builds the group cards…` (dòng 288-290): trang 2 của g1 giờ là `['B']` (task xong xuống cuối).
- `labels a task by its plan phase or by its status` (dòng 292-303): lấy `report, release` từ `v.groups[0].tasks` như cũ; `done` lấy từ `view({ taskPages: { g1: 1 } }).groups[0]?.tasks[0]` (B).
- `picking a task resets what belongs to the previous one` (dòng 313-327): object mong đợi thêm `taskPages: { g1: 0, g2: 0 }`.
- Mới `it('sortTasks puts unfinished tasks first by due date, then finished ones')`: g1 của fixture → `['t7','t4','a','c','b']`; `'added'` → `['t7','t4','a','b','c']`.
- Mới `it('a group opens on the page of the selected task')`: `view({ selected: 'b' })` → `groups[0].tasks.map(title)` = `['B']`, `groups[0].pg.pages[1].current` = `'page'`; `view({ selected: 'b', taskPages: { g1: 0 } })` → trang 1.
- Mới `it('picking freezes every group\'s page; adding lets the group follow the new task')`: `view({ selected: 'b' }, board(), act).groups[0].tasks[0].pick()` → `set` gọi với `expect.objectContaining({ selected: 'b', taskPages: { g1: 1, g2: 0 } })`; `view({ selected: 'b', addingTo: 'g1', newTask: 'D', taskPages: { g2: 0 } }, board(), act).groups[0].addTask()` → `set` gọi với `{ taskPages: { g2: 0 } }` rồi `addTask('g1', 'D')`.
- Mới `it('the task sort goes back to each group\'s default page')`: `v.tsort.value` = `'todo'`, nhãn `['Cần làm trước','Thứ tự thêm']`; `v.tsort.onChange('added')` → `set({ taskSort: 'added', taskPages: {} })`.
- Mới `it('sorts logs and versions and keeps the newest version marked')`: `view({ histSort: 'asc' }).history.map(v)` = `['v10','v11','v12','v13']` (trang 1 của 5 phiên bản), chấm sáng ở `v14` (trang 2: `view({ histSort: 'asc', histPage: 1 }).history[0].dotStyle` chứa `border:2px solid #5B9BFF;box-shadow`); `view({ logSort: 'asc' }).logs.map(date)` tăng dần; `onChange` của `lsort`/`hsort` reset trang 0; với `histSort: 'asc'`, `saveEdit` → `set` gọi với `{ editing: null, editText: '', histPage: Number.MAX_SAFE_INTEGER }`.

### 7.3. E2E (`npm run build` trước)

**`e2e/meetings.spec.ts`:**
- `shows the Meetings screen of the design`: dòng 109 → `'Hiển thị 22–29 / 29'`; thêm `await expect(list(page).getByLabel('Sắp xếp')).toHaveValue('asc');`. Ảnh chụp giữ nguyên tên `test-results/meetings-demo.png`.
- Thay test `pages through the list` bằng `opens the list at today, pages through it and sorts it both ways`:
  - `const rows = list(page).getByRole('button', { name: /^\d{2}\/\d{2}/ });`
  - Mở: `'Hiển thị 22–29 / 29'`, nút `Trang 4` `aria-current="page"`, `rows` có 8 dòng, `rows.first()` chứa `'20/11'` và `'Daily standup'`, `rows.last()` chứa `'Demo khách hàng v2'`.
  - `Trang trước` → `'Hiển thị 14–21 / 29'`, thấy `'Sprint Review 22'`. `Trang 1` → `'Hiển thị 1–5 / 29'`, thấy `'Tháng 10/2026 · 3 cuộc họp'` và `'Tháng 11/2026 · 2 cuộc họp'`.
  - Tab `Đã có log 16` → `'Hiển thị 9–16 / 16'`.
  - Tab `Tất cả 29`, `getByLabel('Sắp xếp').selectOption('desc')` → `'Hiển thị 5–12 / 29'`, `Trang 2` là trang hiện tại, `rows.first()` chứa `'Tech sync · kiến trúc thông báo'`, `rows.nth(3)` chứa `'Daily standup'`; `Trang 1` → `'Hiển thị 1–4 / 29'`, `rows.first()` chứa `'Demo khách hàng v2'`.

**`e2e/agents.spec.ts`** (cuối test lọc, sau bước "Tất cả" ở dòng 360-361):
- `runs.getByLabel('Sắp xếp').selectOption('asc')` → `'Hiển thị 1–5 / 11'`, `runRow(page, /PROJ-120 · Lobby realtime cơ bản/)` thấy, `runRow(page, /PROJ-142 · Refactor lobby socket handlers/)` count 0; chọn lại `'desc'` → PROJ-142 thấy.

**`e2e/grade.spec.ts`** (sau dòng 328, cùng test lưu 1on1 của Minh Anh):
- `const oneOnOne = page.getByRole('complementary', { name: '1on1 · Minh Anh' });` → `oneOnOne.getByLabel('Sắp xếp').selectOption('asc')` → `'Buổi 1on1 1–2 / 3'`, thấy `'05/11/2026'`, `'20/11/2026'` count 0.

**`e2e/tasks.spec.ts`:**
- Helper mới `logList(page)` giống `historyList` nhưng với heading `'Nhật ký hằng ngày'`.
- Test demo mới `sorts the tasks of each group, the daily log and the versions`:
  - `const groups = page.getByRole('region', { name: 'Group & task' });` và `const kt = groups.getByRole('button', { name: /^(Chuẩn hóa quy trình code review|Onboarding 2 bạn mới tháng 12|Gửi báo cáo tuần cho trưởng phòng)/ });`
  - Mặc định: `groups.getByLabel('Sắp xếp')` = `'todo'`; `kt` `toHaveText([/^Gửi báo cáo/, /^Chuẩn hóa/, /^Onboarding/])`. Chọn `'added'` → `[/^Chuẩn hóa/, /^Onboarding/, /^Gửi báo cáo/]`.
  - `logList(page).getByLabel('Sắp xếp').selectOption('asc')` → `logList(page).locator('ol > li')` `toHaveText([/^18\/11/, /^19\/11/])`.
  - `historyList(page).getByLabel('Sắp xếp').selectOption('asc')` → `historyList(page).locator('ol > li:not([aria-hidden="true"])')` `toHaveText([/^v11/, /^v12/, /^v13/, /^v14/])`.
- Test dữ liệu thật mới (đặt **cuối** `describe('real data')`) `a task added to a full group shows on its page, selected`: tạo group "Hàng chờ"; thêm "Việc 1" … "Việc 5" (từ task thứ 2 bấm `page.getByRole('button', { name: '+ Thêm task vào group' }).last()`; nút thêm là `page.getByRole('region', { name: 'Group & task' }).getByRole('button', { name: 'Thêm', exact: true })` vì panel việc đơn cũng có nút "Thêm"); sau mỗi lần, nút task vừa thêm (`name: new RegExp('^' + title)`) có `aria-pressed="true"`; cuối cùng thấy `'Task 5–5 / 5'` và nút `/^Việc 1/` count 0.

---

## 8. Các bước implement

Mỗi bước kết thúc bằng lệnh kiểm tra ghi bên cạnh. `npm test` chạy từ PowerShell (CLAUDE.md). Tạo file có dấu backtick bằng công cụ Write, không bằng heredoc.

1. **Design Lịch họp** — `design/prototype/Meetings.dc.html` theo mục 3.1. Kiểm tra bằng đọc nguồn: không còn `page: 0`, `pager(` chỉ còn `pagerAround(`.
2. **Design Agents, Grade, Tasks** — `Agents.dc.html`, `Grade.dc.html`, `Tasks.dc.html` theo 3.2–3.4. Đọc lại: mỗi ô có `value`, `onChange`, `sc-for` option; chấm sáng không còn `i === 0`.
3. **Shared** — `packages/shared/src/meetings.ts` (4.1). `npm run typecheck` sẽ báo lỗi ở server/web cho tới bước 5/7: đúng dự kiến.
4. **`pageAround`** — `apps/server/src/modules/meetings/page-around.ts` + `page-around.test.ts` (7.1). `npx vitest run apps/server/src/modules/meetings/page-around.test.ts`.
5. **Server Lịch họp** — `meetings.service.ts`, `meetings.routes.ts` (4.2); sửa `meetings.test.ts` (7.1). `npx vitest run apps/server/src/modules/meetings`.
6. **Web dùng chung** — `lib/paginate.ts` (`pageInfo`), `lib/sort.ts`, `lib/sort.test.ts`, `components/SortSelect.tsx`, `components/components.test.tsx` (4.3, 7.2). `npx vitest run --project web apps/web/src/components apps/web/src/lib`.
7. **Web Lịch họp** — `meetings.view.ts`, `MeetingsPage.tsx`, `MeetingsContent.tsx`, `meetings.view.test.ts` (4.4, 7.2).
8. **Web Agent & phase** — `agents.view.ts`, `AgentsContent.tsx`, `agents.view.test.ts` (4.5).
9. **Web Grade** — `grade.view.ts`, `GradeDetailSection.tsx`, `grade.view.test.ts` (4.6).
10. **Web Việc cá nhân** — `tasks.view.ts`, `TasksContent.tsx`, `tasks.view.test.ts` (4.7). Sau bước này: `npm test`, `npm run typecheck`.
11. **E2E** — `e2e/meetings.spec.ts`, `agents.spec.ts`, `grade.spec.ts`, `tasks.spec.ts` (7.3). `npm run build` rồi `npm run test:e2e`; xem `test-results/meetings-demo.png`, `tasks-demo.png`, `agents-demo.png` để chắc ô "Sắp xếp" nằm gọn trong hàng lọc (cả theme Chibi qua `chibi-*.png`).
12. **Spec** (không chạy prettier cho `spec/`, `tasks/`, `design/`: đã bị bỏ qua):
    - `spec/SPEC-meetings.md`: dòng "Màn hình" thêm "sắp xếp "Sớm → muộn" (mặc định) / "Muộn → sớm", danh sách mở ở trang bắt đầu từ hôm nay (trang đầu có thể ngắn hơn 8 dòng), đổi lọc hay sắp xếp thì về trang đó"; API thành `GET /api/meetings?filter&q&from&to&sort&page&size` kèm câu "không có `page` thì trả trang bắt đầu từ hôm nay; kết quả có `pages`, `start`"; thêm quyết định "**Thứ tự danh sách (KAN-25, 01/12/2026)**: kỳ có cả các buổi tương lai của họp lặp lại, nên mặc định sớm → muộn và neo ở hôm nay".
    - `spec/SPEC-agent-runs.md` dòng 17: "Tìm kiếm, lọc ngày, khoảng nhanh, sắp xếp ("Mới nhất trước" mặc định / "Cũ nhất trước") và phân trang làm ở trình duyệt".
    - `spec/SPEC-grade.md`, mục Quyết định: thêm "**Danh sách 1on1:** 2 buổi một trang, lọc ngày, sắp xếp "Mới nhất trước" (mặc định) / "Cũ nhất trước"; chấm sáng luôn ở buổi mới nhất; lưu buổi mới thì mở trang có buổi đó".
    - `spec/SPEC-tasks-plan.md`: dòng 7 "Mỗi group 4 task một trang; ô "Sắp xếp" chung: "Cần làm trước" (mặc định: chưa xong theo hạn gần nhất, không hạn sau, đã xong cuối) / "Thứ tự thêm"; group mở ở trang có task đang chọn"; dòng 14 thêm "sắp xếp "Mới nhất trước" (mặc định) / "Cũ nhất trước"; tạo phiên bản hay áp dụng đề xuất thì mở trang có mục mới nhất"; dòng 44 "Xóa, đổi tên, kéo thả sắp xếp lại group và task bằng tay: design không có".
    - `spec/capability-map.md`, bảng "Điểm lệch so với design": thêm dòng `| Danh sách phân trang không có ô sắp xếp; Lịch họp xếp muộn → sớm và mở ở trang 1 | Không phải điểm lệch: design đã sửa trước (Meetings, Agents, Grade, Tasks `.dc.html`): ô "Sắp xếp" ở 6 danh sách, Lịch họp mặc định "Sớm → muộn" và mở ở trang bắt đầu từ hôm nay, task "Cần làm trước" | Bạn yêu cầu (KAN-25, 01/12/2026) |`.
13. **Definition of done** — chạy đủ và sạch: `npm test`, `npm run typecheck`, `npm run lint` (sửa định dạng bằng `npx prettier --write .`, rồi đọc lại file trước khi sửa tiếp), `npm run build`, `npm run test:e2e`. Không commit trong bước này nếu chưa được yêu cầu.

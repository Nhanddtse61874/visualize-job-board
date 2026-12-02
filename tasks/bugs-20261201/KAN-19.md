# KAN-19 — Cài đặt: hộp thoại "Đổi thư mục" bị che, bấm nhiều lần làm treo dashboard

Lời người dùng: "Hộp thoại "đổi thư mục" bị che, không thấy bấm nhiều lần treo dashboard -> cần chuyển sang xài popup trực tiếp của trình duyệt"

Kế hoạch này đủ để làm theo từng bước mà không cần đọc lại cuộc điều tra. Đường dẫn file tính từ gốc repo. Số dòng là của commit `260978d`.

---

## 1. Hiện trạng và nguyên nhân gốc

### 1.1 Luồng hiện tại

1. Ở "Lưu trữ local" (4 dòng), ở mỗi ô "Log …" (trên trang và trong popup module) và ở "+ Thêm team" (popup "Agent & phase"), nút gọi `actions.changeFolder(target)` hoặc `actions.addTeam()`:
   - `apps/web/src/pages/settings/SettingsContent.tsx:288-296` (nút "Đổi thư mục" của "Lưu trữ local")
   - `apps/web/src/pages/settings/SettingsBlocks.tsx:200-208` (nút "Đổi thư mục" của ô log)
   - `apps/web/src/pages/settings/SettingsBlocks.tsx:250-258` (nút "+ Thêm team")
2. `apps/web/src/pages/settings/SettingsPage.tsx:69-75` gửi `POST /api/storage/change-folder { target }` hoặc `POST /api/teams`:
   - Không có trạng thái "đang chờ". Nút vẫn bấm được trong lúc request trước chưa xong.
   - Lỗi bị nuốt bởi `.catch(() => undefined)`.
3. Route `apps/server/src/modules/storage/storage.routes.ts:18-21` và `apps/server/src/modules/teams/teams.routes.ts:15` `await` service.
4. Service `await this.system.pickFolder(...)`:
   - `apps/server/src/modules/storage/storage.service.ts:144`
   - `apps/server/src/modules/teams/teams.service.ts:112`
5. `WindowsSystemBridge.pickFolder` (`apps/server/src/system/system.ts:34-43`) chạy `powershell.exe -STA` với `System.Windows.Forms.FolderBrowserDialog`:
   - Script ở `system.ts:16-26`.
   - `execFileAsync` không có `timeout`.
   - Request HTTP chỉ trả lời khi hộp thoại đóng.
6. `app.ts:266-270` dùng `WindowsSystemBridge` khi `external`, tức là khi chạy thật.

### 1.2 Triệu chứng 1: hộp thoại bị che, không thấy

Nguyên nhân chính là quy tắc foreground của Windows (`SetForegroundWindow`). Một tiến trình chỉ được đưa cửa sổ lên trước khi nó là tiến trình đang foreground, hoặc được tiến trình foreground khởi động.

- Hộp thoại thuộc `powershell.exe`. Tiến trình này do `node.exe` khởi động, mà `node.exe` là server chạy nền trong một terminal (`npm start`, `scripts/dev.mjs`).
- Lúc bấm, trình duyệt đang foreground. Windows không cho hộp thoại lên trước, nên nó mở phía sau cửa sổ trình duyệt.

Các mẹo trong `system.ts:16-26` không cứu được:

- Owner `TopMost` có `Opacity = 0` và `ShowInTaskbar = $false`. Hộp thoại thuộc owner vô hình này, nên **không có nút trên taskbar** và không nhấp nháy. Người dùng chỉ tìm được nó bằng Alt+Tab.
- `windowsHide: true` (`system.ts:39`) khiến Node truyền `SW_HIDE` qua `STARTUPINFO`. Windows áp `SW_HIDE` cho lần `ShowWindow` đầu tiên của tiến trình, tức `$owner.Show()`, nên owner bị ẩn. Theo tài liệu `ShowWindow`, rất có thể điều này làm mẹo TopMost mất tác dụng.

Hai điểm trên suy ra từ cơ chế Windows, chưa tái hiện được: test luôn dùng `SystemBridge` giả.

### 1.3 Triệu chứng 2: bấm nhiều lần thì dashboard treo

Chuỗi nguyên nhân:

1. Mỗi lần bấm tạo một `POST` mới, một `powershell.exe` mới và một hộp thoại ẩn mới (`SettingsPage.tsx:69-75`, không có cờ đang chờ).
2. Mỗi request treo vô thời hạn: hộp thoại không ai thấy nên không đóng, và `execFileAsync` không có timeout (`system.ts:36-40`).
3. Chrome/Edge chỉ mở **tối đa 6 kết nối HTTP/1.1 đồng thời cho mỗi host** (`127.0.0.1:4000`, hoặc `:5173` khi chạy dev). Sau khoảng 6 lần bấm, mọi `fetch` khác của dashboard xếp hàng sau các request treo:
   - `useResource`, `api.*` của mọi màn hình.
   - `apps/web/src/lib/api.ts:13-18` và `apps/web/src/lib/use-resource.ts:24-35` không có `AbortSignal`, nên chuyển trang trong SPA cũng không giải phóng kết nối.
   - Kết quả: dashboard "treo". Event loop của server không bị chặn: một trình duyệt khác vẫn gọi được `/api/health`. Đây là tắc kết nối ở phía trình duyệt.
4. Hậu quả phụ: nếu người dùng tìm ra và chọn trong từng hộp thoại ẩn, các yêu cầu `changeFolder` chạy lần lượt với những thư mục khác nhau. Dữ liệu bị chuyển nhiều lần, team bị thêm trùng.
5. Lỗi nghiệp vụ không hiện ra:
   - `StorageError` 400, ví dụ "Thư mục mới không được nằm trong thư mục cũ…" hay "Thư mục đã có sẵn một file data.db" (`storage.service.ts:171,181`).
   - Các lỗi này bị nuốt ở `SettingsPage.tsx:73`.

### 1.4 Ràng buộc: trình duyệt không cho đường dẫn tuyệt đối

Server cần đường dẫn tuyệt đối để:

- chuyển database (`VACUUM INTO`, `location.json`) và logs/exports;
- quét plugin;
- mở terminal trong thư mục plugin.

Trình duyệt không cung cấp được đường dẫn này:

- `showDirectoryPicker()` chỉ trả `FileSystemDirectoryHandle` có `name`.
- `<input webkitdirectory>` chỉ trả đường dẫn tương đối và phải liệt kê, tải lên cả cây file.

---

## 2. Quyết định

| # | Quyết định | Lý do |
|---|---|---|
| D1 | "Popup trực tiếp của trình duyệt" là **popup "Chọn thư mục" vẽ trong trang**, cùng ngôn ngữ với popup "Cài đặt module". Server trả danh sách thư mục con qua `GET /api/folders`. | Popup nằm trong trang nên luôn thấy được. Đây là cách duy nhất vừa ở trong trình duyệt vừa cho server một đường dẫn tuyệt đối. |
| D2 | Bỏ hẳn `SystemBridge.pickFolder` và script PowerShell. | Giữ lại ở bất kỳ đâu là giữ nguyên lỗi. Không còn ai gọi nó. |
| D3 | Popup có: ô đường dẫn (gõ hoặc dán rồi bấm "Mở" hay Enter), nút "Lên thư mục cha", hàng gốc (`~/` và từng ổ đĩa), danh sách thư mục con, ô "Tên thư mục mới" với nút "+ Tạo thư mục", nút "Huỷ" và "Chọn thư mục này". | Giữ đủ những gì hộp thoại Windows có, kể cả `ShowNewFolderButton = $true`. Dán đường dẫn từ Explorer là cách nhanh nhất. |
| D4 | Đường dẫn trong API là **dạng hiển thị** như cả màn hình đang dùng: `~` là thư mục nhà, `/` là dấu phân cách, có `/` ở cuối. Server nhận cả `\`, `~`, `E:`. | Người dùng chỉ thấy một dạng đường dẫn. Client không phải ghép đường dẫn. |
| D5 | Chỉ nhận đường dẫn đầy đủ trên ổ đĩa của máy: ký tự ổ (`C:\…`), hoặc `/…` ngoài Windows. Từ chối đường dẫn tương đối, UNC (`\\server\share`, `//…`), thiết bị (`\\?\…`) và ký tự NUL. | Tránh đọc nhầm theo thư mục chạy server. Tránh treo lâu, hoặc gửi thông tin đăng nhập Windows tới máy khác. Ổ mạng đã map (`Z:`) vẫn dùng được. |
| D6 | Danh sách chỉ có **tên thư mục con**, không bao giờ có file. Thư mục ẩn (`.claude`) vẫn hiện. | Đủ để chọn và lộ ít nhất. Plugin AIDD nằm trong `~/.claude/plugins`. |
| D7 | `change-folder` và `POST /api/teams` nhận `folder` từ trình duyệt. Server chuẩn hoá đường dẫn và yêu cầu thư mục phải có thật (404 nếu không). | Thay quyết định cũ "không nhận đường dẫn từ trình duyệt" trong `spec/SPEC-settings.md:32`. Lý do cũ (trình duyệt không lấy được đường dẫn) không còn đúng: người dùng chọn đường dẫn trong popup. Mức tin cậy giữ nguyên nhờ guard local-only (Origin/Host, xem §4.5). |
| D8 | Mọi thao tác đĩa của popup đều bất đồng bộ và có hạn chờ: đọc hoặc tạo thư mục 5 giây, dò mỗi ổ 0,8 giây. | Ổ mạng mất kết nối không làm treo server, và không request nào giữ kết nối lâu. |
| D9 | Danh sách gốc (`~/` và các ổ) là một endpoint riêng `GET /api/folders/roots`, gọi một lần khi mở popup. | Không phải dò lại ổ mỗi lần đi vào thư mục, nên không cần cache. |
| D10 | Trong popup: khi đang đọc thì nút điều hướng bị khoá và chỉ request mới nhất được hiển thị. Khi đang lưu thì "Chọn thư mục này" bị khoá và hiện "Đang lưu…"; "Huỷ", "Đóng" và Esc bị bỏ qua. Lỗi của server hiện trong popup (`role="alert"`) và popup vẫn mở. | Mỗi lần bấm chỉ có tối đa một request. Lỗi không còn bị nuốt. |
| D11 | Popup nằm trên popup module (`z-index: 70`). Esc chỉ đóng popup chọn thư mục: listener đặt trên `window` ở pha capture và gọi `stopPropagation()`. | "+ Thêm team" và "Đổi thư mục" của log nằm trong popup module. |
| D12 | Chế độ demo dùng cây thư mục mẫu của design (`folders.demo.ts`), không đọc đĩa. "+ Tạo thư mục" không làm gì và trả lại thư mục đang mở. "Chọn thư mục này" vẫn không làm gì như trước. | Khớp quy tắc demo: không ghi đĩa, hiện đúng mẫu của design, ảnh chụp e2e ổn định. |
| D13 | Không giới hạn số thư mục trả về, không theo junction hay symlink (chỉ lấy `Dirent.isDirectory()`). | Đơn giản (YAGNI). Junction của Windows thường bị từ chối quyền. Vẫn gõ được đường dẫn để mở. |
| D14 | Kiểm tra "cùng thư mục" bằng `path.relative(...) === ''`: không phân biệt hoa thường trên Windows, bỏ qua `\` ở cuối. | Đường dẫn giờ có thể do người dùng gõ. Cách so `===` cũ sẽ báo nhầm "nằm trong thư mục cũ" khi khác hoa thường. |
| D15 | Không thêm realtime event cho `/api/folders`. | Thư mục trên đĩa không phải tài nguyên của dashboard. `storage.changed` và `teams.changed` vẫn được phát như cũ sau khi chọn. |

---

## 3. Thay đổi design: `design/prototype/Settings.dc.html`

Sửa prototype trước, sau đó mới port sang `apps/web`. Prototype là bản sao của canvas: sau khi merge, người dùng cần chép thay đổi này lên canvas (xem §9).

### 3.1 Nối các nút có sẵn

Prototype hiện chưa nối các nút này; app đã nối từ trước.

- Dòng 195, nút "Đổi thư mục" của `sg`: thêm `onClick="{{sg.changeFolder}}"` ngay sau `type="button"`.
- Dòng 240 và 460, nút "Đổi thư mục" của `lc`: thêm `onClick="{{lc.changeFolder}}"`.
- Dòng 394, nút "+ Thêm team": thêm `onClick="{{addTeam}}"`.

### 3.2 Markup popup mới

Chèn giữa dòng 481 (`</sc-if>` đóng popup module) và dòng 483 (`</div>` đóng khung ngoài).

Đầu, chân và nút đóng chép nguyên từ popup module (dòng 317-327 và 474-477). Chỉ khác `z-index: 70`, `max-width: 640px` và các id `pick-title`.

```html
<sc-if value="{{hasPick}}" hint-placeholder-val="{{false}}">
<div style="position: absolute; inset: 0; z-index: 70; background: rgba(6,7,10,0.72); display: flex; justify-content: center; align-items: flex-start; padding: 84px 16px 40px; box-sizing: border-box">
<div role="dialog" aria-modal="true" aria-labelledby="pick-title" style="width: 100%; max-width: 640px; background: #12141A; border: 1px solid #262A33; border-radius: 16px; box-shadow: 0 24px 80px rgba(0,0,0,0.55); display: flex; flex-direction: column; overflow: hidden">

<div style="display: flex; align-items: flex-start; gap: 14px; padding: 20px 22px; border-bottom: 1px solid #232731">
<span style="{{pick.avatarStyle}}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{{pick.icon}}"></path></svg></span>
<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">
<span style="font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #8A93A2">Chọn thư mục</span>
<h2 id="pick-title" style="margin: 0; font-size: 20px; font-weight: 700">{{pick.name}}</h2>
<p style="margin: 0; font-size: 13px; line-height: 1.5; color: #A0A8B6">{{pick.note}}</p>
</div>
<button type="button" aria-label="Đóng" onClick="{{closePick}}" style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex-shrink: 0; border-radius: 8px; border: 1px solid #262A33; background: #0D0F13; color: #A0A8B6; cursor: pointer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"></path></svg></button>
</div>

<div style="display: flex; flex-direction: column; gap: 12px; padding: 18px 22px 22px">

<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
<button type="button" aria-label="Lên thư mục cha" onClick="{{pick.up}}" style="{{pick.upStyle}}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5 M5 12l7-7 7 7"></path></svg></button>
<input type="text" value="{{pick.draft}}" onChange="{{pick.onDraft}}" onKeyDown="{{pick.onDraftKey}}" aria-label="Đường dẫn thư mục" spellcheck="false" style="flex: 1 1 260px; min-width: 0; height: 40px; padding: 0 12px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font-family: 'JetBrains Mono', monospace; font-size: 12px; box-sizing: border-box">
<button type="button" onClick="{{pick.openDraft}}" style="height: 40px; padding: 0 14px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer">Mở</button>
</div>

<div role="group" aria-label="Ổ đĩa" style="display: flex; flex-wrap: wrap; gap: 6px">
<sc-for list="{{pick.roots}}" as="rt" hint-placeholder-count="3">
<button type="button" aria-pressed="{{rt.pressed}}" onClick="{{rt.open}}" style="{{rt.style}}">{{rt.label}}</button>
</sc-for>
</div>

<div role="group" aria-label="Thư mục con" style="max-height: 320px; overflow-y: auto; border: 1px solid #262A33; border-radius: 12px; background: #0D0F13">
<sc-if value="{{pick.loading}}" hint-placeholder-val="{{false}}"><div role="status" style="padding: 14px; font-size: 12px; color: #8A93A2">Đang đọc thư mục…</div></sc-if>
<sc-if value="{{pick.empty}}" hint-placeholder-val="{{false}}"><div style="padding: 14px; font-size: 12px; color: #8A93A2">Không có thư mục con</div></sc-if>
<sc-for list="{{pick.folders}}" as="fd" hint-placeholder-count="6">
<button type="button" onClick="{{fd.open}}" style="display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 0 14px; background: none; border: 0; border-bottom: 1px solid #232731; color: #E7E9EE; font: inherit; font-size: 13px; text-align: left; cursor: pointer">
<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink: 0; color: #F2B33D"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
<span style="flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{{fd.name}}</span>
<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink: 0; color: #6B7385"><path d="M9 18l6-6-6-6"></path></svg>
</button>
</sc-for>
</div>

<div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
<input type="text" value="{{pick.newName}}" onChange="{{pick.onNewName}}" onKeyDown="{{pick.onNewNameKey}}" aria-label="Tên thư mục mới" placeholder="Tên thư mục mới" style="flex: 1 1 200px; min-width: 0; height: 40px; padding: 0 12px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box">
<button type="button" onClick="{{pick.create}}" style="{{pick.createStyle}}">+ Tạo thư mục</button>
</div>

<sc-if value="{{pick.hasError}}" hint-placeholder-val="{{false}}"><p role="alert" style="margin: 0; font-size: 12px; line-height: 1.5; color: #FF8F8F">{{pick.error}}</p></sc-if>

</div>

<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 22px; border-top: 1px solid #232731; background: #0D0F13">
<span style="flex: 1 1 220px; min-width: 0; font-size: 12px; color: #A0A8B6; overflow-wrap: anywhere">Chọn: <span style="font-family: 'JetBrains Mono', monospace; color: #9CC2FF">{{pick.path}}</span></span>
<div style="display: flex; flex-wrap: wrap; gap: 8px">
<button type="button" onClick="{{closePick}}" style="display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #262A33; background: #12141A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer">Huỷ</button>
<button type="button" onClick="{{pick.choose}}" style="{{pick.chooseStyle}}">{{pick.chooseLabel}}</button>
</div>
</div>

</div>
</div>
</sc-if>
```

### 3.3 `data-props` (dòng 485)

Thêm vào JSON hai prop cho canvas xem trước popup và trạng thái lỗi:

`"pick":{"editor":"enum","options":["","logs","team"],"default":""},"pickError":{"editor":"text","default":""}`

### 3.4 `constructor`

Thêm vào `this.state` (dòng 492-503):

```js
      pick: props.pick ? { target: props.pick, path: props.pick === 'team' ? '~/.claude/plugins/' : '~/dev-cockpit/logs/', draft: props.pick === 'team' ? '~/.claude/plugins/' : '~/dev-cockpit/logs/' } : null,
      pickName: '',
      pickError: props.pickError || '',
      made: {},
```

### 3.5 `renderVals()`

**(a) Mảng `storage` (dòng 571-576).** Mỗi phần tử thêm `id` (`'database'`, `'logs'`, `'exports'`, `'workspace'`, theo thứ tự hiện có). Trong `.map`, thêm `changeFolder: openPick(s.id)` vào `Object.assign`.

**(b) `logCfg` (dòng 593).** Thêm `changeFolder: openPick('log:' + id),` vào object trả về.

**(c) Khối mới**, ngay sau `function logCfg(id) {…}` (sau dòng 601). Hàm khai báo bằng `function` nên được hoist; `storage` ở phía trên dùng được.

```js
    /* "Chọn thư mục": the in-page folder picker of "Đổi thư mục" and "+ Thêm team". Sample folders of the design. */
    var FOLDERS = {
      '~/': ['.claude', 'dev-cockpit', 'Documents', 'Downloads'],
      '~/.claude/': ['plugins', 'projects'],
      '~/.claude/plugins/': ['aidd-game', 'aidd-platform'],
      '~/dev-cockpit/': ['exports', 'logs'],
      '~/dev-cockpit/logs/': ['1on1', 'agent', 'grade', 'inbox', 'meeting', 'note', 'plan', 'sharing', 'tool'],
      'C:/': ['Program Files', 'Users', 'Windows'],
      'E:/': ['work'],
      'E:/work/': ['gameboard-api', 'gameboard-web', 'platform-infra']
    };
    var ROOTS = ['~/', 'C:/', 'E:/'];
    var MOVE_NOTE = 'File trong thư mục cũ được chuyển sang đây, không ghi đè file đã có.';
    var PICK = {
      database: ['Cơ sở dữ liệu', 'File data.db được chép sang thư mục này và dùng tiếp ngay.', '~/dev-cockpit/'],
      logs: ['Thư mục logs', MOVE_NOTE, '~/dev-cockpit/logs/'],
      exports: ['Thư mục xuất file', MOVE_NOTE, '~/dev-cockpit/exports/'],
      workspace: ['Workspace AIDD', 'Dashboard đọc các repo trong thư mục này, hoặc chính thư mục nếu nó là một repo.', 'E:/work/'],
      team: ['Plugin AIDD của team', 'Chọn thư mục gốc của plugin, nơi có thư mục agents/.', '~/.claude/plugins/']
    };
    var ROOT_BTN = 'min-height:32px;padding:0 12px;border-radius:8px;font:inherit;font-family:JetBrains Mono,monospace;font-size:12px;font-weight:600;cursor:pointer;';
    var DIM = ';opacity:0.5;cursor:default';
    function pickMeta(target) { if (PICK[target]) return PICK[target]; var l = LOGS[target.slice(4)]; return ['Log ' + l[0], MOVE_NOTE, '~/dev-cockpit/' + l[2]]; }
    function childrenOf(p) { return (FOLDERS[p] || []).concat(st.made[p] || []); }
    function parentOf(p) { return ROOTS.indexOf(p) >= 0 ? null : p.replace(/[^\/]+\/$/, ''); }
    function knownFolder(p) { if (FOLDERS[p] || ROOTS.indexOf(p) >= 0) return true; var up = parentOf(p); return !!up && childrenOf(up).indexOf(p.slice(up.length, -1)) >= 0; }
    function goTo(p) { self.setState({ pick: Object.assign({}, self.state.pick, { path: p, draft: p }), pickError: '' }); }
    function openPick(target) { return function () { var start = pickMeta(target)[2]; self.setState({ pick: { target: target, path: start, draft: start }, pickName: '', pickError: '' }); }; }
    var pk = {};
    var ps = st.pick;
    if (ps) {
      var pmeta = pickMeta(ps.target);
      var kids = childrenOf(ps.path);
      var pUp = parentOf(ps.path);
      var canCreate = st.pickName.trim() !== '';
      var openDraft = function () {
        var d = self.state.pick.draft.trim().replace(/\\/g, '/');
        if (d && d.slice(-1) !== '/') d += '/';
        if (knownFolder(d)) goTo(d); else self.setState({ pickError: 'Không tìm thấy thư mục' });
      };
      var createFolder = function () {
        var n = self.state.pickName.trim();
        if (!n) return;
        var made = Object.assign({}, self.state.made);
        made[ps.path] = (made[ps.path] || []).concat([n]);
        var np = ps.path + n + '/';
        self.setState({ made: made, pickName: '', pick: Object.assign({}, self.state.pick, { path: np, draft: np }), pickError: '' });
      };
      pk = {
        name: pmeta[0], note: pmeta[1], icon: I.folder, avatarStyle: avatar('#F2B33D'),
        path: ps.path, draft: ps.draft,
        onDraft: function (e) { self.setState({ pick: Object.assign({}, self.state.pick, { draft: e.target.value }) }); },
        onDraftKey: function (e) { if (e.key === 'Enter') openDraft(); },
        openDraft: openDraft,
        up: function () { if (pUp) goTo(pUp); },
        upStyle: 'display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;flex-shrink:0;box-sizing:border-box;border-radius:8px;background:#262B36;border:1px solid #343A47;color:#E7E9EE;cursor:pointer' + (pUp ? '' : DIM),
        roots: ROOTS.map(function (r) { var on = ps.path.indexOf(r) === 0; return { label: r, pressed: on ? 'true' : 'false', open: function () { goTo(r); },
          style: ROOT_BTN + (on ? 'background:rgba(91,155,255,0.16);color:#7FB2FF;border:1px solid rgba(91,155,255,0.45)' : 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A') }; }),
        folders: kids.map(function (n) { return { name: n, open: function () { goTo(ps.path + n + '/'); } }; }),
        loading: false, empty: kids.length === 0,
        newName: st.pickName,
        onNewName: function (e) { self.setState({ pickName: e.target.value }); },
        onNewNameKey: function (e) { if (e.key === 'Enter') createFolder(); },
        create: createFolder,
        createStyle: 'height:40px;padding:0 12px;border-radius:9px;background:transparent;border:1px dashed #4A5160;color:#C9CED8;font:inherit;font-size:12px;cursor:pointer' + (canCreate ? '' : DIM),
        hasError: !!st.pickError, error: st.pickError,
        choose: function () { self.setState({ pick: null, pickError: '' }); },
        chooseLabel: 'Chọn thư mục này',
        chooseStyle: 'display:inline-flex;align-items:center;min-height:40px;padding:0 20px;border-radius:8px;border:none;background:#5B9BFF;color:#0E1014;font:inherit;font-size:13px;font-weight:800;cursor:pointer'
      };
    }
```

`avatar` (dòng 668) được khai báo sau khối này bằng `function`, nên vẫn dùng được nhờ hoist.

**(d) `return`** (dòng 718-732). Thêm:

```js
      addTeam: openPick('team'),
      hasPick: !!ps, pick: pk, closePick: function () { self.setState({ pick: null, pickError: '' }); },
```

**Cách kiểm tra:** prototype không mở được trong trình duyệt (thiếu `support.js`).

- Kiểm `data-props` bằng `node -e`: đọc file, lấy giá trị thuộc tính `data-props` bằng regex rồi `JSON.parse`.
- Kiểm script bằng `node --check`: chép nội dung `<script type="text/x-dc">` ra một file `.js` trong scratchpad, thêm `class DCLogic {}` lên đầu.

---

## 4. Thay đổi server / shared / web

### 4.1 Shared: `packages/shared/src/folders.ts` (mới)

```ts
import { z } from 'zod';

/** A folder as the in-page folder picker shows it. Paths are display strings: home as `~`, separators `/`, ending in `/`. */
export interface FolderEntry {
  name: string;
  path: string;
}

/** One folder opened in the picker ("Chọn thư mục"). */
export interface FolderListing {
  /** e.g. `~/dev-cockpit/logs/`, `E:/work/`. */
  path: string;
  /** The folder above; null at the root of a drive. */
  parent: string | null;
  /** Subfolders only, never files, sorted by name. */
  folders: FolderEntry[];
}

/** A folder sent by the picker: a display path (`~/…`) or a full path with `/` or `\`. */
export const folderPathSchema = z.string().trim().min(1).max(1024);

export const createFolderSchema = z.strictObject({
  parent: folderPathSchema,
  name: z.string().trim().min(1).max(255),
});
```

Thêm `export * from './folders.js';` vào `packages/shared/src/index.ts`, đặt theo thứ tự chữ cái sau `events.js`.

### 4.2 Server: helper đường dẫn `apps/server/src/storage/folder-path.ts` (mới)

```ts
import { statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** A folder the user asked for cannot be used. 404 when it does not exist, 400 otherwise. */
export class FolderError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 = 400,
  ) {
    super(message);
  }
}

/**
 * Turns what the folder picker sends into an absolute path: a display path (`~` for home), or a full
 * path with `/` or `\`. Only folders on this machine's drives: relative, UNC (`\\server`) and device
 * (`\\?\`) paths are refused, so nothing is read relative to the server's working folder and no
 * Windows credentials are sent to another machine.
 */
export function resolveFolderInput(input: string): string {
  const text = input.trim();
  if (!text || text.includes('\0')) throw new FolderError('Đường dẫn không hợp lệ');
  const expanded = text === '~' || /^~[\\/]/.test(text) ? path.join(os.homedir(), text.slice(1)) : text;
  if (/^[\\/]{2}/.test(expanded)) throw new FolderError('Chỉ chọn được thư mục trên ổ đĩa của máy này');
  if (process.platform === 'win32') {
    const rooted = /^[A-Za-z]:$/.test(expanded) ? `${expanded}\\` : expanded;
    if (!/^[A-Za-z]:[\\/]/.test(rooted)) throw new FolderError('Cần đường dẫn đầy đủ, ví dụ E:/work hoặc ~/work');
    const resolved = path.resolve(rooted);
    // "e:\work" and "E:\work" are the same folder; one spelling keeps display paths and roots in step.
    return resolved.charAt(0).toUpperCase() + resolved.slice(1);
  }
  if (!expanded.startsWith('/')) throw new FolderError('Cần đường dẫn đầy đủ, ví dụ E:/work hoặc ~/work');
  return path.resolve(expanded);
}

/** The folder must exist; a missing path or a file answers 404. */
export function requireDirectory(dir: string): void {
  let isDirectory = false;
  try {
    isDirectory = statSync(dir).isDirectory();
  } catch {
    // missing or unreadable
  }
  if (!isDirectory) throw new FolderError('Không tìm thấy thư mục', 404);
}
```

Thêm vào `apps/server/src/storage/display.ts`:

```ts
/** True when both paths name the same folder (on Windows regardless of case and a trailing separator). */
export function isSameFolder(a: string, b: string): boolean {
  return path.relative(path.resolve(a), path.resolve(b)) === '';
}
```

Đã kiểm trên máy này (Node 24.14, Windows 11):

- `path.relative` trên win32 không phân biệt hoa thường.
- `path.resolve('e:/work/')` trả `e:\work` (vẫn chữ thường), nên cần dòng viết hoa ký tự ổ.

### 4.3 Server: module `apps/server/src/modules/folders/` (mới)

**`folders.service.ts`**

```ts
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FolderListing } from '@dev-cockpit/shared';
import { toDisplayPath } from '../../storage/display.js';
import { FolderError, resolveFolderInput } from '../../storage/folder-path.js';

/** What the in-page folder picker reads ("Chọn thư mục"). Demo mode uses the design's sample folders instead. */
export interface FolderBrowser {
  /** `~/` first, then each drive (`C:/`) on Windows, or `/`. */
  roots(): Promise<string[]>;
  /** The subfolders of a folder; the default folder when `input` is missing. */
  list(input?: string): Promise<FolderListing>;
  /** Creates one subfolder and opens it. */
  create(parent: string, name: string): Promise<FolderListing>;
}

const READ_TIMEOUT_MS = 5000;
const DRIVE_TIMEOUT_MS = 800;
// A: and B: are skipped: probing a floppy drive is slow.
const DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ';
const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true }).compare;

/** Stops waiting after `ms`. The file system call itself keeps running; only the request is answered. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new FolderError('Thư mục không phản hồi')), ms);
    timer.unref();
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Names Windows refuses or that would leave the folder. */
export function isValidFolderName(name: string): boolean {
  if (name.length === 0 || name.length > 255) return false;
  if (/[<>:"/\\|?*]/.test(name) || [...name].some((char) => char.charCodeAt(0) < 32)) return false;
  if (/[. ]$/.test(name)) return false; // also ".", ".."
  return !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(name);
}

function readError(error: unknown): FolderError {
  if (error instanceof FolderError) return error;
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'ENOENT') return new FolderError('Không tìm thấy thư mục', 404);
  if (code === 'ENOTDIR') return new FolderError('Đây không phải thư mục');
  if (code === 'EACCES' || code === 'EPERM') return new FolderError('Không có quyền mở thư mục này');
  return new FolderError('Không mở được thư mục này');
}

/** Reads the folders of this machine. Only names of folders leave the server, never files. */
export class DiskFolderBrowser implements FolderBrowser {
  constructor(private readonly options: { defaultDir: string }) {}

  async roots(): Promise<string[]> {
    if (process.platform !== 'win32') return ['~/', '/'];
    const drives = await Promise.all(
      [...DRIVE_LETTERS].map(async (letter) => {
        try {
          // A disconnected network drive can take seconds to fail; it is left out instead.
          const info = await withTimeout(stat(`${letter}:\\`), DRIVE_TIMEOUT_MS);
          return info.isDirectory() ? `${letter}:/` : null;
        } catch {
          return null;
        }
      }),
    );
    return ['~/', ...drives.filter((drive): drive is string => drive !== null)];
  }

  async list(input?: string): Promise<FolderListing> {
    const dir = input === undefined ? path.resolve(this.options.defaultDir) : resolveFolderInput(input);
    let names: string[];
    try {
      const entries = await withTimeout(readdir(dir, { withFileTypes: true }), READ_TIMEOUT_MS);
      names = entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort(byName);
    } catch (error) {
      throw readError(error);
    }
    const parent = path.dirname(dir);
    return {
      path: toDisplayPath(dir, { directory: true }),
      parent: parent === dir ? null : toDisplayPath(parent, { directory: true }),
      folders: names.map((name) => ({ name, path: toDisplayPath(path.join(dir, name), { directory: true }) })),
    };
  }

  async create(parentInput: string, name: string): Promise<FolderListing> {
    const parent = resolveFolderInput(parentInput);
    const trimmed = name.trim();
    if (!isValidFolderName(trimmed)) throw new FolderError('Tên thư mục không hợp lệ');
    const target = path.join(parent, trimmed);
    try {
      await withTimeout(mkdir(target), READ_TIMEOUT_MS);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'EEXIST') throw new FolderError('Đã có thư mục tên này');
      if (code === 'EACCES' || code === 'EPERM') throw new FolderError('Không có quyền tạo thư mục ở đây');
      throw readError(error);
    }
    return this.list(target);
  }
}
```

Mã lỗi đã kiểm trên máy này:

- `readdir` trên một file → `ENOTDIR`; trên thư mục không tồn tại → `ENOENT`.
- `mkdir` khi thư mục cha không có → `ENOENT`; khi đã có → `EEXIST`.
- `mkdir('con')` **thành công** trên Node 24 (đi qua `\\?\`) và tạo ra thư mục Explorer không xử lý được, vì vậy phải từ chối tên dành riêng.

**`folders.demo.ts`**

```ts
import type { FolderListing } from '@dev-cockpit/shared';
import { FolderError } from '../../storage/folder-path.js';
import type { FolderBrowser } from './folders.service.js';

/** "Chọn thư mục" exactly as drawn in design/prototype/Settings.dc.html. */
export const DEMO_FOLDER_ROOTS = ['~/', 'C:/', 'E:/'];
export const DEMO_FOLDERS: Record<string, string[]> = {
  /* same 8 entries as FOLDERS in the prototype (§3.5 c), same order */
};

const asFolder = (input: string): string => {
  const slashed = input.trim().replaceAll('\\', '/');
  return slashed.endsWith('/') ? slashed : `${slashed}/`;
};
const parentOf = (folder: string): string | null =>
  DEMO_FOLDER_ROOTS.includes(folder) ? null : folder.replace(/[^/]+\/$/, '');

/** Demo mode: the sample folders of the design; nothing is read from or written to disk. */
export class DemoFolderBrowser implements FolderBrowser {
  async roots(): Promise<string[]> {
    return DEMO_FOLDER_ROOTS;
  }

  async list(input?: string): Promise<FolderListing> {
    const folder = asFolder(input ?? '~/');
    const parent = parentOf(folder);
    const known =
      folder in DEMO_FOLDERS ||
      DEMO_FOLDER_ROOTS.includes(folder) ||
      (parent !== null && (DEMO_FOLDERS[parent] ?? []).includes(folder.slice(parent.length, -1)));
    if (!known) throw new FolderError('Không tìm thấy thư mục', 404);
    return {
      path: folder,
      parent,
      folders: (DEMO_FOLDERS[folder] ?? []).map((name) => ({ name, path: `${folder}${name}/` })),
    };
  }

  /** Like every other action of demo mode, creating a folder does nothing. */
  async create(parent: string): Promise<FolderListing> {
    return this.list(parent);
  }
}
```

**`folders.routes.ts`**

```ts
import { createFolderSchema, folderPathSchema } from '@dev-cockpit/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { FolderBrowser } from './folders.service.js';

const listQuerySchema = z.strictObject({ path: folderPathSchema.optional() });

export function registerFoldersRoutes(app: FastifyInstance, folders: FolderBrowser): void {
  app.get('/api/folders/roots', async () => folders.roots());
  app.get('/api/folders', async (request) => folders.list(listQuerySchema.parse(request.query).path));
  app.post('/api/folders', async (request) => {
    const { parent, name } = createFolderSchema.parse(request.body);
    return folders.create(parent, name);
  });
}
```

**`apps/server/src/app.ts`**

- Import `os` from `node:os`, `DemoFolderBrowser`, `DiskFolderBrowser` và `registerFoldersRoutes`.
- Sau `const teams = …` (dòng 277): `const folders = config.demo ? new DemoFolderBrowser() : new DiskFolderBrowser({ defaultDir: os.homedir() });`.
- Sau `registerTeamsRoutes(…)` (dòng 657): `registerFoldersRoutes(server, folders);`.
- `folders` **không** phải nguồn ngoài, nên được dùng cả khi offline và dưới Vitest. Test luôn truyền `path`, hoặc thử service trực tiếp với `defaultDir` tạm.

### 4.4 Server: storage, teams, system

**`apps/server/src/modules/storage/storage.service.ts`**

- Bỏ tham số `system` của constructor và import `SystemBridge`. Import `isSameFolder` (từ `display.js`), `requireDirectory` và `resolveFolderInput` (từ `folder-path.js`).
- `changeFolder` không còn `async`:

```ts
  /** Moves the target to the folder the user chose in the folder picker. */
  changeFolder(target: StorageTarget, input: string): StorageInfo {
    if (this.demoInfo) return this.demoInfo;
    const folder = resolveFolderInput(input);
    requireDirectory(folder);
    // …the five branches stay exactly as they are (lines 148-161)…
  }
```

- `moveData`: thay `if (path.resolve(from) === to) return;` bằng `if (isSameFolder(from, to)) return;`.
- `moveDatabase`: thay `if (newFile === this.db.file) return;` bằng `if (isSameFolder(folder, path.dirname(this.db.file))) return;`. Đặt dòng này trước `existsSync(newFile)`.
- Comment của class (dòng 62) giữ nguyên.

**`storage.routes.ts`**

- `const changeFolderSchema = z.strictObject({ target: targetSchema, folder: folderPathSchema });`
- Handler: `const { target, folder } = …; return storage.changeFolder(target as StorageTarget, folder);`

**`apps/server/src/modules/teams/teams.service.ts`**

`add` không còn `async`; `system` giữ lại cho `openSession`:

```ts
  /** "+ Thêm team": the plugin folder the user chose in the folder picker; the team is named after the plugin. */
  add(input: string): Team[] {
    const pluginDir = resolveFolderInput(input);
    requireDirectory(pluginDir);
    const scan = scanPlugin(pluginDir);
    // …unchanged from line 117…
  }
```

**`teams.routes.ts`**

```ts
const addSchema = z.strictObject({ folder: folderPathSchema });
app.post('/api/teams', async (request) => {
  const { folder } = addSchema.parse(request.body);
  return options.demo ? teams.list() : teams.add(folder);
});
```

**`apps/server/src/system/system.ts`**

- Xoá `pickFolder` khỏi `SystemBridge`, `PICK_FOLDER_SCRIPT` và `WindowsSystemBridge.pickFolder`.
- Comment của class thành: `/** Windows implementation: \`start\` for a new console window, explorer.exe for files. */`.
- `execFileAsync` giữ lại cho `openInBrowser`.

**`apps/server/src/app.ts`**

- Dòng 270: `: { openTerminal: async () => undefined });`.
- Dòng 276: `new StorageService(paths, db, kv, bus)`.
- Comment của `AppOptions.system` (dòng 123): `/** Replaces terminals and opening files; tests pass a fake. */`.

### 4.5 Bảo mật

- **Chỉ trong máy:** `registerLocalOnlyGuard` (`apps/server/src/security/local-only.ts`) chạy `onRequest` cho mọi route, kể cả `/api/folders*`. Nó chặn Host lạ (DNS rebinding) và Origin không phải localhost (CSRF).
  - `POST` chỉ nhận JSON. Một trang khác muốn gửi JSON sẽ phải qua preflight, mà preflight mang `Origin` lạ nên bị trả 403.
  - `GET /api/folders` không có tác dụng phụ. Một trang khác không đọc được câu trả lời: server không gửi header CORS.
- **Lối thoát thư mục (path traversal):** API không có thư mục gốc nào để thoát ra. Mọi đầu vào đi qua `resolveFolderInput`: buộc đường dẫn tuyệt đối trên ổ của máy, chuẩn hoá `..`, từ chối UNC, thiết bị và NUL. Tên thư mục mới đi qua `isValidFolderName`: không có `/`, `\`, `:`, `..`, tên dành riêng hay ký tự điều khiển. Tạo thư mục dùng `mkdir` không đệ quy, nên chỉ tạo đúng một cấp dưới thư mục đang mở.
- **Gốc được liệt kê:** thư mục nhà (`~/`) và các ổ `C:`–`Z:` đang trả lời. Đó cũng là những gì hộp thoại Windows cho xem, với quyền của người dùng đang chạy server. Chỉ tên thư mục được trả về, không có file, không có nội dung.
- **Không có bí mật trong câu trả lời:** đường dẫn hiển thị dùng `~`. Không log đường dẫn.
- Rủi ro còn lại, có sẵn trước KAN-19: guard tin mọi origin `localhost:*`, nên một trang dev khác chạy trên localhost cũng gọi được API, như với mọi route khác. Ghi ở §9, không sửa trong ticket này.

### 4.6 Web

**`apps/web/src/pages/settings/settings.view.ts`**

Thêm hàm export (cần `STORAGE_ROWS` và `LOGS` có sẵn trong file):

```ts
/** Name of a "Đổi thư mục" target, as the folder picker titles it: "Thư mục logs", "Log Họp". */
export function folderTargetName(target: StorageTarget): string {
  return target.startsWith('log:')
    ? `Log ${LOGS[target.slice('log:'.length) as LogCategoryId].name}`
    : STORAGE_ROWS[target as StorageRow['id']].name;
}
```

`SettingsActions` giữ nguyên chữ ký (`changeFolder(target)`, `addTeam()`), nên `buildStorage`, `buildLogConfig`, `SettingsBlocks.tsx`, `SettingsContent.tsx` và `ModuleSettingsDialog.tsx` **không đổi**.

**`apps/web/src/pages/settings/folder-picker.view.ts`** (mới, thuần, port từ khối `pk` của prototype)

```ts
import type { FolderListing, LogCategoryId, StorageInfo, StorageTarget } from '@dev-cockpit/shared';
import { ICONS as I } from '../../lib/icons';
import { folderTargetName, moduleAvatarStyle } from './settings.view';

export type FolderPickTarget = StorageTarget | 'team';

/** What the picker shows for a target, and where it opens. */
export interface FolderPick {
  name: string;
  note: string;
  /** Display path of the folder the data is in now; null opens the home folder. */
  start: string | null;
}

export interface FolderPickerState {
  listing: FolderListing | null;
  roots: string[];
  loading: boolean;
  submitting: boolean;
  error: string | null;
  draft: string;
  newName: string;
}

export interface FolderPickerActions {
  open(path: string): void;
  setDraft(draft: string): void;
  openDraft(): void;
  up(): void;
  setNewName(name: string): void;
  create(): void;
  choose(): void;
  close(): void;
}

const MOVE_NOTE = 'File trong thư mục cũ được chuyển sang đây, không ghi đè file đã có.';
export const PLUGINS_FOLDER = '~/.claude/plugins/';

export function folderPickOf(target: FolderPickTarget, storage: StorageInfo): FolderPick {
  if (target === 'team') {
    return { name: 'Plugin AIDD của team', note: 'Chọn thư mục gốc của plugin, nơi có thư mục agents/.', start: PLUGINS_FOLDER };
  }
  const rowPath = (id: string): string => storage.rows.find((row) => row.id === id)?.path ?? '';
  const name = folderTargetName(target);
  if (target === 'database') {
    const file = rowPath('database');
    return { name, note: 'File data.db được chép sang thư mục này và dùng tiếp ngay.', start: file.slice(0, file.lastIndexOf('/') + 1) || null };
  }
  if (target === 'workspace') {
    return {
      name,
      note: 'Dashboard đọc các repo trong thư mục này, hoặc chính thư mục nếu nó là một repo.',
      start: rowPath('workspace').split(' · ')[0] || null,
    };
  }
  if (target === 'logs' || target === 'exports') return { name, note: MOVE_NOTE, start: rowPath(target) || null };
  return { name, note: MOVE_NOTE, start: storage.logFolders[target.slice('log:'.length) as LogCategoryId] ?? null };
}

const UP =
  'display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;flex-shrink:0;box-sizing:border-box;border-radius:8px;background:#262B36;border:1px solid #343A47;color:#E7E9EE;cursor:pointer';
const ROOT_BTN =
  'min-height:32px;padding:0 12px;border-radius:8px;font:inherit;font-family:JetBrains Mono,monospace;font-size:12px;font-weight:600;cursor:pointer;';
const ROOT_ON = 'background:rgba(91,155,255,0.16);color:#7FB2FF;border:1px solid rgba(91,155,255,0.45)';
const ROOT_OFF = 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A';
const CREATE =
  'height:40px;padding:0 12px;border-radius:9px;background:transparent;border:1px dashed #4A5160;color:#C9CED8;font:inherit;font-size:12px;cursor:pointer';
const CHOOSE =
  'display:inline-flex;align-items:center;min-height:40px;padding:0 20px;border-radius:8px;border:none;background:#5B9BFF;color:#0E1014;font:inherit;font-size:13px;font-weight:800;cursor:pointer';
const DIM = ';opacity:0.5;cursor:default';

/** "Chọn thư mục", ported from the `pk` block of renderVals() in design/prototype/Settings.dc.html. */
export function buildFolderPickerView(pick: FolderPick, state: FolderPickerState, actions: FolderPickerActions) {
  const { listing } = state;
  const busy = state.loading || state.submitting;
  const path = listing?.path ?? '';
  const canUp = !busy && Boolean(listing?.parent);
  const canCreate = !busy && listing !== null && state.newName.trim() !== '';
  const canChoose = !busy && listing !== null;
  return {
    name: pick.name,
    note: pick.note,
    icon: I.folder,
    avatarStyle: moduleAvatarStyle('#F2B33D'),
    path,
    draft: state.draft,
    busy,
    submitting: state.submitting,
    setDraft: actions.setDraft,
    openDraft: actions.openDraft,
    canUp,
    up: actions.up,
    upStyle: UP + (canUp ? '' : DIM),
    roots: state.roots.map((root) => {
      const pressed = path.startsWith(root);
      return { label: root, pressed, open: () => actions.open(root), style: ROOT_BTN + (pressed ? ROOT_ON : ROOT_OFF) };
    }),
    // While a folder is being read, the old list is hidden so nothing stale can be clicked.
    folders: state.loading ? [] : (listing?.folders ?? []).map((folder) => ({ name: folder.name, open: () => actions.open(folder.path) })),
    loading: state.loading,
    empty: !state.loading && listing !== null && listing.folders.length === 0,
    newName: state.newName,
    setNewName: actions.setNewName,
    canCreate,
    create: actions.create,
    createStyle: CREATE + (canCreate ? '' : DIM),
    hasError: state.error !== null,
    error: state.error ?? '',
    canChoose,
    choose: actions.choose,
    chooseLabel: state.submitting ? 'Đang lưu…' : 'Chọn thư mục này',
    chooseStyle: CHOOSE + (canChoose ? '' : DIM),
    close: actions.close,
  };
}

export type FolderPickerView = ReturnType<typeof buildFolderPickerView>;
```

**`apps/web/src/pages/settings/FolderPickerDialog.tsx`** (mới)

Logic như dưới đây. Markup port từng dòng từ §3.2: mọi style qua `css('…')`, `class` thành `style`, `spellcheck` thành `spellCheck={false}`, sự kiện như sau:

| Phần tử | Gắn với |
|---|---|
| ô đường dẫn | `value={v.draft}`, `onChange={(e) => v.setDraft(e.target.value)}`, `onKeyDown={(e) => { if (e.key === 'Enter') v.openDraft(); }}` |
| ô tên mới | `value={v.newName}`, `onChange={(e) => v.setNewName(e.target.value)}`, `onKeyDown` Enter gọi `v.create()` |
| "Lên thư mục cha" | `disabled={!v.canUp}` |
| "Mở", nút gốc, nút thư mục | `disabled={v.busy}` |
| "+ Tạo thư mục" | `disabled={!v.canCreate}` |
| "Chọn thư mục này" | `disabled={!v.canChoose}` |
| "Huỷ", "Đóng" | `disabled={v.submitting}` |
| khung `role="dialog"` | `ref={dialogRef}`, `tabIndex={-1}`, thêm `outline: none` vào style như `ModuleSettingsDialog` |
| lớp phủ | đổi `position: absolute` thành `position: fixed` và thêm `overflow-y: auto`, như `ModuleSettingsDialog.tsx:40` |

Phần `pressed` của nút gốc dùng boolean (`aria-pressed={rt.pressed}`).

```tsx
import type { FolderListing } from '@dev-cockpit/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../../lib/api';
import { css } from '../../lib/css';
import { buildFolderPickerView, type FolderPick, type FolderPickerState } from './folder-picker.view';

const listUrl = (path?: string): string => (path ? `/api/folders?path=${encodeURIComponent(path)}` : '/api/folders');
const messageOf = (error: unknown, fallback: string): string =>
  error instanceof ApiError && error.message ? error.message : fallback;

/**
 * "Chọn thư mục" (picker popup of design/prototype/Settings.dc.html): browses this machine's folders
 * through the server and hands the chosen one to `onChoose`. It replaces the Windows folder dialog,
 * which opened behind the browser and held its request until it was closed (KAN-19).
 */
export function FolderPickerDialog({
  pick,
  onChoose,
  onClose,
}: {
  pick: FolderPick;
  /** Saves the chosen folder; a rejection keeps the picker open with the server's message. */
  onChoose: (folder: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const latest = useRef(0);
  const submitting = useRef(false);
  // The picker opens where the data was when it was opened, even if it moves meanwhile.
  const start = useRef(pick.start);
  const [state, setState] = useState<FolderPickerState>({
    listing: null,
    roots: [],
    loading: true,
    submitting: false,
    error: null,
    draft: pick.start ?? '',
    newName: '',
  });

  /** Shows the folder `request` answers with; only the newest request counts. */
  const show = useCallback((request: Promise<FolderListing>, after?: () => void) => {
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    request.then(
      (listing) => {
        if (!alive.current || id !== latest.current) return;
        setState((s) => ({ ...s, listing, draft: listing.path, loading: false }));
        after?.();
      },
      (error: unknown) => {
        if (!alive.current || id !== latest.current) return;
        setState((s) => ({ ...s, loading: false, error: messageOf(error, 'Không mở được thư mục này') }));
      },
    );
  }, []);

  useEffect(() => {
    alive.current = true;
    const first = start.current;
    // A start folder that is gone (moved, deleted) falls back to the home folder.
    show(
      first
        ? api.get<FolderListing>(listUrl(first)).catch(() => api.get<FolderListing>(listUrl()))
        : api.get<FolderListing>(listUrl()),
    );
    api.get<string[]>('/api/folders/roots').then(
      (roots) => {
        if (alive.current) setState((s) => ({ ...s, roots }));
      },
      () => undefined,
    );
    return () => {
      alive.current = false;
    };
  }, [show]);

  useEffect(() => {
    dialogRef.current?.focus();
    // On window, in the capture phase: Esc closes this picker only, not the module popup underneath.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (!submitting.current) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const { listing } = state;
  const v = buildFolderPickerView(pick, state, {
    open: (path) => show(api.get<FolderListing>(listUrl(path))),
    setDraft: (draft) => setState((s) => ({ ...s, draft })),
    openDraft: () => {
      const draft = state.draft.trim();
      if (draft) show(api.get<FolderListing>(listUrl(draft)));
    },
    up: () => {
      if (listing?.parent) show(api.get<FolderListing>(listUrl(listing.parent)));
    },
    setNewName: (newName) => setState((s) => ({ ...s, newName })),
    create: () => {
      const name = state.newName.trim();
      if (!listing || !name) return;
      show(api.post<FolderListing>('/api/folders', { parent: listing.path, name }), () =>
        setState((s) => ({ ...s, newName: '' })),
      );
    },
    choose: () => {
      if (!listing || submitting.current) return;
      submitting.current = true;
      setState((s) => ({ ...s, submitting: true, error: null }));
      onChoose(listing.path).then(
        () => {
          submitting.current = false;
          if (alive.current) onClose();
        },
        (error: unknown) => {
          submitting.current = false;
          if (alive.current) {
            setState((s) => ({ ...s, submitting: false, error: messageOf(error, 'Không lưu được thư mục này') }));
          }
        },
      );
    },
    close: () => {
      if (!submitting.current) onClose();
    },
  });

  return (/* markup of §3.2 wired to `v` as listed above; the "Đóng" and "Huỷ" buttons call v.close */);
}
```

**`apps/web/src/pages/settings/SettingsPage.tsx`**

- Import `FolderPickerDialog`, `folderPickOf` và `type FolderPickTarget`.
- Thêm state và callback, đặt cạnh `open` / `opener` (dòng 28-38):

```tsx
  // The open folder picker ("Đổi thư mục", "+ Thêm team"), and the button that opened it.
  const [picking, setPicking] = useState<FolderPickTarget | null>(null);
  const pickOpener = useRef<HTMLElement | null>(null);
  const openPicker = useCallback((target: FolderPickTarget) => {
    pickOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPicking(target);
  }, []);
  const closePicker = useCallback(() => {
    setPicking(null);
    pickOpener.current?.focus();
  }, []);
```

- Sau `const setTeams = …` (dòng 42):

```tsx
  const chooseFolder = useCallback(
    (folder: string): Promise<unknown> => {
      if (picking === null) return Promise.resolve();
      if (picking === 'team') return api.post<Team[]>('/api/teams', { folder }).then(setTeams);
      return api.post<StorageInfo>('/api/storage/change-folder', { target: picking, folder }).then(setStorage);
    },
    [picking, setStorage, setTeams],
  );
```

- Trong `actions`:
  - `changeFolder: (target) => openPicker(target),`
  - `addTeam: () => openPicker('team'),`
  - Thêm `openPicker` vào deps của `useMemo`.
  - `teamAction` vẫn dùng cho `rescanTeam`.
- Trong JSX, sau khối `{open && (<ModuleSettingsDialog …/>)}`:

```tsx
      {picking && (
        <FolderPickerDialog pick={folderPickOf(picking, storage.data)} onChoose={chooseFolder} onClose={closePicker} />
      )}
```

Chibi theme tự áp dụng: `css()` đổi mọi màu của design thành biến `--dc-…` (`apps/web/src/lib/css.ts`). Các màu dùng ở đây đều đã có trong bảng của `apps/web/src/styles/chibi-theme.ts`.

---

## 5. Regression analysis

| Thứ thay đổi | Người dùng / chỗ gọi | Vẫn đúng vì |
|---|---|---|
| `SystemBridge.pickFolder` bị xoá | `WindowsSystemBridge` (xoá cùng); mặc định `app.ts:270`; `StorageService.changeFolder`; `TeamsService.add`; 21 object giả trong test (§7.3) | Không còn chỗ gọi. Đối tượng giả còn `pickFolder` sẽ lỗi typecheck (thừa thuộc tính trong object literal), nên `npm run typecheck` bắt hết. Kiểm thêm: `grep -rn pickFolder apps packages e2e` phải rỗng. |
| Constructor `StorageService` | `app.ts:276` | Chỉ một chỗ gọi |
| `StorageService.changeFolder(target, folder)` (đồng bộ) | `storage.routes.ts:20` | Handler `async` trả giá trị đồng bộ vẫn hợp lệ |
| Body `POST /api/storage/change-folder` thêm `folder` bắt buộc | `SettingsPage.tsx` (sửa); test: `modules.test.ts`, `app.test.ts:208-216`, `agent-runs.test.ts:806-810`, `assign.test.ts:72-76`, `overview.test.ts:346-350` (sửa theo §7.3); e2e: không có | Mọi chỗ gọi được cập nhật |
| `TeamsService.add(folder)` (đồng bộ) và body `POST /api/teams` | `teams.routes.ts`; `SettingsPage.tsx`; `modules.test.ts` | Test guard local-only gửi `POST /api/teams` không body: guard trả 403 ở `onRequest`, trước khi parse body, nên vẫn 403 |
| `moveData` / `moveDatabase` dùng `isSameFolder` | Chỉ trong `StorageService` | Chỉ khác ở các cách viết khác nhau của cùng một thư mục (hoa thường, `\` cuối): trước là lỗi hoặc chuyển vô nghĩa, giờ là không làm gì. Test `moves the database…` và `refuses a destination inside…` giữ nguyên kỳ vọng. |
| Payload của `storage.changed` và `teams.changed` | `createBackground` (`app.ts:222-224`, khởi động lại InboxWatcher); `NOT_ON_OVERVIEW`; `useResource` | Payload không đổi. Đã thử trên Windows 11 / Node 24: xoá thư mục logs khi InboxWatcher đang theo dõi `inbox/` vẫn thành công, nên chuyển logs thật qua e2e không vướng watcher. |
| `SettingsActions.changeFolder` / `addTeam` | `settings.view.ts:232,323,889`; `SettingsBlocks.tsx:205,255`; `SettingsContent.tsx:293`; `ModuleSettingsDialog.tsx:185`; `settings.view.test.ts:70-71,227-230` | Chữ ký không đổi; chỉ phần thân trong `SettingsPage` đổi |
| Phím Esc | `ModuleSettingsDialog.tsx:28-35` (listener trên `document`, pha bubble); `AssignDialog.tsx` (không xếp chồng với picker) | Khi picker đóng: không có listener mới. Khi picker mở: listener của picker trên `window` (capture) gọi `stopPropagation()`, nên popup module không nhận Esc. |
| Focus | `SettingsPage` (opener của module) | Picker có opener riêng (`pickOpener`). Popup module vẫn mở dưới picker, nên focus trả về đúng nút bên trong nó. |
| Thứ tự lớp (`z-index`) | `JumpNav` (50), popup module (60) | Picker ở 70, nằm trên cả hai |
| Chế độ demo | `modules.test.ts` (demo); `e2e/settings.spec.ts` (demo) | `change-folder` và `teams` trả dữ liệu demo trước mọi kiểm tra đường dẫn. `/api/folders` dùng `DemoFolderBrowser`, không chạm đĩa. |
| Offline / Vitest | `app.test.ts` "offline mode" | `DiskFolderBrowser` chỉ đọc đĩa local, không phải nguồn ngoài. Test offline bỏ phần "dialog" (§7.3). |
| `apps/web/src/test/api-stub.ts` | `SettingsPage.test.tsx` | Picker chỉ gọi API khi mở. Test hiện có không mở picker. Test mới tự stub URL thư mục. |
| Tài liệu | `spec/SPEC-settings.md:23,25,32,38`; `SETUP.md:204,206`; `spec/capability-map.md` | Cập nhật ở bước 8 |

Không phải sửa: `apps/server/src/modules/agent-runs/*` và `assign/*` (chỉ dùng `storage.repos()` và `teams.insert`), `SettingsContent.tsx`, `SettingsBlocks.tsx`, `ModuleSettingsDialog.tsx`, `index.ts`, `e2e/server.ts`.

---

## 6. Vấn đề tương tự

Đã quét toàn bộ `apps/server/src` (mọi `execFile`/`spawn`, mọi route `await` lâu) và mọi lệnh `api.post/put/patch/delete` trong `apps/web/src`.

| # | Vấn đề | Chỗ | Mức | Sửa trong batch này? |
|---|---|---|---|---|
| S1 | "+ Thêm team" dùng cùng hộp thoại ẩn và treo request y hệt "Đổi thư mục" | `teams.service.ts:111-133`, `teams.routes.ts:15`, `SettingsPage.tsx:75` | Cao | **Có**: cùng popup (§4.4, §4.6) |
| S2 | Lỗi của "Đổi thư mục" và "+ Thêm team" bị nuốt (`.catch(() => undefined)`), nên 400 "nằm trong thư mục cũ" hay "đã có data.db" không hiện gì | `SettingsPage.tsx:73,55` | Trung bình | **Có**: lỗi hiện trong popup (D10) |
| S3 | Màn Jira, phạm vi "Cả project": `GET /api/jira-board?scope=project` chờ Atlassian MCP. Mỗi bước MCP chờ tối đa 60 giây (`node_modules/@modelcontextprotocol/sdk/dist/esm/shared/protocol.js:8`), một lần đọc có tới 4 bước. Không gộp các request đang chạy, chỉ cache khi thành công. Trang tải lại ở mỗi `jira.changed` và `agent-runs.changed` mà không huỷ request cũ. Khi Atlassian chậm, các request chồng lên nhau và có thể chiếm hết 6 kết nối **mà không cần bấm gì**. | `apps/server/src/modules/jira/jira.service.ts:66-80`, `jira-board.routes.ts:8`, `apps/web/src/pages/jira/JiraPage.tsx:28,35-36`, `use-resource.ts:24-35` | Cao (cùng hậu quả: tắc kết nối; nguyên nhân là mạng) | **Không.** Khác module và khác nguyên nhân. Đề xuất ticket mới (không trùng KAN-5..18): gộp request đang chạy theo khoá trong `JiraService.projectIssues` và `description`, và huỷ request cũ trong `useResource` bằng `AbortController`. |
| S4 | Mô tả ticket `GET /api/jira/issues/:key/description` cũng chờ MCP tới khoảng 240 giây, không gộp. Bấm qua nhiều ticket thì request chồng lên nhau; cờ `active` chỉ bỏ qua kết quả, không huỷ request. | `jira.service.ts:83-100`, `JiraPage.tsx:65-85` | Cao | **Không**, gộp vào ticket của S3 |
| S5 | Gọi Claude không có timeout (`claude-agent-sdk.client.ts:37`, `session-messenger.ts:33`, `agent-runner.ts:180`). Request vẫn trả lời ngay, nhưng một lần gọi treo sẽ giữ cờ "đang chạy" (Chạy đánh giá, Phân loại…) tới khi khởi động lại server. | own-agents, grade, tasks-plan | Trung bình | **Không** (không giữ kết nối). Đề xuất ticket riêng. Gần với KAN-5 nhưng không trùng. |
| S6 | Nút mở cửa sổ OS không chặn bấm lặp: mỗi lần bấm mở thêm một terminal hoặc trình sửa. Request trả lời ngay (resolve khi `spawn`), nên không treo. Cửa sổ có nút trên taskbar nên không "mất", dù có thể mở phía sau trình duyệt vì cùng quy tắc foreground. | "Mở session để chỉnh" `SettingsPage.tsx:77-78`; "Mở file tiêu chí" `SettingsPage.tsx:81-82`; `POST /api/sessions/:id/open` `JiraPage.tsx:98-99`; phase open-session `AgentsPage.tsx:75-76` | Thấp | **Không** |
| S7 | Gửi tin Grade (threads, map), `assistant/ask`, assign agent riêng: mỗi lần bấm chạy thêm một lượt Claude, server không chặn. Request trả lời ngay. | `grade.service.ts:497,511`; `assistant.service.ts:141`; `assign.service.ts:221` | Thấp | **Không** |
| S8 | `openInBrowser` (`system.ts:73-80`) dùng `execFile` không timeout | `rundll32` trả về ngay sau khi chuyển URL | Thấp | **Không** (chưa có dấu hiệu treo) |
| S9 | `POST /api/prs/refresh`: tối đa khoảng 60 giây (`GH_TIMEOUT_MS`), không gộp. Hiện không có nút nào gọi. | `app.ts:661`, `prs.service.ts:33-36` | Thấp (chưa ai gọi) | **Không** |
| S10 | IO đồng bộ trên thư mục người dùng chặn event loop nếu thư mục nằm trên ổ mạng chết: `findRepos` (`storage.service.ts:46-52`), `countFiles` (`:31-39`), `cpSync`/`rmSync` khi chuyển | storage | Thấp (có từ trước, không đổi) | **Không** |

Không còn hộp thoại OS nào khác. Thông báo desktop (`desktop-notifier.ts`, có timeout 15 giây) và lịch Outlook (`outlook-calendar-source.ts`, có `TIMEOUT_MS`) chạy nền, không có UI chặn.

---

## 7. Tests

### 7.1 Server, mới: `apps/server/src/storage/folder-path.test.ts`

- `describe('resolveFolderInput')`
  - `it('expands ~ to the home folder')`: `'~'` → `os.homedir()`; `'~/dev-cockpit/logs/'` → `path.join(os.homedir(), 'dev-cockpit', 'logs')`; `'~\\x'` → `path.join(os.homedir(), 'x')`.
  - `it.runIf(process.platform === 'win32')('accepts Windows paths with either separator and upper-cases the drive')`: `'e:/work/'` → `'E:\\work'`; `'E:\\work\\..\\x'` → `'E:\\x'`; `'E:'` → `'E:\\'`.
  - `it('refuses relative, UNC, device and empty paths with 400')`:
    - Mỗi đầu vào sau phải ném `FolderError` có `statusCode` 400: `['', '   ', 'work', './work', '..\\work', '~user/x', '\\\\server\\share', '//server/share', '\\\\?\\C:\\x', 'a\0b']`.
    - Thêm `['/work', 'C:work']` khi `process.platform === 'win32'`.
- `describe('requireDirectory')`
  - `it('accepts a folder and answers 404 for a missing path or a file')`: dùng `makeTempHome()`; kỳ vọng `toThrow(expect.objectContaining({ statusCode: 404, message: 'Không tìm thấy thư mục' }))` (hoặc `try/catch` + `toMatchObject`).
- `describe('isSameFolder')`
  - `it('ignores a trailing separator, and case on Windows')`: `isSameFolder(dir, dir + path.sep)` là true. Trên win32, `isSameFolder('C:\\A\\logs', 'c:\\a\\LOGS')` là true. `isSameFolder(dir, path.join(dir, 'x'))` là false.

### 7.2 Server, mới: `apps/server/src/modules/folders/folders.test.ts`

Dùng `makeTempHome()`. Hàm `start(demo = false)` gọi `createApp({ config: { port: 4000, home: temp.create(), demo }, system: { openTerminal: async () => undefined } })`, với `afterEach` đóng app và dọn thư mục tạm, như `modules.test.ts`.

- `describe('GET /api/folders')`
  - `it('lists only the subfolders, sorted by name, as display paths')`:
    - Tạo thư mục con `b`, `A`, `.hidden`, `10`, `9` và file `c.txt`.
    - Kỳ vọng `folders.map(f => f.name)` = `['.hidden', '9', '10', 'A', 'b']` (đã kiểm thứ tự của `Intl.Collator`).
    - `path` = `toDisplayPath(dir, { directory: true })`.
    - `parent` = `toDisplayPath(path.dirname(dir), { directory: true })`.
    - `folders[0].path` = `toDisplayPath(path.join(dir, '.hidden'), { directory: true })`.
  - `it('answers 404 for a missing folder and 400 for a file, a relative or a UNC path')`:
    - Thư mục không tồn tại → 404, `error.code` `'not_found'`, message `'Không tìm thấy thư mục'`.
    - File → 400, `'Đây không phải thư mục'`.
    - `work` và `\\server\share` → 400. URL phải `encodeURIComponent`.
    - `?path=` (rỗng) → 400 `'invalid_request'`.
  - `it('has no parent at the root of a drive')`: `path.parse(dir).root` → `parent: null`.
- `describe('DiskFolderBrowser')`
  - `it('opens the default folder when no path is given')`: `new DiskFolderBrowser({ defaultDir: dir }).list()` có `.path` = `toDisplayPath(dir, { directory: true })`.
  - `it('offers the home folder and the drives of this machine')`: `roots()[0]` là `'~/'`. Trên win32, có chứa `` `${path.parse(os.tmpdir()).root[0]!.toUpperCase()}:/` ``. Ngoài Windows, có chứa `'/'`.
  - `it('stops waiting for a folder that does not answer')`: `await expect(withTimeout(new Promise(() => undefined), 10)).rejects.toMatchObject({ statusCode: 400, message: 'Thư mục không phản hồi' })`.
- `describe('POST /api/folders')`
  - `it('creates a subfolder and opens it')`:
    - Gửi `{ parent: dir, name: 'Bản mới' }` → 200.
    - `existsSync(path.join(dir, 'Bản mới'))`.
    - `path` = `toDisplayPath(path.join(dir, 'Bản mới'), { directory: true })`; `folders` là `[]`.
  - `it('refuses bad names and existing folders without touching the disk')`:
    - Mỗi tên `['..', '.', 'a/b', 'a\\b', 'a:b', 'a*b', 'con', 'LPT1.txt', 'x.']` → 400 `'Tên thư mục không hợp lệ'`.
    - `mkdirSync(path.join(dir, 'taken'))`, rồi gửi tên `'taken'` → 400 `'Đã có thư mục tên này'`.
    - Cuối cùng `readdirSync(dir)` chỉ còn `['taken']`.
    - Tên rỗng → 400 `'invalid_request'`.
  - `it('answers 404 when the parent folder is gone')`.
- `describe('demo mode')`
  - `it('shows the sample folders of the design and writes nothing')`, với `home = path.join(temp.create(), 'never-created')`:
    - `?path=~/dev-cockpit/logs/` (đã encode) trả 9 tên mẫu, đúng thứ tự.
    - `~/.claude/plugins/` → `['aidd-game', 'aidd-platform']`.
    - Không có `path` → `path: '~/'`.
    - `/api/folders/roots` → `['~/', 'C:/', 'E:/']`.
    - `POST` `{ parent: '~/dev-cockpit/', name: 'x' }` trả `toEqual` danh sách của `~/dev-cockpit/`.
    - `~/nope/` → 404.
    - `existsSync(home)` là false.

### 7.3 Server, sửa các test có sẵn

**`apps/server/src/modules/modules.test.ts`**

- `fakeSystem()` chỉ còn `{ openTerminal: vi.fn(async () => undefined) }`; bỏ `nextFolder`, `pickFolder` và tham số.
- `changeFolder = (app, target, folder?) => post(app, '/api/storage/change-folder', folder === undefined ? { target } : { target, folder })`.
- `moves the logs folder…`: tạo `destination` bằng `mkdirSync` trước, gọi `changeFolder(app, 'logs', destination)`. Các kỳ vọng giữ nguyên.
- `changes nothing when the dialog is cancelled` đổi thành `refuses a folder that does not exist and changes nothing`:
  - `changeFolder(app, 'exports', path.join(home, 'missing'))` → 404 `not_found`.
  - `exportsDir()` không đổi.
  - Không có event `storage.changed`.
- `refuses a destination inside the current folder`: `mkdirSync(path.join(home, 'logs', 'deeper'))` rồi truyền đường dẫn đó → 400. Các kỳ vọng còn lại giữ nguyên.
- `gives one log category its own folder`: tạo `destination` bằng `mkdirSync`, truyền đường dẫn.
- `moves the database…`: `changeFolder(first, 'database', destination)`.
- `counts the repositories…`: `changeFolder(app, 'workspace', workspace)`; `start()` không còn tham số `system`.
- `rejects an unknown target`:
  - `changeFolder(app, 'log:unknown', home)` → 400; `changeFolder(app, '../etc', home)` → 400.
  - Thêm: `changeFolder(app, 'logs')` (thiếu `folder`) → 400 `'invalid_request'`; `changeFolder(app, 'logs', 'work')` → 400.
- Test mới `treats the current folder as no change`:
  - Gọi `changeFolder(app, 'logs', path.join(home, 'logs') + path.sep)` → 200.
  - `logsDir()` vẫn là `path.join(home, 'logs')`, file `a.md` vẫn còn.
- teams:
  - `adds a team…`: `post(app, '/api/teams', { folder: pluginDir })`.
  - `keeps ids unique and adds nothing when the dialog is cancelled` đổi thành `keeps ids unique and refuses a missing plugin folder`: gửi hai lần cùng `folder` → `['aidd-game', 'aidd-game-2']`; gửi `{ folder: path.join(pluginDir, 'missing') }` → 404, GET vẫn 2 team.
  - `rescans…` và `opens a Claude Code session…`: `post(app, '/api/teams', { folder: pluginDir })`; `system` chỉ còn `fakeSystem()`.
- demo:
  - `fakeSystem()` không tham số.
  - `changeFolder(app, 'logs', 'E:/work/')` `toEqual(before)`.
  - `post(app, '/api/teams', { folder: '~/.claude/plugins/aidd-game/' })` có độ dài 2.
  - Bỏ `expect(system.pickFolder)…`, giữ `openTerminal` không được gọi.
- `local-only guard`: giữ nguyên.

**`apps/server/src/app.test.ts:200-221`**

- Tên test: `'uses no external source: no Claude, GitHub, Atlassian, notification or terminal'`.
- Xoá các dòng 208-216 (comment hộp thoại, `before`, `folder`, hai `expect`).

**`apps/server/src/modules/agent-runs/agent-runs.test.ts`**

- Dòng 584: bỏ `workspace?: string` khỏi options.
- Dòng 590: `system: { openTerminal }`.
- Dòng 804: `start()`.
- Dòng 806-810: `payload: { target: 'workspace', folder: workspace }`.

**`apps/server/src/modules/assign/assign.test.ts`**

- Dòng 65: `system: { openTerminal: async () => undefined }`.
- Dòng 75: `payload: { target: 'workspace', folder: workspace }`. `workspace` đã được khai báo ở dòng 57.

**`apps/server/src/modules/overview/overview.test.ts`**

- Dòng 12: bỏ `picked` khỏi options.
- Dòng 17: `system: { openTerminal: async () => undefined }`.
- Dòng 345: `start()`.
- Dòng 349: `payload: { target: 'workspace', folder: workspace }`.

**Chỉ bỏ `pickFolder: async () => null,` khỏi object `system`** ở các file sau:

- `grade/grade.test.ts:22`
- `jira-board/jira-board.test.ts:235`
- `jira/jira.test.ts:21` và `:493`
- `logs/logs.test.ts:18`
- `mcp-server/mcp-server.test.ts:15`
- `meetings/meetings.test.ts:175`
- `notifications/notifications.test.ts:19`
- `overview/daily-brief.test.ts:16`
- `own-agents/own-agents.test.ts:25`
- `pr-ci/pr-ci.test.ts:14`
- `sessions/sessions.test.ts:52`
- `tasks-plan/tasks-adapters.test.ts:13`
- `tasks-plan/tasks-plan.test.ts:28`

### 7.4 Web, mới: `apps/web/src/pages/settings/folder-picker.view.test.ts`

Mẫu `StorageInfo` chép từ `settings.view.test.ts:20-38`.

- `it('names each target and opens where its data is now')`:

  | Target | `name` | `start` |
  |---|---|---|
  | `'database'` | `'Cơ sở dữ liệu'` | `'~/dev-cockpit/'` |
  | `'logs'` | `'Thư mục logs'` | `'~/dev-cockpit/logs/'` |
  | `'workspace'` (`'E:/work/api · E:/work/web'`) | | `'E:/work/api'` |
  | `'workspace'` (path `''`) | | `null` |
  | `'log:oneonone'` | `'Log 1on1'` | `'~/dev-cockpit/logs/1on1/'` |
  | `'team'` | `'Plugin AIDD của team'` | `'~/.claude/plugins/'` |

- `it('lists the subfolders and marks the root of the open folder')`:
  - Listing `~/dev-cockpit/` với `roots: ['~/', 'C:/']` → `roots[0].pressed` true, `roots[1].pressed` false.
  - `folders[0].open()` gọi `actions.open('~/dev-cockpit/logs/')`.
- `it('locks navigation while reading and choosing while saving')`:
  - `loading: true` → `canUp`, `canChoose`, `canCreate` đều false, `folders` là `[]`, `upStyle` chứa `opacity:0.5`.
  - `submitting: true` → `chooseLabel` là `'Đang lưu…'`.
  - `parent: null` → `canUp` false.
  - `newName: '  '` → `canCreate` false.
- `it('shows "Không có thư mục con" only for a read, empty folder')`: kiểm `empty` với `loading` false/true và `listing` null.
- Trong `settings.view.test.ts` thêm `it('names the folder targets')`: `folderTargetName('exports')` là `'Thư mục xuất file'`; `folderTargetName('log:tool')` là `'Log Hoạt động công cụ'`.

### 7.5 Web, mới: `apps/web/src/pages/settings/FolderPickerDialog.test.tsx`

Fetch giả riêng trong file: map `` `${init?.method ?? 'GET'} ${url}` `` sang câu trả lời. Không có trong map → 404 `{ error: { code: 'not_found', message: 'Không tìm thấy thư mục' } }`. Giá trị `Error` → 400 với message đó.

- `it('opens at the start folder, goes into a subfolder and chooses it')`:
  - `'GET /api/folders?path=~%2Fdev-cockpit%2F'` → `{ path: '~/dev-cockpit/', parent: '~/', folders: [{ name: 'logs', path: '~/dev-cockpit/logs/' }] }`.
  - Roots `['~/', 'C:/']`.
  - `'GET /api/folders?path=~%2Fdev-cockpit%2Flogs%2F'` → folders rỗng.
  - Kỳ vọng:
    - dialog tên `'Thư mục logs'`;
    - textbox `'Đường dẫn thư mục'` có `value` `'~/dev-cockpit/'`;
    - nút `'~/'` có `aria-pressed="true"`;
    - bấm `'logs'` → value `'~/dev-cockpit/logs/'` và thấy `'Không có thư mục con'`;
    - bấm `'Chọn thư mục này'` → `onChoose` được gọi với `'~/dev-cockpit/logs/'`, rồi `onClose` được gọi một lần.
- `it('falls back to the home folder when the start folder is gone')`: start `'~/gone/'` không có trong map; `'GET /api/folders'` → `{ path: '~/', parent: 'C:/Users/', folders: [] }` → value `'~/'`.
- `it('opens a typed path and creates a folder in it')`:
  - `'GET /api/folders?path=E%3A%5Cwork'` → `E:/work/`.
  - `'POST /api/folders'` → `E:/work/new/`.
  - Gõ `E:\work{Enter}`, gõ `new` vào `'Tên thư mục mới'`, bấm `'+ Tạo thư mục'`.
  - Body của `fetch` là `{ parent: 'E:/work/', name: 'new' }`; value `'E:/work/new/'`; ô tên mới rỗng.
- `it('shows the server refusal and stays open')`:
  - `onChoose` reject với `new ApiError(400, 'bad_request', 'Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ')`.
  - `role="alert"` có đúng chữ đó; `onClose` không được gọi; `'Chọn thư mục này'` bấm được lại.
- `it('saves only once and cannot be closed while saving')`:
  - `onChoose` trả promise do test giữ.
  - Bấm hai lần → gọi 1 lần; nút hiện `'Đang lưu…'` và `disabled`.
  - Esc → `onClose` không được gọi.
  - Resolve → `onClose` được gọi 1 lần.
- `it('Esc closes only the picker')`:
  - `document.addEventListener('keydown', outer)` với `outer = vi.fn()`; nhấn `{Escape}`.
  - `onClose` được gọi 1 lần; `outer` không được gọi; gỡ listener sau test.

### 7.6 Web, sửa: `apps/web/src/pages/settings/SettingsPage.test.tsx`

Test mới `it('"Đổi thư mục" and "+ Thêm team" open the folder picker over the page')`:

- `stubApi` với:
  - `'/api/storage'` là mẫu `StorageInfo` ở §7.4;
  - `'/api/folders/roots': ['~/']`;
  - `'/api/folders?path=~%2Fdev-cockpit%2Flogs%2F'` và `'/api/folders?path=~%2F.claude%2Fplugins%2F'`, mỗi cái là một `FolderListing` hợp lệ;
  - các URL criteria giữ như `beforeEach`.
- Các bước:
  1. Bấm nút thứ 2 trong `within(screen.getByRole('region', { name: 'Lưu trữ local' })).getAllByRole('button', { name: 'Đổi thư mục' })`.
  2. Thấy dialog `'Thư mục logs'`.
  3. `{Escape}` → dialog mất, nút vừa bấm có focus.
  4. Bấm `'Cài đặt Agent & phase'`, rồi `'+ Thêm team'`.
  5. Thấy dialog `'Plugin AIDD của team'` và dialog `'Agent & phase'` vẫn còn.
  6. `{Escape}` → còn đúng dialog `'Agent & phase'`.

### 7.7 E2E: `e2e/settings.spec.ts`

**Trong `test.describe('demo data')`, thêm:**

- `test('"Đổi thư mục" opens the folder picker with the sample folders of the design')`:
  - Tìm dòng bằng helper mới `storageRow(page, name)`:

    ```ts
    page.getByRole('region', { name: 'Lưu trữ local' })
      .locator('div')
      .filter({ has: page.getByText(name, { exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Đổi thư mục' }) })
      .last()
    ```

  - Bấm "Đổi thư mục" ở dòng `'Thư mục logs'` → thấy dialog `'Thư mục logs'`.
  - Textbox `'Đường dẫn thư mục'` có giá trị `'~/dev-cockpit/logs/'`; có 9 nút thư mục, trong đó có `'meeting'`; có nút gốc `'E:/'`.
  - Chụp `page.screenshot({ path: 'test-results/settings-folder-picker.png', fullPage: true })`.
  - Bấm `'Chọn thư mục này'` → dialog mất, dòng vẫn hiện `'~/dev-cockpit/logs/'`.
- `test('"+ Thêm team" opens the picker above the module popup; Esc closes only the picker')`:
  - Mở "Agent & phase", bấm `'+ Thêm team'` → thấy dialog `'Plugin AIDD của team'` có nút `'aidd-game'`.
  - Bấm `'aidd-game'` → value `'~/.claude/plugins/aidd-game/'`.
  - Esc → picker mất, dialog `'Agent & phase'` vẫn thấy, `'+ Thêm team'` có focus.

**Thêm `test.describe('folder picker on real data')`** với server riêng `pickerServer = await startTestServer(4112)`: chuyển logs làm đổi dữ liệu, nên không dùng chung `real`. Cổng 4112 chưa ai dùng. Ba test:

- `test('moves the logs folder into a new folder made in the picker')`:
  1. Mở picker của `'Thư mục logs'`.
  2. `fill` ô đường dẫn với `pickerServer.home` rồi `press('Enter')` → thấy nút `'logs'`.
  3. `fill` `'Tên thư mục mới'` với `'moved-logs'`, bấm `'+ Tạo thư mục'` → ô đường dẫn `toHaveValue(/moved-logs\/$/)` và thấy `'Không có thư mục con'`.
  4. Bấm `'Chọn thư mục này'` → dialog mất; trong region `'Lưu trữ local'` thấy `getByText(/moved-logs\/$/)`.
  5. `existsSync(path.join(pickerServer.home, 'moved-logs'))` là true; `existsSync(path.join(pickerServer.home, 'logs'))` là false.
  6. `page.reload()` → vẫn thấy `/moved-logs\/$/`.
- `test('shows the server refusal inside the picker')`:
  1. Mở picker của `'Thư mục xuất file'` (mở ở `<home>/exports/`).
  2. Bấm `'Lên thư mục cha'`, rồi `'Chọn thư mục này'`.
  3. Thấy `getByRole('alert')` có chữ `'Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ'`; dialog còn.
  4. Bấm `'Huỷ'` → dialog mất.
- `test('clicking "Đổi thư mục" again and again sends nothing and leaves the dashboard responsive')`:
  1. Đếm `page.on('request')` có method `POST` và URL chứa `/api/storage/change-folder`.
  2. Lặp 8 lần: bấm "Đổi thư mục" ở dòng `'Cơ sở dữ liệu'` → dialog `'Cơ sở dữ liệu'` thấy → `Escape` → dialog mất.
  3. Số POST đếm được là 0.
  4. Bấm `getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Tổng quan' })` → `h1` có chữ `'Tổng quan hôm nay'`.

Lưu ý: e2e chạy offline với `SystemBridge` rỗng, nên không tái hiện được lỗi treo cũ. Test thứ ba kiểm hành vi mới: mở popup không gửi request, và trang vẫn phản hồi.

---

## 8. Các bước implement

Mỗi bước nhỏ và kiểm được ngay. Chạy `npm test` trong PowerShell (xem Pitfalls của CLAUDE.md).

1. **Design.** Sửa `design/prototype/Settings.dc.html` theo §3.1-3.5. Kiểm `data-props` (`JSON.parse`) và script (`node --check`) như cuối §3.
2. **Shared.** Thêm `packages/shared/src/folders.ts` và dòng export trong `index.ts`. Kiểm: `npm run typecheck`.
3. **Helper đường dẫn.** Thêm `apps/server/src/storage/folder-path.ts`, `isSameFolder` trong `apps/server/src/storage/display.ts`, và `folder-path.test.ts` (§7.1). Kiểm: `npx vitest run --project node apps/server/src/storage`.
4. **Module folders.** Thêm `apps/server/src/modules/folders/folders.service.ts`, `folders.demo.ts`, `folders.routes.ts`; nối trong `app.ts` (§4.3); viết `folders.test.ts` (§7.2). Kiểm: `npx vitest run --project node apps/server/src/modules/folders`.
5. **Bỏ hộp thoại Windows.**
   - Sửa `storage.service.ts`, `storage.routes.ts`, `teams.service.ts`, `teams.routes.ts`, `system.ts` và `app.ts` (dòng 123, 270, 276) theo §4.4.
   - Sửa mọi test ở §7.3.
   - Kiểm: `npm run typecheck`, `npm test`, và `grep -rn "pickFolder" apps packages e2e` phải không ra gì.
6. **Web, phần thuần.** Thêm `folderTargetName` vào `settings.view.ts`, `folder-picker.view.ts` và các test ở §7.4. Kiểm: `npx vitest run --project web src/pages/settings`.
7. **Web, popup.** Thêm `FolderPickerDialog.tsx` (§4.6) và test §7.5; nối `SettingsPage.tsx` (§4.6) và test §7.6. Kiểm: `npm test`, `npm run typecheck`, `npm run lint` (sửa định dạng bằng `npx prettier --write .`, rồi đọc lại file trước khi sửa tiếp).
8. **Tài liệu.**
   - `spec/SPEC-settings.md`:
     - Dòng 23, cột Hành động: `"Đổi thư mục" mở popup "Chọn thư mục" ngay trong trang: ổ đĩa, thư mục con, gõ hoặc dán đường dẫn, tạo thư mục mới`.
     - Dòng 25: `"+ Thêm team" chọn thư mục plugin trong cùng popup`.
     - Thay quyết định dòng 32 bằng: `**Đổi thư mục:** chọn trong popup của trang (KAN-19). Server chỉ trả tên thư mục con, không trả file; đường dẫn trình duyệt gửi lên phải là đường dẫn đầy đủ trên ổ đĩa của máy (không UNC, không tương đối) và thư mục phải có thật. Không dùng hộp thoại của Windows: nó mở phía sau trình duyệt và giữ request tới khi đóng, bấm nhiều lần làm hết kết nối của trình duyệt.`
     - Dòng 38 (demo), thêm: `popup chọn thư mục hiện cây thư mục mẫu của design; tạo thư mục không làm gì`.
     - Success Criteria thêm: `6. "Đổi thư mục" và "+ Thêm team" luôn mở popup trong trang; bấm nhiều lần không gửi request nào cho tới khi chọn, và dashboard không bị treo.`
   - `spec/capability-map.md`, bảng "Điểm lệch", thêm cuối bảng:

     ```
     | "Đổi thư mục" và "+ Thêm team" chưa vẽ thứ mở ra (bản đầu dùng hộp thoại chọn thư mục của Windows) | Popup "Chọn thư mục" trong trang: ô đường dẫn, lên thư mục cha, ổ đĩa, thư mục con, tạo thư mục; đã vẽ vào `Settings.dc.html` ngày 01/12/2026 | KAN-19: hộp thoại Windows mở phía sau trình duyệt và giữ request tới khi đóng, bấm nhiều lần làm treo dashboard |
     ```

   - `SETUP.md:204`: `2. Bấm "+ Thêm team". Popup "Chọn thư mục" mở ngay trong trang: đi tới thư mục plugin của team (hoặc dán đường dẫn vào ô đường dẫn rồi bấm "Mở"), bấm "Chọn thư mục này".`
   - `SETUP.md:206`: `… bấm "Đổi thư mục", chọn trong popup thư mục chứa các repo bạn làm việc (hoặc chính một repo).`
9. **E2E.** Thêm các test ở §7.7. Kiểm: `npm run build`, rồi `npm run test:e2e`. Xem `test-results/settings-folder-picker.png`, so với markup ở §3.2.
10. **Definition of done:** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` đều sạch. Thử tay một lần với `npm start` (chạy thật):
    - bấm "Đổi thư mục" nhiều lần, popup luôn hiện ở trên;
    - chuyển "Thư mục xuất file" sang một thư mục mới tạo trong popup;
    - "+ Thêm team" với một thư mục plugin.

---

## 9. Rủi ro và điểm chưa giải quyết

- **Canvas:** `design/prototype/*.dc.html` là bản sao của canvas. Sau khi merge, người dùng cần chép popup "Chọn thư mục" lên canvas, nếu không lần đồng bộ sau sẽ ghi đè mất.
- **Nguyên nhân hộp thoại bị che** (§1.2) suy ra từ cơ chế foreground của Windows và tài liệu `ShowWindow`, chưa tái hiện được (test luôn dùng bridge giả). Cách sửa không phụ thuộc vào nguyên nhân chính xác: hộp thoại Windows bị bỏ hẳn.
- **Guard local-only tin mọi `localhost:*`:** có từ trước. Một trang dev khác chạy trên localhost gọi được API, giờ gồm cả liệt kê tên thư mục và đổi thư mục theo đường dẫn tự gửi. Muốn chặt hơn thì chỉ nhận Origin của chính dashboard (cổng server và 5173 khi dev). Việc này ảnh hưởng mọi route, nên đề xuất ticket riêng.
- **Ổ mạng mất kết nối:** đọc thư mục trả "Thư mục không phản hồi" sau 5 giây, nhưng lệnh đọc vẫn chiếm một luồng của libuv threadpool (mặc định 4 luồng) tới khi hệ điều hành trả lời. Nút điều hướng bị khoá khi đang đọc, nên mỗi popup chỉ có tối đa một lệnh đọc.
- **Junction và symlink** không hiện trong danh sách (D13). Vẫn gõ đường dẫn để mở được.
- **S3/S4 (Jira project và mô tả ticket)** cũng làm tắc kết nối của trình duyệt. Chúng ngoài phạm vi KAN-19; đề xuất mở ticket mới.

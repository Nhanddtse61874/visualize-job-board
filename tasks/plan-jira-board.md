# Kế hoạch: `jira-board` (spec/SPEC-jira-board.md)

Design đã duyệt: `design/prototype/Jira.dc.html` (canvas phiên bản 41, 30/11/2026).

## Hướng làm

- `JiraService.list()` giữ đúng ý nghĩa cũ (ticket mở + ticket xong hôm nay + sub-task của chúng), nên Tổng quan, thông báo, MCP server và `assign` không đổi. Câu JQL "Của tôi" đọc thêm ticket xong trong 14 ngày; `list()` lọc bỏ chúng. `listRecent()` trả đủ cho trang Jira.
- "Cả project", mô tả ticket: phương thức tùy chọn trên `JiraSource` (`listProjectIssues`, `getIssueDescription`), nên các fake trong test hiện có không phải sửa.
- `jira-board` có `JiraBoardSources` như `OverviewSources`: bản thật ghép `jira` với `agent-runs`; bản demo lấy dữ liệu mẫu của `Jira.dc.html`.

## Task

1. [x] `jira`: trường `assignee`, `created`; JQL 14 ngày; `list()` / `listRecent()`; `JIRA_PROJECT_URLS` → mã project; `listProjectIssues` (nhớ 2 phút); `getIssueDescription` (ADF → chữ, cắt 4.000 ký tự, nhớ 10 phút); route mô tả. Test: `jira.test.ts`, `env.test.ts`.
2. [x] `jira-board` server: kiểu dữ liệu chung, service (ghép trạng thái agent, lần chạy, bỏ GRADE/LOG/PLAN/ASSIST), route `GET /api/jira-board?scope=`, demo, nối vào `app.ts`. Test.
3. [x] Web: route `/jira`, menu, link "Mở Jira →" ở Tổng quan; `jira.view.ts` (lọc, chỉ số, biểu đồ, cây, dòng thời gian, bảng, panel) + test; `JiraContent.tsx` từ prototype; `JiraPage.tsx` (URL giữ bộ lọc và ticket, Esc đóng panel, mô tả, giao việc, mở session).
4. [x] E2E `e2e/jira.spec.ts`: demo (ảnh chụp), lọc, panel, giao lại; dữ liệu thật trống.
5. [x] Spec, `capability-map.md`, `.env.example`, `SETUP.md`; kiểm tra đủ 5 lệnh.

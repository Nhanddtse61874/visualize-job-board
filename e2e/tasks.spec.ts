import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4120, { DEMO: '1' });
  real = await startTestServer(4121);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
});

const LOBBY = 'Giảm thời gian vào lobby dưới 1 giây';
const planTitle = (page: Page) => page.getByRole('heading', { level: 2 }).nth(1);
/** The PDCA column of a phase: the innermost block holding its Vietnamese name and its "+ Thêm mục" button. */
const phaseCard = (page: Page, vn: string) =>
  page
    .locator('div')
    .filter({ has: page.getByText(vn, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: '+ Thêm mục' }) })
    .last();
const historyList = (page: Page) =>
  page
    .locator('div')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'Lịch sử phiên bản' }) })
    .filter({ has: page.getByLabel('Từ ngày') })
    .last();

const logList = (page: Page) =>
  page
    .locator('div')
    .filter({ has: page.getByRole('heading', { level: 3, name: 'Nhật ký hằng ngày' }) })
    .filter({ has: page.getByLabel('Từ ngày') })
    .last();

test.describe('demo data', () => {
  test('shows the screen of the design', async ({ page }) => {
    await page.goto(`${demo.url}/tasks`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Việc cá nhân & Plan');
    await expect(
      page.getByText(
        'Gom task theo group · mỗi task một plan Purpose/Problem-driven + PDCA · session đề xuất, bạn duyệt',
      ),
    ).toBeVisible();
    await expect(page.getByText('Chỉ lưu trên máy · SQLite local')).toBeVisible();
    for (const stat of ['3group', '4task có plan', '3việc đơn']) {
      await expect(page.locator('header').getByText(stat, { exact: true })).toBeVisible();
    }

    // Groups and their tasks
    for (const name of ['Phòng Kỹ thuật', 'Mission: Ra mắt v2 trước Tết', 'Phát triển bản thân']) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText('3 task', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Chuẩn hóa quy trình code review/ })).toContainText(
      '30/11Problem · Check75%',
    );
    await expect(page.getByRole('button', { name: /Gửi báo cáo tuần cho trưởng phòng/ })).toContainText(
      '21/11Việc đơn · Chưa làm0%',
    );
    const selected = page.getByRole('button', { name: new RegExp(LOBBY) });
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    await expect(selected).toContainText('15/12Problem · Do50%');

    // The selected task and its plan
    await expect(planTitle(page)).toHaveText(LOBBY);
    await expect(page.getByText('Template · Problem-driven')).toBeVisible();
    await expect(page.getByText('+ PDCA · Chu kỳ 2 · Hạn 15/12')).toBeVisible();
    await expect(page.getByText('Phiên bản v14')).toBeVisible();
    await expect(page.getByText(`Session ${LOBBY} · Planner (Sonnet 5.5) · sẵn sàng`)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Chat trong session →' })).toHaveAttribute('href', '/agents');
    await expect(page.getByRole('button', { name: 'Xuất .md' })).toBeVisible();

    for (const text of [
      'Vấn đề',
      'Thời gian vào lobby trung bình 2,8s; 18% người chơi thoát trước khi vào ván.',
      'Hiện trạng (số liệu)',
      'p50 2,8s · p95 5,1s · tỉ lệ thoát 18%',
      'Nguyên nhân gốc',
      '6 request gọi tuần tự',
      'Mục tiêu cải thiện',
      'p50 dưới 1s và tỉ lệ thoát dưới 8% trước 15/12',
    ]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }

    await expect(page.getByRole('heading', { level: 3, name: 'Vòng PDCA · chu kỳ 2' })).toBeVisible();
    await expect(
      page.getByText(
        'Bấm vòng tròn để đổi trạng thái · bấm nội dung để sửa · × để xóa · mỗi thay đổi tạo một phiên bản',
      ),
    ).toBeVisible();
    await expect(page.getByText('Tiến độ 50%')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mở chu kỳ mới (tùy chọn)' })).toBeVisible();
    await expect(phaseCard(page, 'Lập kế hoạch')).toContainText('Xong');
    await expect(phaseCard(page, 'Thực hiện')).toContainText('Đang ở đây');
    await expect(phaseCard(page, 'Đánh giá')).toContainText('Sắp tới');
    await expect(phaseCard(page, 'Cải tiến')).toContainText(
      'Chu kỳ 3: thử prefetch khi hover nút “Vào phòng”',
    );
    await expect(page.getByText('chu kỳ tiếp theo')).toBeVisible();
    await expect(page.getByText('MỚI', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Chờ bạn duyệt')).toHaveCount(0);

    // Daily log and version history
    await expect(page.getByRole('heading', { level: 3, name: 'Nhật ký hằng ngày' })).toBeVisible();
    await expect(page.getByText('Hôm nay · 20/11/2026')).toBeVisible();
    await expect(
      page.getByText(
        'Planner đọc nhật ký cùng plan mới nhất rồi đề xuất thay đổi. Bạn sửa hoặc bỏ từng dòng trước khi áp dụng. Plan lưu tại logs/plan/plan_lobby-load_20261119.md · mỗi lần chạy hiện ở trang Agent & phase.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gửi cho session' })).toBeVisible();
    await expect(
      page.getByText('Đã thêm cache danh sách vai trò bằng Redis, TTL 1 giờ. p50 còn 1,4s.'),
    ).toBeVisible();
    await expect(page.getByText('PLANNER · BẠN ĐÃ DUYỆT')).toHaveCount(2);
    await expect(page.getByText('~ Plan: đánh dấu xong mục gộp request')).toBeVisible();
    await expect(page.getByText('4 phiên bản')).toBeVisible();
    await expect(historyList(page)).toContainText('v1419/11 21:05Planner · bạn duyệt');
    await expect(historyList(page)).toContainText('Thêm mục Plan: Đo p50/p95 sau mỗi thay đổi');
    await expect(page.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(0);

    await page.screenshot({ path: 'test-results/tasks-demo.png', fullPage: true });
  });

  test('shows a task without plan, and the section list follows the selected task', async ({ page }) => {
    await page.goto(`${demo.url}/tasks`);
    await page.getByRole('button', { name: /Chuẩn bị kế hoạch release v2/ }).click();
    await expect(planTitle(page)).toHaveText('Chuẩn bị kế hoạch release v2');
    await expect(page.getByRole('heading', { level: 3, name: 'Việc đơn' })).toBeVisible();
    await expect(
      page.getByText('Không cần plan · chỉ theo dõi trạng thái, ghi chú và checklist'),
    ).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Đang làm' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByLabel('Ghi chú')).toHaveValue(
      'Chốt ngày freeze code, checklist QA và kế hoạch rollback.',
    );
    await expect(page.getByText('Checklist 1/3')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bỏ đánh dấu: Chốt ngày freeze code với PM' })).toHaveText(
      '✓',
    );
    await expect(
      page.getByText(
        'Việc này cần theo dõi lâu dài hoặc đo kết quả? Có thể thêm plan bất cứ lúc nào, không bắt buộc.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xuất .md' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();
    const jump = page.getByRole('navigation', { name: 'Đi tới mục' });
    await expect(jump.getByRole('link')).toHaveText(['Group & task', 'Plan · tổng quan']);
    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();

    await page.getByRole('button', { name: new RegExp(LOBBY) }).click();
    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();
    await expect(jump.getByRole('link')).toHaveText([
      'Group & task',
      'Plan · tổng quan',
      'Nội dung template',
      'Vòng PDCA',
      'Nhật ký hằng ngày',
      'Lịch sử phiên bản',
    ]);
    await jump.getByRole('link', { name: 'Lịch sử phiên bản' }).click();
    await expect(page).toHaveURL(`${demo.url}/tasks#sec-history`);
  });

  test('filters logs and history by date, and exports the plan as markdown', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`${demo.url}/tasks`);
    const history = historyList(page);
    await expect(history.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true');

    await history.getByRole('button', { name: '7 ngày' }).click();
    await expect(history.getByLabel('Từ ngày')).toHaveValue('2026-11-14');
    await expect(history.getByLabel('Đến ngày')).toHaveValue('2026-11-20');
    await expect(history.getByText('Tìm thấy 4/4')).toBeVisible();
    await history.getByLabel('Từ ngày').fill('2026-11-19');
    await expect(history.getByText('Tìm thấy 2/4')).toBeVisible();
    await expect(history).not.toContainText('v12');
    await history.getByLabel('Đến ngày').fill('2026-11-18');
    await expect(history.getByText('Không có mục nào trong khoảng ngày này.')).toBeVisible();
    await history.getByRole('button', { name: 'Kỳ này' }).click();
    await expect(history.getByLabel('Từ ngày')).toHaveValue('2026-10-01');
    await expect(history.getByLabel('Đến ngày')).toHaveValue('2027-03-31');
    await history.getByRole('button', { name: 'Tháng này' }).click();
    await expect(history.getByLabel('Đến ngày')).toHaveValue('2026-11-30');

    await page.getByRole('button', { name: 'Xuất .md' }).click();
    await expect(page.getByRole('button', { name: 'Ẩn bản .md' })).toBeVisible();
    await expect(page.getByText('plan-giam-thoi-gian-vao-lobby-duoi-1-giay.md')).toBeVisible();
    const markdown = page.locator('pre');
    await expect(markdown).toContainText(`# ${LOBBY}`);
    await expect(markdown).toContainText(
      '> Group: Mission: Ra mắt v2 trước Tết · Template: Problem-driven + PDCA · Chu kỳ 2 · Pha: Do · Hạn: 15/12 · Phiên bản v14',
    );
    await expect(markdown).toContainText('- [ ] Lazy-load lịch sử ván _(đang làm)_');

    await page.getByRole('button', { name: 'Sao chép' }).click();
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toContain('## PDCA · Chu kỳ 2');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Tải về máy (.md)' }).click();
    expect((await download).suggestedFilename()).toBe('plan-giam-thoi-gian-vao-lobby-duoi-1-giay.md');
  });

  test('sorts the tasks of each group, the daily log and the versions', async ({ page }) => {
    await page.goto(`${demo.url}/tasks`);
    const groups = page.getByRole('region', { name: 'Group & task' });
    const due = groups.getByRole('button', {
      name: /^(Chuẩn hóa quy trình code review|Onboarding 2 bạn mới tháng 12|Gửi báo cáo tuần cho trưởng phòng)/,
    });
    await expect(groups.getByLabel('Sắp xếp')).toHaveValue('todo');
    await expect(due).toHaveText([/^Gửi báo cáo/, /^Chuẩn hóa/, /^Onboarding/]);
    await groups.getByLabel('Sắp xếp').selectOption('added');
    await expect(due).toHaveText([/^Chuẩn hóa/, /^Onboarding/, /^Gửi báo cáo/]);

    await logList(page).getByLabel('Sắp xếp').selectOption('asc');
    await expect(logList(page).locator('ol > li')).toHaveText([/^18\/11/, /^19\/11/]);

    await historyList(page).getByLabel('Sắp xếp').selectOption('asc');
    await expect(historyList(page).locator('ol > li:not([aria-hidden="true"])')).toHaveText([
      /^v11/,
      /^v12/,
      /^v13/,
      /^v14/,
    ]);
  });

  test('a daily log becomes a proposal that is edited, applied, undone and refreshed', async ({ page }) => {
    await page.goto(`${demo.url}/tasks`);
    await page
      .getByLabel('Hôm nay bạn đã làm gì cho task này')
      .fill('Xong lazy-load lịch sử ván, p50 còn 1,1s');
    await page.getByRole('button', { name: 'Gửi cho session' }).click();

    await expect(page.getByText('Đề xuất từ Planner')).toBeVisible();
    await expect(
      page.getByText(
        'Từ nhật ký: “Xong lazy-load lịch sử ván, p50 còn 1,1s” · sửa từng dòng trước khi áp dụng',
      ),
    ).toBeVisible();
    await expect(page.getByText('Chờ bạn duyệt', { exact: true })).toBeVisible();
    await expect(page.getByText(`Session ${LOBBY} · Planner (Sonnet 5.5) · chờ bạn duyệt`)).toBeVisible();
    await expect(page.getByLabel('Hôm nay bạn đã làm gì cho task này')).toHaveValue('');
    await expect(page.getByText('Đánh dấu xong (Plan): Lazy-load lịch sử ván')).toBeVisible();
    await expect(page.getByText('Đánh dấu xong (Do): Lazy-load lịch sử ván')).toBeVisible();
    await expect(page.getByLabel('Nội dung đề xuất')).toHaveCount(3);
    await expect(page.getByLabel('Nội dung đề xuất').nth(1)).toHaveValue('Ghi nhận số liệu: 1,1s');
    await expect(page.getByText('Do → Check')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Áp dụng 6 thay đổi' })).toBeVisible();

    // Untick a row, edit one, add one, remove one
    await page.getByRole('button', { name: 'Bỏ chọn dòng đề xuất' }).first().click();
    await expect(page.getByRole('button', { name: 'Áp dụng 5 thay đổi' })).toBeVisible();
    await page.getByLabel('Nội dung đề xuất').nth(1).fill('p50: 1,4s → 1,1s');
    await page.getByRole('button', { name: '+ Thêm dòng' }).click();
    await expect(page.getByLabel('Nội dung đề xuất')).toHaveCount(4);
    await expect(page.getByRole('button', { name: 'Áp dụng 5 thay đổi' })).toBeVisible();
    await page.getByLabel('Nội dung đề xuất').nth(3).fill('Viết ghi chú cho team');
    await page.getByLabel('Pha PDCA').nth(3).selectOption('P');
    await expect(page.getByRole('button', { name: 'Áp dụng 6 thay đổi' })).toBeVisible();
    await page.getByRole('button', { name: 'Bỏ dòng đề xuất' }).nth(4).click();
    await expect(page.getByRole('button', { name: 'Áp dụng 5 thay đổi' })).toBeVisible();

    // The edits survive a reload
    await page.reload();
    await expect(page.getByLabel('Nội dung đề xuất').nth(1)).toHaveValue('p50: 1,4s → 1,1s');
    await expect(page.getByRole('button', { name: 'Áp dụng 5 thay đổi' })).toBeVisible();

    await page.getByRole('button', { name: 'Áp dụng 5 thay đổi' }).click();
    await expect(page.getByText('Chờ bạn duyệt', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Phiên bản v15')).toBeVisible();
    await expect(page.getByText('+ PDCA · Chu kỳ 2 · Hạn 15/12')).toBeVisible();
    await expect(phaseCard(page, 'Đánh giá')).toContainText('Đang ở đây');
    await expect(phaseCard(page, 'Đánh giá')).toContainText('p50: 1,4s → 1,1s MỚI');
    await expect(phaseCard(page, 'Lập kế hoạch')).toContainText('Viết ghi chú cho team MỚI');
    await expect(page.getByText('MỚI', { exact: true })).toHaveCount(4);
    await expect(page.getByText('5 phiên bản')).toBeVisible();
    const history = historyList(page);
    await expect(history).toContainText('v1520/11 10:15Planner · bạn duyệt');
    await expect(history).toContainText('Áp dụng 5 thay đổi từ nhật ký 20/11');
    await expect(history.getByText('1–4 / 5')).toBeVisible();
    await history.getByRole('button', { name: 'Trang 2' }).click();
    await expect(history).toContainText('Áp dụng 2 thay đổi từ nhật ký 18/11');
    await history.getByRole('button', { name: 'Trang trước' }).click();
    await expect(page.getByText('PLANNER · BẠN ĐÃ DUYỆT')).toHaveCount(3);
    await expect(page.getByText('✓ Đánh dấu xong (Do): Lazy-load lịch sử ván')).toBeVisible();
    await expect(page.getByText('→ Chuyển pha sang Check')).toBeVisible();
    await expect(page.getByText(/logs\/plan\/plan_lobby-load_20261120\.md/)).toBeVisible();

    // Undo puts the plan back and cannot be undone itself
    await history.getByRole('button', { name: '↶ Hoàn tác' }).click();
    await expect(page.getByText('Phiên bản v16')).toBeVisible();
    await expect(history).toContainText('Hoàn tác v15');
    await expect(history).toContainText('Áp dụng 5 thay đổi từ nhật ký 20/11 (đã hoàn tác)');
    await expect(history.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(0);
    await expect(phaseCard(page, 'Thực hiện')).toContainText('Đang ở đây');
    await expect(page.getByText('MỚI', { exact: true })).toHaveCount(0);

    // A proposal goes stale when the plan changes, and can be refreshed or dropped
    await page.getByLabel('Hôm nay bạn đã làm gì cho task này').fill('Đang thử prefetch');
    await page.getByRole('button', { name: 'Gửi cho session' }).click();
    await expect(page.getByRole('button', { name: 'Áp dụng 2 thay đổi' })).toBeVisible();
    await expect(page.getByText('Làm mới đề xuất')).toHaveCount(0);
    await phaseCard(page, 'Cải tiến')
      .getByRole('button', { name: 'Trạng thái: chưa làm. Bấm để đổi' })
      .first()
      .click();
    await expect(
      page.getByText(
        '⚠ Plan đã thay đổi (v16 → v17) sau khi session đề xuất. Nên làm mới để session đọc bản mới nhất.',
      ),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Làm mới đề xuất' }).click();
    await expect(page.getByText('Làm mới đề xuất')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Áp dụng 2 thay đổi' })).toBeVisible();
    await page.getByRole('button', { name: 'Bỏ đề xuất' }).click();
    await expect(page.getByText('Chờ bạn duyệt', { exact: true })).toHaveCount(0);
    await expect(page.getByText(`Session ${LOBBY} · Planner (Sonnet 5.5) · sẵn sàng`)).toBeVisible();
    await expect(page.getByText('Đang thử prefetch', { exact: true })).toBeVisible();

    // The approved run is listed for the Agent & phase screen
    const runs = (await (await page.request.get(`${demo.url}/api/own-runs`)).json()) as {
      title: string;
      outputs: string[];
      end: string | null;
    }[];
    expect(runs.find((run) => run.end === 'Bạn đã duyệt · plan v15')).toMatchObject({
      title: `${LOBBY} · đề xuất từ nhật ký 20/11`,
      outputs: ['plan_lobby-load_20261120.md (v15)'],
    });
  });

  test('"Mở chu kỳ mới" proposes the open Act items as the next Plan', async ({ page }) => {
    await page.goto(`${demo.url}/tasks`);
    await page.getByRole('button', { name: /Chuẩn hóa quy trình code review/ }).click();
    await page.getByRole('button', { name: 'Mở chu kỳ mới (tùy chọn)' }).click();
    await expect(page.getByText('Đề xuất mở chu kỳ 2')).toBeVisible();
    await expect(
      page.getByText('Các mục ở Act được chuyển thành Plan của chu kỳ mới. Sửa hoặc bỏ dòng nếu cần.'),
    ).toBeVisible();
    await expect(page.getByLabel('Nội dung đề xuất')).toHaveValue('Đưa checklist vào template PR');
    await expect(page.getByText('Chu kỳ 1 → 2, bắt đầu lại từ Plan')).toBeVisible();
    await page.getByRole('button', { name: 'Áp dụng 2 thay đổi' }).click();

    await expect(page.getByRole('heading', { level: 3, name: 'Vòng PDCA · chu kỳ 2' })).toBeVisible();
    await expect(page.getByText('Phiên bản v7')).toBeVisible();
    await expect(phaseCard(page, 'Lập kế hoạch')).toContainText('Đang ở đây');
    await expect(phaseCard(page, 'Lập kế hoạch')).toContainText('Đưa checklist vào template PR MỚI');
    await expect(historyList(page)).toContainText('Mở chu kỳ 2 (1 mục Plan)');
    await expect(page.getByRole('button', { name: /Chuẩn hóa quy trình code review/ })).toContainText(
      'Problem · Plan0%',
    );
  });
});

test.describe('real data', () => {
  test('starts empty, then groups, tasks, checklist, plan, PDCA versions and undo work and persist', async ({
    page,
    context,
  }) => {
    await page.goto(`${real.url}/tasks`);
    await expect(page.getByText('Chưa có task nào · tạo group rồi thêm task để bắt đầu.')).toBeVisible();
    await expect(page.locator('header').getByText('0group', { exact: true })).toBeVisible();

    // Group and task
    await page.getByRole('button', { name: 'Tạo group' }).click();
    await page.getByLabel('Tên group').fill('Mission Q1');
    await page.getByLabel('Loại').selectOption('Mission');
    await page.getByRole('button', { name: 'Tạo', exact: true }).click();
    await expect(page.getByText('Mission Q1', { exact: true })).toBeVisible();
    await expect(page.getByText('0 task', { exact: true })).toBeVisible();
    await page.getByLabel('Tên task mới').fill('Giảm thời gian build');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(planTitle(page)).toHaveText('Giảm thời gian build');
    await expect(page.getByText('1 task', { exact: true })).toBeVisible();
    const taskButton = page.getByRole('button', { name: /Giảm thời gian build/ });
    await expect(taskButton).toHaveAttribute('aria-pressed', 'true');
    await expect(taskButton).toContainText('—Việc đơn · Chưa làm0%');

    // "Việc đơn": status, note, checklist
    await page.getByRole('radio', { name: 'Đang làm' }).click();
    await expect(page.getByRole('radio', { name: 'Đang làm' })).toHaveAttribute('aria-checked', 'true');
    await expect(taskButton).toContainText('Việc đơn · Đang làm50%');
    await page.getByLabel('Ghi chú').fill('Build hiện mất 9 phút');
    await page.getByLabel('Mục checklist mới').fill('Đo thời gian từng bước');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByLabel('Mục checklist mới').fill('Bật cache');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(page.getByText('Checklist 0/2')).toBeVisible();
    await page.getByRole('button', { name: 'Đánh dấu xong: Đo thời gian từng bước' }).click();
    await expect(page.getByText('Checklist 1/2')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Ghi chú')).toHaveValue('Build hiện mất 9 phút');
    await expect(page.getByText('Checklist 1/2')).toBeVisible();
    await expect(page.locator('header').getByText('1việc đơn', { exact: true })).toBeVisible();

    // Plan from a template
    await page.getByRole('button', { name: '+ Tạo plan theo template Problem-driven' }).click();
    await expect(page.getByText('Template · Problem-driven')).toBeVisible();
    await expect(page.getByText('Phiên bản v1')).toBeVisible();
    await expect(page.getByText('Chưa có · nhập nhật ký để session đề xuất nội dung')).toHaveCount(4);
    await expect(page.getByText('MỚI', { exact: true })).toHaveCount(2);
    await expect(page.getByText('1 phiên bản')).toBeVisible();
    const history = historyList(page);
    await expect(history).toContainText('Khởi tạo plan Problem-driven');
    await expect(page.locator('header').getByText('1task có plan', { exact: true })).toBeVisible();
    await expect(taskButton).toContainText('Problem · Plan0%');

    // PDCA: add, edit, change state, delete — each one is a version
    const doCard = phaseCard(page, 'Thực hiện');
    await doCard.getByRole('button', { name: '+ Thêm mục' }).click();
    await page.getByLabel('Nội dung mục mới').fill('Bật cache cho bước cài đặt');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(page.getByText('Phiên bản v2')).toBeVisible();
    await expect(history).toContainText('Thêm mục Do: Bật cache cho bước cài đặt');

    await doCard.getByRole('button', { name: 'Sửa: Bật cache cho bước cài đặt' }).click();
    await page.getByLabel('Sửa nội dung mục').fill('Bật cache npm');
    await page.getByRole('button', { name: 'Lưu' }).click();
    await expect(page.getByText('Phiên bản v3')).toBeVisible();
    await expect(history).toContainText('Sửa mục: Bật cache npm');

    await doCard.getByRole('button', { name: 'Trạng thái: chưa làm. Bấm để đổi' }).click();
    await expect(doCard.getByRole('button', { name: 'Trạng thái: đang làm. Bấm để đổi' })).toHaveText('●');
    await expect(history).toContainText('Đổi trạng thái (Do): Bật cache npm → đang làm');
    await doCard.getByRole('button', { name: 'Trạng thái: đang làm. Bấm để đổi' }).click();
    await expect(doCard.getByRole('button', { name: 'Trạng thái: xong. Bấm để đổi' })).toHaveText('✓');
    await expect(page.getByText('Phiên bản v5')).toBeVisible();
    await expect(page.getByText('Tiến độ 33%')).toBeVisible();

    await doCard.getByRole('button', { name: 'Xóa: Bật cache npm' }).click();
    await expect(page.getByText('Phiên bản v6')).toBeVisible();
    await expect(history).toContainText('Xóa mục Do: Bật cache npm');
    await expect(doCard).not.toContainText('Bật cache npm');
    await expect(page.getByText('6 phiên bản')).toBeVisible();
    await expect(history.getByText('1–4 / 6')).toBeVisible();

    // Undo brings the deleted item back
    await expect(history.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(1);
    await history.getByRole('button', { name: '↶ Hoàn tác' }).click();
    await expect(page.getByText('Phiên bản v7')).toBeVisible();
    await expect(doCard).toContainText('Bật cache npm');
    await expect(history).toContainText('Hoàn tác v6');
    await expect(history).toContainText('Xóa mục Do: Bật cache npm (đã hoàn tác)');
    await expect(history.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(0);

    // Everything is stored: a second tab and a restart see the same plan
    const second = await context.newPage();
    await second.goto(`${real.url}/tasks`);
    await expect(second.getByText('Phiên bản v7')).toBeVisible();
    await phaseCard(page, 'Cải tiến').getByRole('button', { name: '+ Thêm mục' }).click();
    await page.getByLabel('Nội dung mục mới').fill('Chu kỳ 2: tách bước test');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(second.getByText('Phiên bản v8')).toBeVisible({ timeout: 2000 });
    await second.close();

    await real.stop();
    await real.restart();
    await page.reload();
    await expect(planTitle(page)).toHaveText('Giảm thời gian build');
    await expect(page.getByText('Phiên bản v8')).toBeVisible();
    await expect(phaseCard(page, 'Thực hiện')).toContainText('Bật cache npm');

    // The approved plan is a file in the plan logs folder
    const files = readdirSync(path.join(real.home, 'logs', 'plan'));
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^plan_giam-thoi-gian-build_\d{8}\.md$/);
    const markdown = readFileSync(path.join(real.home, 'logs', 'plan', files[0] ?? ''), 'utf8');
    expect(markdown).toContain('# Giảm thời gian build');
    expect(markdown).toContain('Phiên bản v8');
    expect(markdown).toContain('- [ ] Chu kỳ 2: tách bước test');
  });

  test('with the Planner switched off a daily log is still saved, and the plan exports to the exports folder', async ({
    page,
  }) => {
    const off = await page.request.patch(`${real.url}/api/settings`, { data: { on: { planner: false } } });
    expect(off.ok()).toBe(true);
    await page.goto(`${real.url}/tasks`);
    await expect(page.getByText('Phiên bản v8')).toBeVisible();

    await page.getByLabel('Hôm nay bạn đã làm gì cho task này').fill('Bật cache npm, build còn 6 phút');
    await page.getByRole('button', { name: 'Gửi cho session' }).click();
    await expect(page.getByLabel('Hôm nay bạn đã làm gì cho task này')).toHaveValue('');
    await expect(page.getByText('Bật cache npm, build còn 6 phút', { exact: true })).toBeVisible();
    await expect(page.getByText(/Planner \(Sonnet 5\.5\) · sẵn sàng/)).toBeVisible();
    await expect(page.getByText('Chờ bạn duyệt')).toHaveCount(0);
    await expect(page.getByText('PLANNER · BẠN ĐÃ DUYỆT')).toHaveCount(0);
    await expect(page.getByText('Phiên bản v8')).toBeVisible();
    const runs = (await (await page.request.get(`${real.url}/api/own-runs`)).json()) as unknown[];
    expect(runs).toEqual([]);

    // New cycle from the open Act item, without any agent
    await page.getByRole('button', { name: 'Mở chu kỳ mới (tùy chọn)' }).click();
    await expect(page.getByLabel('Nội dung đề xuất')).toHaveValue('tách bước test');
    await page.getByRole('button', { name: 'Áp dụng 2 thay đổi' }).click();
    await expect(page.getByRole('heading', { level: 3, name: 'Vòng PDCA · chu kỳ 2' })).toBeVisible();
    await expect(historyList(page)).toContainText('Mở chu kỳ 2 (1 mục Plan)');

    await page.getByRole('button', { name: 'Xuất .md' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Tải về máy (.md)' }).click();
    expect((await download).suggestedFilename()).toBe('plan-giam-thoi-gian-build.md');
    const exported = path.join(real.home, 'exports', 'plan-giam-thoi-gian-build.md');
    await expect.poll(() => existsSync(exported)).toBe(true);
    expect(readFileSync(exported, 'utf8')).toContain('## PDCA · Chu kỳ 2');
  });

  test('a task added to a full group shows on its page, selected', async ({ page }) => {
    await page.goto(`${real.url}/tasks`);
    await page.getByRole('button', { name: 'Tạo group' }).click();
    await page.getByLabel('Tên group').fill('Hàng chờ');
    await page.getByRole('button', { name: 'Tạo', exact: true }).click();
    const groups = page.getByRole('region', { name: 'Group & task' });
    // The card of the new group: the innermost block with its toggle and its add form or add button.
    const card = groups
      .locator('div')
      .filter({ has: page.getByRole('button', { name: 'Thu gọn Hàng chờ' }) })
      .filter({
        has: page.getByLabel('Tên task mới').or(page.getByRole('button', { name: '+ Thêm task vào group' })),
      })
      .last();
    for (let n = 1; n <= 5; n++) {
      const title = `Việc ${n}`;
      // A new group opens with its add form; later tasks need the button.
      if (n > 1) await card.getByRole('button', { name: '+ Thêm task vào group' }).click();
      await page.getByLabel('Tên task mới').fill(title);
      await groups.getByRole('button', { name: 'Thêm', exact: true }).click();
      await expect(page.getByRole('button', { name: new RegExp(`^${title}`) })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    await expect(card.getByText('Task 5–5 / 5')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Việc 1/ })).toHaveCount(0);
  });
});

const BLOG_MD = [
  '# Viết blog kỹ thuật',
  '',
  '> Template: Purpose-driven + PDCA · Chu kỳ 1 · Pha: Do',
  '',
  '## Mục đích (Why)',
  'Chia sẻ kinh nghiệm với cộng đồng',
  '',
  '## Tiêu chí thành công',
  '- 12 bài mỗi năm',
  '- Mỗi bài từ 200 lượt đọc',
  '',
  '## PDCA · Chu kỳ 1',
  '',
  '### Plan (Lập kế hoạch)',
  '- [x] Chọn 12 chủ đề',
  '',
  '### Do (Thực hiện)',
  '- [ ] Viết bài về caching _(đang làm)_',
].join('\n');
const mdFile = (name: string, text: string) => ({
  name,
  mimeType: 'text/markdown',
  buffer: Buffer.from(text, 'utf8'),
});
const LONG_CHECK =
  'So sánh số bình luận trên mỗi PR trước và sau khi dùng checklist để biết checklist có giúp review nhanh hơn không';

test.describe('long plans and "Nhập .md"', () => {
  let fresh: TestServer;
  let disk: TestServer;
  test.beforeAll(async () => {
    fresh = await startTestServer(4122, { DEMO: '1' });
    disk = await startTestServer(4123);
  });
  test.afterAll(async () => {
    await fresh.dispose();
    await disk.dispose();
  });

  test('a long plan shows one idea per line and shortens PDCA items, with the full text on hover', async ({
    page,
  }) => {
    await page.goto(`${fresh.url}/tasks`);
    await page.getByRole('button', { name: /Chuẩn hóa quy trình code review/ }).click();

    const section = page.locator('#sec-frame > div').filter({ hasText: 'Hiện trạng (số liệu)' });
    await expect(section.locator('li')).toHaveText(['Chờ review 2,5 ngày', '41% PR sửa từ 3 vòng trở lên']);

    const long = phaseCard(page, 'Đánh giá').getByRole('button', { name: `Sửa: ${LONG_CHECK}` });
    await expect(long).toHaveAttribute('title', LONG_CHECK);
    const clamped = long.locator('span').first();
    await expect(clamped).toHaveCSS('-webkit-line-clamp', '3');
    expect(await clamped.evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true);
    await expect(long.locator('xpath=..')).toHaveCSS('background-color', 'rgb(22, 25, 32)');

    const heights = await Promise.all(
      ['Lập kế hoạch', 'Thực hiện', 'Đánh giá', 'Cải tiến'].map((vn) =>
        phaseCard(page, vn).evaluate((el) => Math.round(el.getBoundingClientRect().height)),
      ),
    );
    expect(new Set(heights).size).toBe(1);

    const bubble = page.getByText(/^Tổng hợp số liệu 2 tuần áp dụng checklist\./);
    await expect(bubble).toHaveCSS('white-space', 'pre-line');
    expect(await bubble.innerText()).toContain('\n');
    await expect(page.getByText('Chuẩn hóa quy trình code review', { exact: true }).first()).toHaveAttribute(
      'title',
      'Chuẩn hóa quy trình code review',
    );
    await page.screenshot({ path: 'test-results/tasks-long-plan.png', fullPage: true });

    await page.getByRole('button', { name: /Onboarding 2 bạn mới tháng 12/ }).click();
    const criteria = page.locator('#sec-frame > div').filter({ hasText: 'Tiêu chí thành công' });
    await expect(criteria.locator('li')).toHaveText([
      'Khảo sát cuối tuần 2 đạt từ 4/5',
      'Setup môi trường không quá 1 ngày',
    ]);
  });

  test('an edited export is imported over the plan, undone, and a file it cannot take is explained', async ({
    page,
  }) => {
    await page.goto(`${fresh.url}/tasks`);
    await page.getByRole('button', { name: /Giảm thời gian vào lobby/ }).click();
    await page.getByRole('button', { name: 'Xuất .md' }).click();
    const exported = (await page.locator('pre').textContent()) ?? '';
    const edited = exported.replace(
      '### Act (Cải tiến)\n',
      '### Act (Cải tiến)\n- [ ] Viết tài liệu cho endpoint bootstrap\n',
    );
    expect(edited).not.toBe(exported);
    const choose = (name: string, text: string) =>
      page.getByLabel('Nhập .md — chọn file plan').setInputFiles(mdFile(name, text));

    await choose('plan-lobby.md', edited);
    await expect(page.getByText('Phiên bản v15', { exact: true })).toBeVisible();
    await expect(phaseCard(page, 'Cải tiến')).toContainText('Viết tài liệu cho endpoint bootstrap');
    await expect(page.getByText('Tiến độ 46%')).toBeVisible();
    await expect(page.getByText('p50 2,8s · p95 5,1s · tỉ lệ thoát 18%', { exact: true })).toBeVisible();
    await expect(historyList(page)).toContainText('Nhập plan từ plan-lobby.md');
    await expect(page.locator('pre')).toContainText('Phiên bản v15');

    await page.getByRole('button', { name: '↶ Hoàn tác' }).click();
    await expect(page.getByText('Phiên bản v16', { exact: true })).toBeVisible();
    await expect(phaseCard(page, 'Cải tiến')).not.toContainText('Viết tài liệu cho endpoint bootstrap');

    // The export of the plan as it is now has nothing new.
    await choose('plan-lobby.md', exported);
    await expect(page.getByRole('alert')).toContainText(
      'Plan trong file giống plan hiện tại, không có gì để nhập',
    );
    await expect(page.getByText('Phiên bản v16', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đóng' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);

    await choose('ghi-chu.md', 'Ghi chú linh tinh, không có tiêu đề');
    await expect(page.getByRole('alert')).toContainText('File không có nội dung plan');
    await choose('plan-blog.md', BLOG_MD);
    await expect(page.getByRole('alert')).toContainText(
      'File là plan Purpose-driven, plan của task này là Problem-driven. Template không đổi sau khi tạo.',
    );
    await expect(page.getByText('Phiên bản v16', { exact: true })).toBeVisible();
  });

  test('a PDCA item longer than 3.000 characters is refused with the reason, and the editor stays open', async ({
    page,
  }) => {
    await page.goto(`${fresh.url}/tasks`);
    await page.getByRole('button', { name: /Chuẩn hóa quy trình code review/ }).click();
    const plan = phaseCard(page, 'Lập kế hoạch');
    await plan.getByRole('button', { name: '+ Thêm mục' }).click();
    await plan.getByLabel('Nội dung mục mới').fill('x'.repeat(3001));
    await plan.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Mục dài tối đa 3.000 ký tự');
    await expect(plan.getByLabel('Nội dung mục mới')).toBeVisible();

    const ok = 'y'.repeat(2000);
    await plan.getByLabel('Nội dung mục mới').fill(ok);
    await plan.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(plan.getByRole('button', { name: `Sửa: ${ok}` })).toBeVisible();
    await expect(plan.getByLabel('Nội dung mục mới')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a "việc đơn" becomes a plan from a markdown file, kept on disk and after a restart', async ({
    page,
  }) => {
    await page.goto(`${disk.url}/tasks`);
    await page.getByRole('button', { name: 'Tạo group' }).click();
    await page.getByLabel('Tên group').fill('Phát triển bản thân');
    await page.getByLabel('Loại').selectOption('Cá nhân');
    await page.getByRole('button', { name: 'Tạo', exact: true }).click();
    await page.getByLabel('Tên task mới').fill('Viết blog kỹ thuật');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await expect(planTitle(page)).toHaveText('Viết blog kỹ thuật');
    const choose = (name: string, text: string, label = 'Nhập .md — chọn file plan') =>
      page.getByLabel(label).setInputFiles(mdFile(name, text));

    // The hidden file input shows where the keyboard is: its label gets an outline while it has focus.
    const pick = page.getByLabel('+ Nhập plan có sẵn (.md) — chọn file plan');
    const pickLabel = page.locator('label.dc-file').filter({ hasText: '+ Nhập plan có sẵn (.md)' });
    await expect(pickLabel).toHaveCSS('outline-style', 'none');
    await pick.focus();
    await expect(pickLabel).toHaveCSS('outline-style', 'solid');
    await expect(pickLabel).toHaveCSS('outline-color', 'rgb(127, 178, 255)');
    await choose('plan-blog.md', BLOG_MD, '+ Nhập plan có sẵn (.md) — chọn file plan');
    await expect(page.getByText('Template · Purpose-driven')).toBeVisible();
    await expect(page.getByText('Phiên bản v1')).toBeVisible();
    await expect(page.getByText('Chia sẻ kinh nghiệm với cộng đồng')).toBeVisible();
    await expect(page.locator('#sec-frame li')).toHaveText(['12 bài mỗi năm', 'Mỗi bài từ 200 lượt đọc']);
    const doCard = phaseCard(page, 'Thực hiện');
    await expect(doCard).toContainText('Đang ở đây');
    await expect(doCard.getByRole('button', { name: 'Trạng thái: đang làm. Bấm để đổi' })).toHaveText('●');
    await expect(historyList(page)).toContainText('Nhập plan từ plan-blog.md');
    await expect(page.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(0);

    const folder = path.join(disk.home, 'logs', 'plan');
    const files = readdirSync(folder).filter((name) => /^plan_viet-blog-ky-thuat_\d{8}\.md$/.test(name));
    expect(files).toHaveLength(1);
    const file = files[0] ?? '';
    const written = readFileSync(path.join(folder, file), 'utf8');
    expect(written).toContain('## Tiêu chí thành công\n- 12 bài mỗi năm\n- Mỗi bài từ 200 lượt đọc');

    // Edit the file the app wrote and bring it back.
    const changed = written.replace(
      '- [ ] Viết bài về caching _(đang làm)_',
      '- [x] Viết bài về caching\n- [ ] Viết bài về queue',
    );
    expect(changed).not.toBe(written);
    await choose(file, changed);
    await expect(page.getByText('Phiên bản v2')).toBeVisible();
    await expect(historyList(page)).toContainText(`Nhập plan từ ${file}`);
    await expect(doCard).toContainText('Viết bài về queue');
    await expect(doCard.getByRole('button', { name: 'Trạng thái: xong. Bấm để đổi' })).toHaveText('✓');
    await expect(page.getByRole('button', { name: '↶ Hoàn tác' })).toHaveCount(1);

    await disk.stop();
    await disk.restart();
    await page.reload();
    await expect(page.getByText('Phiên bản v2')).toBeVisible();
    await expect(phaseCard(page, 'Thực hiện')).toContainText('Viết bài về queue');
  });
});

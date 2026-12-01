import { expect, test, type Locator, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;
let flows: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4130, { DEMO: '1' });
  // A second demo server for the tests that change meetings, so the first one keeps the design's state.
  flows = await startTestServer(4131, { DEMO: '1' });
  real = await startTestServer(4132);
});
test.afterAll(async () => {
  await demo.dispose();
  await flows.dispose();
  await real.dispose();
});

const list = (page: Page): Locator => page.getByRole('region', { name: /Tất cả cuộc họp trong kỳ/ });
const detail = (page: Page): Locator => page.getByRole('complementary');
const kpi = (page: Page, label: string): Locator =>
  page.getByRole('region', { name: 'Thống kê' }).locator('> div').filter({ hasText: label });
/** The row of the list (meeting button plus its actions) that holds the given title. */
const row = (page: Page, title: string): Locator =>
  list(page)
    .locator('div')
    .filter({ has: page.getByRole('button', { name: title }) })
    .last();

test.describe('demo data', () => {
  test('shows the Meetings screen of the design', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lịch họp');
    await expect(
      page.getByText(
        'Kỳ FY2026_2nd · 10/2026 – 03/2027 · đồng bộ từ Teams · họp bạn tạo: lấy transcript tự động · họp người khác tạo: bạn tải transcript tay',
      ),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lấy transcript các cuộc họp bạn tạo (1)' })).toBeVisible();

    const banner = page.getByRole('alert');
    await expect(banner).toContainText(
      '1 cuộc họp không lấy được transcript. Bạn tải file transcript tay giúp mình, mình sẽ làm tiếp các bước còn lại.',
    );
    await expect(banner.getByRole('button', { name: 'Xem cuộc họp cần tải tay' })).toBeVisible();

    for (const [label, value, sub] of [
      ['Cuộc họp tuần này', '11', 'tuần 16–20/11'],
      ['Cần xử lý log', '3', 'chờ lấy tự động hoặc chờ bạn tải tay'],
      ['Đang xử lý', '0', 'lấy · sửa chính tả · phân loại'],
      ['Đã có log', '16', 'transcript hoặc note'],
      ['Đã bỏ qua', '3', 'có thể bổ sung sau'],
    ] as const) {
      await expect(kpi(page, label)).toHaveText(`${label}${value}${sub}`);
    }

    // Week calendar: the week of "today" (20/11), its legend, its blocks and the now-line.
    const week = page.getByRole('region', { name: 'Tuần 16/11 – 20/11' });
    await expect(week).toBeVisible();
    for (const label of [
      'Sắp họp',
      'Chờ lấy log',
      'Chờ bạn tải tay',
      'Đang xử lý',
      'Không lấy được',
      'Hoàn tất',
      'Dùng note thay log',
      'Đã bỏ qua',
    ]) {
      await expect(week.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(week.getByText('T6', { exact: true })).toBeVisible();
    await expect(week.getByText('08:00')).toBeVisible();
    await expect(week.getByText('17:00')).toBeVisible();
    await expect(week.getByRole('button')).toHaveCount(2 + 11);
    const failedBlock = week.getByRole('button', { name: 'Họp team mobile & backend 15:00, Không lấy được' });
    await expect(failedBlock).toHaveAttribute('aria-pressed', 'true');
    await expect(failedBlock).toHaveCSS('top', `${(15 - 8) * 48 + 1}px`);
    await expect(failedBlock).toHaveCSS('height', '45px');
    await expect(failedBlock).toContainText('15:00 · Không lấy được');
    await expect(week.getByRole('button', { name: 'Daily standup 09:00, Chờ lấy log' })).toHaveCSS(
      'height',
      '22px',
    );

    // List: filter tabs with counts, month groups, pager.
    await expect(
      page.getByRole('heading', { level: 2, name: 'Tất cả cuộc họp trong kỳ · 29' }),
    ).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Lọc trạng thái' }).getByRole('tab')).toHaveText([
      'Tất cả 29',
      'Cần xử lý 3',
      'Đã có log 16',
      'Đã bỏ qua 3',
      'Sắp họp 7',
    ]);
    await expect(page.getByRole('tab', { name: 'Tất cả 29' })).toHaveAttribute('aria-selected', 'true');
    await expect(list(page).getByText('Tháng 11/2026 · 8 cuộc họp')).toBeVisible();
    await expect(row(page, 'Demo khách hàng v2')).toContainText('27/11');
    await expect(row(page, 'Demo khách hàng v2')).toContainText('14:00–15:30');
    await expect(row(page, 'Demo khách hàng v2')).toContainText('Người tạo: PM');
    await expect(
      row(page, 'Daily standup').getByRole('button', { name: 'Lấy transcript', exact: true }),
    ).toBeVisible();
    await expect(
      row(page, 'Daily standup').getByRole('button', { name: 'Bỏ qua log', exact: true }),
    ).toBeVisible();
    await expect(list(page).getByText('Hiển thị 22–29 / 29')).toBeVisible();
    await expect(list(page).getByLabel('Sắp xếp')).toHaveValue('asc');
    for (const label of ['Tuần này', 'Tháng 11', 'Tháng 10', 'Cả kỳ']) {
      await expect(list(page).getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await expect(page.getByLabel('Từ ngày')).toHaveAttribute('min', '2026-10-01');
    await expect(page.getByLabel('Đến ngày')).toHaveAttribute('max', '2027-03-31');

    // Detail panel: the meeting whose transcript could not be fetched.
    const panel = detail(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Họp team mobile & backend');
    await expect(panel.getByText('18/11/2026 · 15:00–16:00 · 6 người · người tạo: Bạn')).toBeVisible();
    for (const step of ['Đã họp', 'Lấy transcript', 'Sửa chính tả', 'Phân loại']) {
      await expect(panel.getByText(step, { exact: true })).toBeVisible();
    }
    await expect(panel.getByText('không lấy được', { exact: true })).toBeVisible();
    await expect(panel.getByText('KHÔNG LẤY ĐƯỢC TRANSCRIPT')).toBeVisible();
    await expect(
      panel.getByText(
        'Cuộc họp không bật transcript nên Teams không có bản ghi để lấy. Bạn tải file tay (nếu có ghi lại bằng cách khác), hoặc bỏ qua và ghi note thay log.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('Tải file tay', { exact: true })).toBeVisible();
    await expect(panel.getByLabel('Chọn file transcript')).toHaveAttribute('accept', '.vtt,.docx,.txt,.md');
    await expect(panel.getByRole('button', { name: 'Bỏ qua log', exact: true })).toBeVisible();
    await expect(panel.getByRole('tablist')).toHaveCount(0);

    // The count of meetings waiting for a log sits next to "Lịch họp" in the navigation.
    const navLink = page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', {
      name: /Lịch họp/,
    });
    await expect(navLink).toHaveText('Lịch họp3');

    await page.screenshot({ path: 'test-results/meetings-demo.png', fullPage: true });
  });

  test('selecting a meeting shows its log, full and summary', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await page.getByRole('button', { name: 'Design review: màn hình kết quả 14:00, Hoàn tất' }).click();

    const panel = detail(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Design review: màn hình kết quả');
    await expect(panel.getByText('16/11/2026 · 14:00–15:00 · 5 người · người tạo: Bạn')).toBeVisible();
    await expect(panel.getByText('HOÀN TẤT', { exact: true })).toBeVisible();
    await expect(panel.getByText('9 lỗi đã sửa')).toBeVisible();
    await expect(panel.getByText('meeting/', { exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Xem log' })).toBeVisible();

    await expect(panel.getByRole('tab', { name: 'Bản đầy đủ (đã sửa chính tả)' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(
      panel.getByText('Bản đầy đủ · logs/meeting/meeting_design-review-man-hinh-ket-qua_20261116.md'),
    ).toBeVisible();
    await expect(
      panel.getByText('[00:00:10] Bạn: Hôm nay mình review thiết kế màn hình kết quả ván chơi.'),
    ).toBeVisible();
    await expect(panel.getByText('[00:09:12] QA: Mình cần test case')).toBeVisible();
    await expect(
      panel.getByText(
        'Đã sửa 9 lỗi chính tả và nhận dạng giọng nói · giữ nguyên tên người nói và mốc thời gian.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('PHÂN LOẠI', { exact: true })).toBeVisible();
    for (const tag of ['Loại: meeting', 'logs/meeting/', 'Nguồn: Teams', 'PROJ-148']) {
      await expect(panel.getByText(tag, { exact: true })).toBeVisible();
    }
    await panel.screenshot({ path: 'test-results/meetings-detail-full.png' });

    await panel.getByRole('tab', { name: 'Bản tóm tắt' }).click();
    await expect(
      panel.getByText(
        'Bản tóm tắt · logs/meeting/meeting_design-review-man-hinh-ket-qua_20261116_summary.md',
      ),
    ).toBeVisible();
    for (const title of ['Ý CHÍNH', 'QUYẾT ĐỊNH', 'ACTION', 'LIÊN QUAN']) {
      await expect(panel.getByText(title, { exact: true })).toBeVisible();
    }
    await expect(panel.getByText('• Minh Anh: tách RoleBadge · hạn 20/11')).toBeVisible();
    await expect(panel.getByText('QUYẾT ĐỊNH', { exact: true })).toHaveCSS('color', 'rgb(95, 212, 156)');
    await expect(panel.getByText('[00:00:10]')).toHaveCount(0);
    await panel.screenshot({ path: 'test-results/meetings-detail-summary.png' });

    // A note used instead of a log, on a meeting organised by someone else.
    await page.getByRole('button', { name: 'Tuần trước' }).click();
    await page.getByRole('button', { name: 'Họp khách hàng: yêu cầu v2 10:00, Dùng note thay log' }).click();
    await expect(panel.getByText('11/11/2026 · 10:00–11:00 · 6 người · người tạo: PM')).toBeVisible();
    await expect(panel.getByText('DÙNG NOTE THAY LOG')).toBeVisible();
    await expect(panel.getByText('Ý CHÍNH (TỪ NOTE)')).toBeVisible();
    await expect(
      panel.getByText('• Khách hàng muốn ưu tiên màn hình kết quả, chốt demo ngày 27/11.'),
    ).toBeVisible();
    await expect(panel.getByText('Nguồn: note', { exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Bổ sung log' })).toBeVisible();
    await panel.getByRole('tab', { name: 'Bản đầy đủ (đã sửa chính tả)' }).click();
    await expect(panel.getByText('[note] Bạn: Khách hàng muốn ưu tiên')).toBeVisible();
    await expect(panel.getByText('Note đã được sửa chính tả trước khi lưu.')).toBeVisible();
  });

  test('messages for meetings that wait for you, by organiser', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    const panel = detail(page);

    await page
      .getByRole('button', { name: 'Lookback sprint 23 · theo dõi action 16:00, Chờ bạn tải tay' })
      .click();
    await expect(panel.getByText('CHỜ BẠN TẢI TRANSCRIPT')).toBeVisible();
    await expect(
      panel.getByText(
        'Bạn không phải người tạo cuộc họp này (người tạo: Team Lead) nên không lấy tự động được. Tải transcript từ Teams (Recap → Transcript → Download) hoặc xin người tạo gửi file, rồi tải lên đây. Mình sẽ làm tiếp bước sửa chính tả và phân loại.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('Tải transcript', { exact: true })).toBeVisible();
    await expect(panel.getByText('chờ bạn tải file')).toBeVisible();
    await expect(panel.getByText('Tải file transcript', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Daily standup 09:00, Chờ lấy log' }).click();
    await expect(panel.getByText('CHỜ LẤY LOG')).toBeVisible();
    await expect(
      panel.getByText(
        'Cuộc họp đã kết thúc. Bấm “Lấy transcript” để lấy từ Teams, hoặc “Bỏ qua log” nếu không cần lưu log.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('chờ bạn bấm')).toBeVisible();

    await page.getByRole('button', { name: '1on1 với Team Lead 14:00, Sắp họp' }).click();
    await expect(panel.getByText('CHƯA HỌP · NGƯỜI KHÁC TẠO')).toBeVisible();
    await expect(
      panel.getByText(
        'Người tạo: Team Lead. Sau khi họp, mình sẽ nhắc bạn tải transcript tay vì không lấy tự động được.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('sẽ tải tay')).toBeVisible();
    await expect(panel.getByRole('button')).toHaveCount(0);

    await page.getByRole('button', { name: 'Sprint Review 23 10:30, Sắp họp' }).click();
    await expect(panel.getByText('CHƯA HỌP', { exact: true })).toBeVisible();
    await expect(
      panel.getByText('Cuộc họp chưa diễn ra. Sau khi họp xong, mình sẽ nhắc bạn lấy transcript.'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Daily standup 09:00, Đã bỏ qua' }).click();
    await expect(panel.getByText('ĐÃ BỎ QUA')).toBeVisible();
    await expect(
      panel.getByText('Cuộc họp này không có log. Bạn có thể bấm “Bổ sung log” bất cứ lúc nào.'),
    ).toBeVisible();
  });

  test('browses weeks', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await page.getByRole('button', { name: 'Tuần trước' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Tuần 09/11 – 13/11' })).toBeVisible();
    await expect(kpi(page, 'Cuộc họp tuần này')).toHaveText('Cuộc họp tuần này7tuần 09–13/11');
    await expect(page.getByRole('button', { name: 'Sharing AIDD 15:00, Hoàn tất' })).toHaveCSS(
      'height',
      `${1.5 * 48 - 3}px`,
    );

    await page.getByRole('button', { name: 'Tuần sau' }).click();
    await page.getByRole('button', { name: 'Tuần sau' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Tuần 23/11 – 27/11' })).toBeVisible();
    await expect(kpi(page, 'Cuộc họp tuần này')).toHaveText('Cuộc họp tuần này4tuần 23–27/11');
    await expect(page.getByRole('button', { name: 'Demo khách hàng v2 14:00, Sắp họp' })).toBeVisible();
  });

  test('filters by status, searches by name and by date', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await page.getByRole('tab', { name: 'Cần xử lý 3' }).click();
    await expect(page.getByRole('tab', { name: 'Cần xử lý 3' })).toHaveAttribute('aria-selected', 'true');
    await expect(list(page).getByText('Tháng 11/2026 · 3 cuộc họp')).toBeVisible();
    await expect(list(page).getByText('Hiển thị')).toHaveCount(0);
    await expect(row(page, 'Họp team mobile & backend')).toContainText('Không lấy được');

    await page.getByRole('tab', { name: 'Đã bỏ qua 3' }).click();
    await expect(list(page).getByText('Tháng 10/2026 · 1 cuộc họp')).toBeVisible();
    await expect(
      row(page, 'Họp khách hàng tháng 10').getByRole('button', { name: 'Bổ sung log' }),
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Tất cả 29' }).click();
    await page.getByLabel('Tìm theo tên').fill('sprint');
    await expect(list(page).getByText('Tìm thấy 6 cuộc họp')).toBeVisible();
    await expect(list(page).getByText('Sprint planning 24')).toBeVisible();
    await expect(list(page).getByText('Demo khách hàng v2')).toHaveCount(0);

    await page.getByLabel('Tìm theo tên').fill('');
    await list(page).getByRole('button', { name: 'Tháng 10', exact: true }).click();
    await expect(list(page).getByRole('button', { name: 'Tháng 10', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel('Từ ngày')).toHaveValue('2026-10-01');
    await expect(page.getByLabel('Đến ngày')).toHaveValue('2026-10-31');
    await expect(list(page).getByText('Tìm thấy 3 cuộc họp · 01/10 → 31/10')).toBeVisible();
    await expect(list(page).getByText('Tháng 10/2026 · 3 cuộc họp')).toBeVisible();

    await list(page).getByRole('button', { name: 'Tuần này', exact: true }).click();
    await expect(list(page).getByText('Tìm thấy 11 cuộc họp · 16/11 → 20/11')).toBeVisible();
    await page.getByLabel('Đến ngày').fill('2026-11-17');
    await expect(list(page).getByText('Tìm thấy 4 cuộc họp · 16/11 → 17/11')).toBeVisible();

    await list(page).getByRole('button', { name: 'Cả kỳ', exact: true }).click();
    await expect(list(page).getByText('Tìm thấy')).toHaveCount(0);
    await page.getByLabel('Tìm theo tên').fill('không có cuộc họp nào tên thế này');
    await expect(list(page).getByText('Không có cuộc họp nào ở trạng thái này.')).toBeVisible();
    await expect(
      list(page).getByText(' cuộc họp', { exact: false }).filter({ hasText: 'Tháng' }),
    ).toHaveCount(0);
  });

  test('opens the list at today, pages through it and sorts it both ways', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    const rows = list(page).getByRole('button', { name: /^\d{2}\/\d{2}/ });
    const pageButton = (n: number) => list(page).getByRole('button', { name: `Trang ${n}`, exact: true });

    // The page that starts at today's first meeting, not the far end of the period.
    await expect(list(page).getByText('Hiển thị 22–29 / 29')).toBeVisible();
    await expect(pageButton(4)).toHaveAttribute('aria-current', 'page');
    await expect(rows).toHaveCount(8);
    await expect(rows.first()).toContainText('20/11');
    await expect(rows.first()).toContainText('Daily standup');
    await expect(rows.last()).toContainText('Demo khách hàng v2');

    await list(page).getByRole('button', { name: 'Trang trước' }).click();
    await expect(list(page).getByText('Hiển thị 14–21 / 29')).toBeVisible();
    await expect(list(page).getByText('Sprint Review 22')).toBeVisible();
    await pageButton(1).click();
    await expect(list(page).getByText('Hiển thị 1–5 / 29')).toBeVisible();
    await expect(list(page).getByText('Tháng 10/2026 · 3 cuộc họp')).toBeVisible();
    await expect(list(page).getByText('Tháng 11/2026 · 2 cuộc họp')).toBeVisible();

    // Changing the filter returns to the page that starts at today.
    await page.getByRole('tab', { name: 'Đã có log 16' }).click();
    await expect(list(page).getByText('Hiển thị 9–16 / 16')).toBeVisible();

    await page.getByRole('tab', { name: 'Tất cả 29' }).click();
    await list(page).getByLabel('Sắp xếp').selectOption('desc');
    await expect(list(page).getByText('Hiển thị 5–12 / 29')).toBeVisible();
    await expect(pageButton(2)).toHaveAttribute('aria-current', 'page');
    await expect(rows.first()).toContainText('Tech sync · kiến trúc thông báo');
    await expect(rows.nth(3)).toContainText('Daily standup');
    await pageButton(1).click();
    await expect(list(page).getByText('Hiển thị 1–4 / 29')).toBeVisible();
    await expect(rows.first()).toContainText('Demo khách hàng v2');
  });

  test('the banner leads to the meeting that needs a manual upload', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await page.getByRole('button', { name: 'Design review: màn hình kết quả 14:00, Hoàn tất' }).click();
    await page.getByRole('button', { name: 'Tuần sau' }).click();

    await page.getByRole('button', { name: 'Xem cuộc họp cần tải tay' }).click();
    await expect(page.getByRole('tab', { name: 'Cần xử lý 3' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Tuần 16/11 – 20/11' })).toBeVisible();
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Họp team mobile & backend');
  });

  test('the section list jumps to a section', async ({ page }) => {
    await page.goto(`${demo.url}/meetings`);
    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();
    const jump = page.getByRole('navigation', { name: 'Đi tới mục' });
    await expect(jump.getByRole('link')).toHaveText([
      'Thống kê',
      'Lịch tuần',
      'Danh sách cuộc họp',
      'Chi tiết cuộc họp',
    ]);
    await jump.getByRole('link', { name: 'Danh sách cuộc họp' }).click();
    await expect(page).toHaveURL(`${demo.url}/meetings#list-title`);
    await expect(page.getByRole('heading', { level: 2, name: /Tất cả cuộc họp trong kỳ/ })).toBeInViewport();
  });
});

test.describe('flows on demo data', () => {
  test.describe.configure({ mode: 'serial' });

  test('uploading a transcript file runs the remaining steps and stores the log', async ({ page }) => {
    await page.goto(`${flows.url}/meetings`);
    await page.getByRole('tab', { name: 'Cần xử lý 3' }).click();
    const lookback = row(page, 'Lookback sprint 23 · theo dõi action');
    await lookback.getByRole('button', { name: 'Lookback sprint 23 · theo dõi action' }).click();
    const panel = detail(page);
    await expect(panel.getByText('CHỜ BẠN TẢI TRANSCRIPT')).toBeVisible();

    await panel.getByLabel('Chọn file transcript').setInputFiles({
      name: 'lookback-23.vtt',
      mimeType: 'text/vtt',
      buffer: Buffer.from(
        'WEBVTT\n\n00:00:05.000 --> 00:00:09.000\n<v Team Lead>Mình xem lại action của sprint 23.</v>\n',
      ),
    });

    await expect(panel.getByText('ĐANG SỬA CHÍNH TẢ')).toBeVisible();
    await expect(kpi(page, 'Đang xử lý')).toContainText('1');
    await expect(panel.getByText('ĐANG PHÂN LOẠI', { exact: true })).toBeVisible();
    await expect(panel.getByText('HOÀN TẤT · TẢI TAY')).toBeVisible();
    await expect(
      panel.getByText(
        'Đã nhận file lookback-23.vtt và chạy tiếp các bước. Đã lưu bản đầy đủ và bản tóm tắt.',
      ),
    ).toBeVisible();
    await expect(panel.getByText('tải tay', { exact: true })).toBeVisible();
    await expect(
      panel.getByText('Bản đầy đủ · logs/meeting/meeting_lookback-sprint-23-theo-doi-action_20261119.md'),
    ).toBeVisible();
    await expect(
      panel.getByText('[00:00:08] Bạn: Bắt đầu buổi lookback sprint 23 · theo dõi action.'),
    ).toBeVisible();
    await expect(panel.getByText('Nguồn: tải tay', { exact: true })).toBeVisible();
    await expect(kpi(page, 'Đã có log')).toContainText('17');
    await expect(kpi(page, 'Cần xử lý log')).toContainText('2');
    await expect(kpi(page, 'Đang xử lý')).toContainText('0');
    await expect(page.getByRole('tab', { name: 'Cần xử lý 2' })).toBeVisible();
  });

  test('skipping a log with a note uses the note as the log; without a note the meeting is skipped', async ({
    page,
  }) => {
    await page.goto(`${flows.url}/meetings`);
    const panel = detail(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Họp team mobile & backend');

    await panel.getByRole('button', { name: 'Bỏ qua log' }).click();
    await expect(
      panel.getByText('Bỏ qua log cuộc họp này. Bạn có cần ghi note thay cho log không?'),
    ).toBeVisible();
    await expect(
      panel.getByText('Nếu có, note sẽ được sửa chính tả, phân loại và dùng như log của cuộc họp.'),
    ).toBeVisible();
    await panel.getByRole('button', { name: 'Hủy' }).click();
    await expect(panel.getByText('Bạn có cần ghi note thay cho log không?')).toHaveCount(0);

    await panel.getByRole('button', { name: 'Bỏ qua log' }).click();
    await panel.getByRole('button', { name: 'Có, ghi note' }).click();
    const note = panel.getByLabel('Note thay cho log');
    await expect(note).toHaveAttribute(
      'placeholder',
      'VD: Chốt demo cho khách hàng ngày 27/11, ưu tiên màn hình kết quả…',
    );
    // An empty note is not saved.
    await panel.getByRole('button', { name: 'Lưu note và dùng thay log' }).click();
    await expect(note).toBeVisible();
    await note.fill(
      'Chốt tách API đăng nhập cho mobile, backend làm trước ngày 25/11.\n- Mobile làm sau khi API xong',
    );
    await panel.getByRole('button', { name: 'Lưu note và dùng thay log' }).click();

    await expect(panel.getByText('DÙNG NOTE THAY LOG')).toBeVisible();
    await expect(panel.getByRole('tab', { name: 'Bản tóm tắt' })).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByText('Ý CHÍNH (TỪ NOTE)')).toBeVisible();
    // Each line of the note is its own item of the summary (they were joined into one).
    await expect(
      panel.getByText('• Chốt tách API đăng nhập cho mobile, backend làm trước ngày 25/11.', { exact: true }),
    ).toBeVisible();
    await expect(panel.getByText('• Mobile làm sau khi API xong', { exact: true })).toBeVisible();
    await expect(panel.getByText('note thay log', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // "Bổ sung log" puts the meeting back in the queue, and the note is offered again in the form.
    await panel.getByRole('button', { name: 'Bổ sung log' }).click();
    await expect(panel.getByText('CHỜ LẤY LOG')).toBeVisible();
    await panel.getByRole('button', { name: 'Bỏ qua log' }).click();
    await panel.getByRole('button', { name: 'Có, ghi note' }).click();
    await expect(panel.getByLabel('Note thay cho log')).toHaveValue(
      'Chốt tách API đăng nhập cho mobile, backend làm trước ngày 25/11.\n- Mobile làm sau khi API xong',
    );
    await panel.getByRole('button', { name: 'Hủy' }).click();

    await panel.getByRole('button', { name: 'Bỏ qua log' }).click();
    await panel.getByRole('button', { name: 'Không, bỏ qua luôn' }).click();
    await expect(panel.getByText('ĐÃ BỎ QUA')).toBeVisible();
    await expect(kpi(page, 'Đã bỏ qua')).toContainText('4');
  });

  test('fetching a transcript: "Teams not ready" first, then the log after "Thử lại"', async ({ page }) => {
    await page.goto(`${flows.url}/meetings`);
    await page.getByRole('button', { name: 'Daily standup 09:00, Chờ lấy log' }).click();
    const panel = detail(page);
    await expect(panel.getByText('CHỜ LẤY LOG')).toBeVisible();
    await page.getByRole('button', { name: 'Lấy transcript các cuộc họp bạn tạo (1)' }).click();

    await expect(panel.getByText('ĐANG LẤY TRANSCRIPT')).toBeVisible();
    await expect(
      panel.getByText('Đang gọi Microsoft Graph để tải transcript (.vtt) của cuộc họp.'),
    ).toBeVisible();
    await expect(panel.getByText('TEAMS CHƯA XỬ LÝ XONG')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('1 cuộc họp không lấy được transcript.');
    await expect(page.getByRole('button', { name: 'Không còn cuộc họp bạn tạo chờ lấy log' })).toBeVisible();

    await panel.getByRole('button', { name: 'Thử lại' }).click();
    await expect(panel.getByText('ĐANG SỬA CHÍNH TẢ')).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText('HOÀN TẤT', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(panel.getByText('từ Teams', { exact: true })).toBeVisible();
    await expect(panel.getByText('Nguồn: Teams', { exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a change made in one tab appears in another without reloading', async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await first.goto(`${flows.url}/meetings`);
    await second.goto(`${flows.url}/meetings`);
    await expect(kpi(second, 'Đã bỏ qua')).toContainText('4');

    await first.getByRole('tab', { name: /Đã bỏ qua/ }).click();
    await row(first, 'Họp khách hàng tháng 10').getByRole('button', { name: 'Bổ sung log' }).click();
    await expect(kpi(second, 'Đã bỏ qua')).toContainText('3');
    await expect(
      second.getByRole('button', { name: 'Lấy transcript các cuộc họp bạn tạo (1)' }),
    ).toBeVisible();
  });
});

test.describe('real data', () => {
  test('without a calendar the screen is empty and says so in one line', async ({ page }) => {
    await page.goto(`${real.url}/meetings`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lịch họp');
    await expect(page.getByRole('button', { name: 'Không còn cuộc họp bạn tạo chờ lấy log' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Tất cả cuộc họp trong kỳ · 0' })).toBeVisible();
    await expect(list(page).getByText('Không có cuộc họp nào ở trạng thái này.')).toBeVisible();
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Chi tiết cuộc họp');
    await expect(detail(page).getByText('Chưa có cuộc họp nào trong kỳ.')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(
      page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Lịch họp' }),
    ).toHaveText('Lịch họp');
  });

  test('the sort is sent to the server and the screen follows it (no meetings can be seeded without a calendar)', async ({
    page,
  }) => {
    await page.goto(`${real.url}/meetings`);
    await expect(list(page).getByLabel('Sắp xếp')).toHaveValue('asc');
    const listRequest = page.waitForRequest((request) => {
      const url = new URL(request.url());
      return url.pathname === '/api/meetings' && url.searchParams.get('sort') === 'desc';
    });
    await list(page).getByLabel('Sắp xếp').selectOption('desc');
    const url = new URL((await listRequest).url());
    // Changing the order asks for the page that starts at today: no page in the request.
    expect(url.searchParams.has('page')).toBe(false);
    await expect(list(page).getByLabel('Sắp xếp')).toHaveValue('desc');
    const answer = await page.request.get(`${real.url}/api/meetings?sort=desc`);
    expect(await answer.json()).toMatchObject({ total: 0, page: 0, pages: 1, start: 0, items: [] });
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

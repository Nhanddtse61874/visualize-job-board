import { expect, test } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4110, { DEMO: '1' });
  real = await startTestServer(4111);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
});

test.describe('demo data', () => {
  test('shows the Overview of the design', async ({ page }) => {
    await page.goto(demo.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tổng quan hôm nay');
    await expect(page.getByText('Thứ Sáu, 20/11/2026 · Bây giờ 10:15')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thông báo, 4 chưa đọc' })).toBeVisible();

    for (const title of [
      'Phase đang chạy',
      'Dòng thời gian hôm nay',
      'Task Jira của tôi',
      'PR & CI',
      'Việc cá nhân',
      'Trợ lý AI',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
    }
    await expect(page.getByRole('heading', { level: 2, name: 'Cần bạn xử lý 4' })).toBeVisible();

    await expect(page.getByText('+ 7 sub-task · 2 đến hạn hôm nay')).toBeVisible();
    await expect(page.getByText('Tiếp theo: Sprint Review 10:30')).toBeVisible();
    await expect(page.getByText('3 bởi agent · 4 bởi bạn')).toBeVisible();
    await expect(page.getByText('BÂY GIỜ', { exact: true })).toBeVisible();
    await expect(page.getByText('Teams · 8 người · bắt đầu sau 15 phút')).toBeVisible();
    await expect(page.getByText('2 · 7 sub')).toBeVisible();
    await expect(page.getByText('Sprint 23 (tham khảo)')).toBeVisible();
    await expect(page.getByText('PROJ-145 · của Quang Huy · hạn review 15:00')).toBeVisible();
    await expect(page.getByText('feature/PROJ-150-rate-limit')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xác nhận giao việc' })).toBeVisible();

    // the navigation footer of the Overview lists the data sources
    await expect(page.getByText('Jira · 2 phút trước')).toBeVisible();

    await page.screenshot({ path: 'test-results/overview-demo.png', fullPage: true });
  });

  test('the bell marks notifications as read', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Thông báo, 4 chưa đọc' }).click();
    await expect(page.getByRole('button', { name: 'Thông báo, 0 chưa đọc' })).toBeVisible();
  });

  test('asking the assistant adds the question and its answer to the conversation', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Tóm tắt buổi 1:1 lần trước' }).click();
    await expect(page.getByText('Tóm tắt buổi 1:1 lần trước')).toHaveCount(2);
    await expect(
      page.getByText('Đây là dữ liệu mẫu của design: ở chế độ demo, trợ lý không gọi Claude.'),
    ).toBeVisible();

    await page.getByLabel('Hỏi hoặc giao việc cho trợ lý').fill('Session nào đã sửa auth.ts chưa?');
    await page.getByRole('button', { name: 'Gửi' }).click();
    await expect(page.getByText('Session nào đã sửa auth.ts chưa?')).toBeVisible();
    await expect(page.getByLabel('Hỏi hoặc giao việc cho trợ lý')).toHaveValue('');
  });

  test('"Xem ghi chú" shows the prepared notes and "Giao việc cho agent" focuses the assistant', async ({
    page,
  }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Xem ghi chú' }).click();
    await expect(page.getByText(/Ghi chú chuẩn bị cho 1:1 với Team Lead/)).toBeVisible();

    await page.getByRole('button', { name: 'Giao việc cho agent' }).click();
    await expect(page.getByLabel('Hỏi hoặc giao việc cho trợ lý')).toBeFocused();
  });

  test('"Sửa kế hoạch" withdraws the proposal and prepares the reply', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Sửa kế hoạch' }).click();
    await expect(page.getByRole('button', { name: 'Xác nhận giao việc' })).toHaveCount(0);
    await expect(page.getByLabel('Hỏi hoặc giao việc cho trợ lý')).toHaveValue('Sửa kế hoạch cho PROJ-150: ');
  });

  test('links lead to the other screens', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('link', { name: 'Mở Agent & phase →' }).click();
    await expect(page).toHaveURL(`${demo.url}/agents`);
    await page.goBack();
    await page.getByRole('link', { name: 'Group & plan →' }).click();
    await expect(page).toHaveURL(`${demo.url}/tasks`);
  });
});

test.describe('real data', () => {
  test('starts empty, with one line per empty section', async ({ page }) => {
    await page.goto(real.url);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tổng quan hôm nay');
    await expect(page.getByText('Chưa có phase nào đang chạy.')).toBeVisible();
    await expect(page.getByText('Chưa có ticket nào được giao cho bạn.')).toBeVisible();
    await expect(page.getByText('Chưa có PR nào.')).toBeVisible();
    await expect(page.getByText('Không có gì cần bạn xử lý.')).toBeVisible();
    await expect(page.getByText('Chưa có việc nào.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thông báo, 0 chưa đọc' })).toBeVisible();
  });

  test('a quick note is saved and listed under the to-dos', async ({ page }) => {
    await page.goto(real.url);
    await page.getByLabel('Thêm việc cần làm').fill('Ghi chú: hỏi PM ngày freeze code');
    await page.getByRole('button', { name: 'Thêm việc' }).click();
    await expect(page.getByText('Ghi chú: hỏi PM ngày freeze code')).toBeVisible();
    await expect(page.getByText('Ghi chú nhanh · lưu vào logs/inbox/')).toBeVisible();
    await expect(page.getByLabel('Thêm việc cần làm')).toHaveValue('');

    await page.reload();
    await expect(page.getByText('Ghi chú: hỏi PM ngày freeze code')).toBeVisible();
  });
});

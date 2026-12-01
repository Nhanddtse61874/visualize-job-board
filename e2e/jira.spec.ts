import { expect, test } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4180, { DEMO: '1' });
  real = await startTestServer(4181);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
});

test.describe('demo data', () => {
  test('"Jira" in the menu opens the Jira screen of the design', async ({ page }) => {
    await page.goto(demo.url);
    await page
      .getByRole('navigation', { name: 'Điều hướng chính' })
      .getByRole('link', { name: 'Jira' })
      .click();
    await expect(page).toHaveURL(/\/jira$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jira');
    for (const title of ['Biểu đồ', 'Ticket', 'Dòng thời gian theo hạn']) {
      await expect(page.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('heading', { level: 2, name: 'Bảng', exact: true })).toHaveCount(0);
    const views = page.getByRole('group', { name: 'Cách xem' });
    await expect(views.getByRole('button', { name: 'Danh sách' })).toHaveAttribute('aria-pressed', 'true');
    await expect(views.getByRole('button', { name: 'Bảng' })).toHaveAttribute('aria-pressed', 'false');
    // Only agents working on tickets: no Assistant, Planner, Scribe or Supervisor.
    await expect(page.getByText('ASSIST', { exact: false })).toHaveCount(0);

    const kpis = page.getByRole('region', { name: 'Chỉ số Jira' });
    await expect(kpis.getByText('Ticket đang mở')).toBeVisible();
    await expect(kpis.getByText('PROJ-153, PROJ-138')).toBeVisible();

    const tree = page.getByRole('region', { name: 'Ticket', exact: true });
    const qaRow = tree.getByRole('listitem').filter({ hasText: 'E2E test lobby' });
    await expect(qaRow.getByRole('button', { name: /^QA/ })).toBeVisible();
    await expect(tree.getByRole('listitem').filter({ hasText: 'Lobby realtime v2' })).toContainText(
      '0/4 sub-task xong',
    );
    await page.screenshot({ path: 'test-results/jira-demo.png', fullPage: true });
  });

  test('filters change every part of the screen and stay in the URL', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    await page.getByRole('combobox', { name: /^Agent/ }).selectOption('failed');
    await expect(page).toHaveURL(/agent=failed/);
    const tree = page.getByRole('region', { name: 'Ticket', exact: true });
    // The two matching tickets, and the parent of one of them as a context row.
    await expect(tree.getByRole('listitem')).toHaveCount(3);
    const context = tree.getByRole('listitem').filter({ hasText: 'Ticket cha · không khớp bộ lọc' });
    await expect(context).toContainText('Lobby realtime v2');
    await expect(context.getByRole('link', { name: 'Mở PROJ-140 trong Jira' })).toHaveAttribute(
      'href',
      /\/browse\/PROJ-140$/,
    );
    await expect(page.getByText('Hiện 2/')).toBeVisible();

    await page.reload();
    await expect(tree.getByRole('listitem')).toHaveCount(3);
    await page.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(page).not.toHaveURL(/agent=/);

    await page.getByRole('button', { name: 'Cả project' }).click();
    await expect(page).toHaveURL(/scope=project/);
    await page.getByRole('combobox', { name: /^Người được giao/ }).selectOption('Minh Anh');
    await expect(tree.getByRole('listitem').first()).toContainText('Tối ưu query bảng xếp hạng');
  });

  test('a ticket opens the detail panel with its description and runs; Esc closes it', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    const tree = page.getByRole('region', { name: 'Ticket', exact: true });
    const opener = tree.getByRole('button', { name: /PROJ-149/ });
    await opener.click();

    const panel = page.getByRole('complementary', { name: 'E2E test lobby' });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/ticket=PROJ-149/);
    await expect(panel.getByText('Viết test E2E cho luồng vào lobby', { exact: false })).toBeVisible();
    await expect(panel.getByText('3/24 test fail · timeout socket')).toBeVisible();
    await expect(panel.getByText('PROJ-140 · Lobby realtime v2')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Đóng chi tiết ticket' })).toBeFocused();
    await page.screenshot({ path: 'test-results/jira-demo-panel.png', fullPage: true });

    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('"Bảng" puts every ticket and sub-task in the column of its own status', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    const tickets = page.getByRole('region', { name: 'Ticket', exact: true });
    await page.getByRole('group', { name: 'Cách xem' }).getByRole('button', { name: 'Bảng' }).click();
    await expect(page).toHaveURL(/view=board/);
    await expect(tickets.getByRole('listitem')).toHaveCount(0);
    await expect(tickets.getByText('3 · 1 sub', { exact: true })).toBeVisible();
    await expect(tickets.getByText('2 · 6 sub', { exact: true })).toBeVisible();
    await expect(tickets.getByText('Thuộc PROJ-140 · Lobby realtime v2').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/jira-demo-board.png', fullPage: true });

    await page.reload();
    await expect(page).toHaveURL(/view=board/);
    await expect(tickets.getByText('3 · 1 sub', { exact: true })).toBeVisible();
    await page.getByRole('group', { name: 'Cách xem' }).getByRole('button', { name: 'Danh sách' }).click();
    await expect(page).not.toHaveURL(/view=/);
  });

  test('parents fold one by one or all at once', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    const tickets = page.getByRole('region', { name: 'Ticket', exact: true });
    await expect(tickets.getByText('E2E test lobby')).toBeVisible();
    await tickets.getByRole('button', { name: 'Gập sub-task của PROJ-140' }).click();
    await expect(tickets.getByText('E2E test lobby')).toHaveCount(0);
    await tickets.getByRole('button', { name: 'Gập tất cả' }).click();
    await expect(tickets.getByText('UI bảng kết quả cuối ván')).toHaveCount(0);
    await tickets.getByRole('button', { name: 'Mở tất cả' }).click();
    await expect(tickets.getByText('E2E test lobby')).toBeVisible();
  });

  test('a ticket whose agent failed is handed over again from the panel', async ({ page }) => {
    await page.goto(`${demo.url}/jira?ticket=PROJ-153`);
    const panel = page.getByRole('complementary', { name: 'Nâng cấp thư viện socket' });
    await panel.getByRole('button', { name: 'Giao lại cho agent' }).click();
    const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });
    await expect(dialog.getByText('Nâng cấp thư viện socket', { exact: true })).toBeVisible();
  });
});

test.describe('real data', () => {
  test('starts empty, and explains how to see the whole project', async ({ page }) => {
    await page.goto(`${real.url}/jira`);
    await expect(page.getByText('Chưa đọc được ticket nào từ Jira', { exact: false })).toBeVisible();
    await expect(page.getByText('Không có ticket nào khớp bộ lọc.')).toBeVisible();
    await page.goto(`${real.url}/jira?view=board`);
    await expect(page.getByText('Không có ticket nào khớp bộ lọc.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cả project' })).toBeDisabled();
    await expect(page.getByText('Thêm JIRA_PROJECT_URLS vào .env')).toBeVisible();
  });
});

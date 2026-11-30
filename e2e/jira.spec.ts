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
    for (const title of ['Biểu đồ', 'Ticket & pipeline agent', 'Dòng thời gian theo hạn', 'Bảng']) {
      await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
    }
    // Only agents working on tickets: no Assistant, Planner, Scribe or Supervisor.
    await expect(page.getByText('ASSIST', { exact: false })).toHaveCount(0);

    const kpis = page.getByRole('region', { name: 'Chỉ số Jira' });
    await expect(kpis.getByText('Ticket đang mở')).toBeVisible();
    await expect(kpis.getByText('PROJ-153, PROJ-138')).toBeVisible();

    const tree = page.getByRole('region', { name: 'Ticket & pipeline agent' });
    const qaRow = tree.getByRole('listitem').filter({ hasText: 'E2E test lobby' });
    await expect(qaRow.getByRole('button', { name: /^QA/ })).toBeVisible();
    await page.screenshot({ path: 'test-results/jira-demo.png', fullPage: true });
  });

  test('filters change every part of the screen and stay in the URL', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    await page.getByRole('combobox', { name: /^Agent/ }).selectOption('failed');
    await expect(page).toHaveURL(/agent=failed/);
    const tree = page.getByRole('region', { name: 'Ticket & pipeline agent' });
    await expect(tree.getByRole('listitem')).toHaveCount(2);
    await expect(page.getByText('Hiện 2/')).toBeVisible();

    await page.reload();
    await expect(tree.getByRole('listitem')).toHaveCount(2);
    await page.getByRole('button', { name: 'Xóa lọc' }).click();
    await expect(page).not.toHaveURL(/agent=/);

    await page.getByRole('button', { name: 'Cả project' }).click();
    await expect(page).toHaveURL(/scope=project/);
    await page.getByRole('combobox', { name: /^Người được giao/ }).selectOption('Minh Anh');
    await expect(tree.getByRole('listitem').first()).toContainText('Tối ưu query bảng xếp hạng');
  });

  test('a ticket opens the detail panel with its description and runs; Esc closes it', async ({ page }) => {
    await page.goto(`${demo.url}/jira`);
    const tree = page.getByRole('region', { name: 'Ticket & pipeline agent' });
    const opener = tree.getByRole('button', { name: /PROJ-149/ });
    await opener.click();

    const panel = page.getByRole('complementary', { name: 'E2E test lobby' });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/ticket=PROJ-149/);
    await expect(panel.getByText('Viết test E2E cho luồng vào lobby', { exact: false })).toBeVisible();
    await expect(panel.getByText('3/24 test fail · timeout socket')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Đóng chi tiết ticket' })).toBeFocused();
    await page.screenshot({ path: 'test-results/jira-demo-panel.png', fullPage: true });

    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(opener).toBeFocused();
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
    await expect(page.getByRole('button', { name: 'Cả project' })).toBeDisabled();
    await expect(page.getByText('Thêm JIRA_PROJECT_URLS vào .env')).toBeVisible();
  });
});

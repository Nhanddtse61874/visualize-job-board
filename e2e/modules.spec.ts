import { expect, test, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Điều hướng chính' });
const moduleSwitch = (page: Page, name: string, on: boolean) =>
  page.getByRole('switch', { name: `${on ? 'Tắt' : 'Bật'} module ${name}` });

let demo: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4170, { DEMO: '1' });
  real = await startTestServer(4171);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
});

test.describe('demo data', () => {
  test('switching Grade roles and Lịch họp off hides them from the menu', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await moduleSwitch(page, 'Grade roles', true).click();
    await moduleSwitch(page, 'Lịch họp', true).click();

    await expect(
      mainNav(page).getByText('2 module đang tắt: Grade roles, Lịch họp. Bật lại ở Module & cài đặt.'),
    ).toBeVisible();
    await expect(mainNav(page).getByRole('link', { name: 'Grade roles' })).toHaveCount(0);
    await expect(mainNav(page).getByRole('link', { name: 'Lịch họp' })).toHaveCount(0);
    await expect(
      page.getByText('4/6 module đang bật · Tổng quan và Module & cài đặt luôn bật'),
    ).toBeVisible();
    await page.screenshot({ path: 'test-results/settings-modules-off.png', fullPage: true });

    await moduleSwitch(page, 'Grade roles', false).click();
    await moduleSwitch(page, 'Lịch họp', false).click();
    await expect(mainNav(page).getByRole('link', { name: 'Grade roles' })).toBeVisible();
  });
});

test.describe('demo data: Overview and the Jira screen', () => {
  test('switching Jira and Agent & phase off hides their sections on Overview', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await moduleSwitch(page, 'Jira', true).click();
    await moduleSwitch(page, 'Agent & phase', true).click();

    await mainNav(page).getByRole('link', { name: 'Tổng quan' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tổng quan');
    await expect(page.getByRole('heading', { level: 2, name: 'Cần bạn xử lý' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: /Task Jira/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: /Phase đang chạy/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: /Dòng thời gian/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Mở Jira →' })).toHaveCount(0);
    await expect(mainNav(page).getByRole('link', { name: 'Jira' })).toHaveCount(0);

    await page.goto(`${demo.url}/jira`);
    await expect(page).toHaveURL(`${demo.url}/`);

    await page.goto(`${demo.url}/settings`);
    await moduleSwitch(page, 'Jira', false).click();
    await moduleSwitch(page, 'Agent & phase', false).click();
    await mainNav(page).getByRole('link', { name: 'Jira' }).click();
    await expect(page).toHaveURL(`${demo.url}/jira`);
  });
});

test.describe('real data', () => {
  test('a switched-off module stays off, reaches other tabs and its address leads to Overview', async ({
    context,
  }) => {
    const page = await context.newPage();
    const other = await context.newPage();
    await page.goto(`${real.url}/settings`);
    await other.goto(`${real.url}/settings`);
    await expect(mainNav(other).getByRole('link', { name: 'Grade roles' })).toBeVisible();

    await moduleSwitch(page, 'Grade roles', true).click();
    await expect(mainNav(page).getByRole('link', { name: 'Grade roles' })).toHaveCount(0);
    await expect(mainNav(other).getByRole('link', { name: 'Grade roles' })).toHaveCount(0, { timeout: 1000 });

    await page.reload();
    await expect(moduleSwitch(page, 'Grade roles', false)).toBeVisible();
    await expect(mainNav(page).getByRole('link', { name: 'Grade roles' })).toHaveCount(0);

    await page.goto(`${real.url}/grade`);
    await expect(page).toHaveURL(`${real.url}/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tổng quan');

    await page.goto(`${real.url}/settings`);
    await moduleSwitch(page, 'Grade roles', false).click();
    await expect(mainNav(page).getByRole('link', { name: 'Grade roles' })).toBeVisible();
  });
});

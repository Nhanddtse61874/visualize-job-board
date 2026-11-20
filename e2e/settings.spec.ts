import { expect, test, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

/** The row of Agent Planner under 'Agent của dashboard': the innermost element holding its name and its selects. */
const plannerRow = (page: Page) =>
  page
    .locator('div')
    .filter({ has: page.getByText('Agent Planner', { exact: true }) })
    .filter({ has: page.getByLabel('Model') })
    .last();

let demo: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4108, { DEMO: '1' });
  real = await startTestServer(4109);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
});

test.describe('demo data', () => {
  test('shows the Settings screen of the design', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Module & cài đặt');
    await expect(page.getByText('Local · 127.0.0.1:4108')).toBeVisible();

    for (const title of [
      'Luồng dữ liệu',
      'Lưu trữ local',
      'Log theo mục',
      'Plugin AIDD theo team',
      'Agent của dashboard',
      'Nguồn dữ liệu',
      'Thông báo',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name: title })).toBeVisible();
    }

    await expect(page.getByText('~/dev-cockpit/data.db')).toBeVisible();
    await expect(page.getByText('18 MB')).toBeVisible();
    await expect(page.getByText('Team Game')).toBeVisible();
    await expect(page.getByText('Quét lần cuối 20/11 09:02')).toBeVisible();
    await expect(page.getByText('2 team · 7 agent')).toBeVisible();
    await expect(page.getByText('Agent Supervisor', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Claude app')).toHaveCount(0);

    await page.screenshot({ path: 'test-results/settings-demo.png', fullPage: true });
  });

  test('rescanning a plugin updates its scan time', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await expect(page.getByText('Quét lần cuối 18/11 17:40')).toBeVisible();
    await page.getByRole('button', { name: 'Quét lại plugin' }).nth(1).click();
    await expect(page.getByText('Quét lần cuối 20/11 10:15')).toHaveCount(1);
    await expect(page.getByText('Quét lần cuối 18/11 17:40')).toHaveCount(0);
  });
});

test.describe('real data', () => {
  test('switching a module off updates the diagram, the list and survives a reload', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    const jiraNode = page.getByRole('button', { name: 'Tắt Jira' }).first();
    await expect(jiraNode).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('8/8').first()).toBeVisible();

    await jiraNode.click();
    await expect(page.getByRole('button', { name: 'Bật Jira' })).toHaveCount(2);
    await expect(page.getByText('7/8')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('button', { name: 'Bật Jira' })).toHaveCount(2);
    await expect(page.getByText('7/8')).toBeVisible();
  });

  test('a change made in one tab appears in another without reloading', async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await first.goto(`${real.url}/settings`);
    await second.goto(`${real.url}/settings`);
    await expect(second.getByRole('button', { name: 'Tắt agent Scribe', exact: true })).toBeVisible();

    await first.getByRole('button', { name: 'Tắt agent Scribe', exact: true }).click();
    await expect(second.getByRole('button', { name: 'Bật agent Scribe', exact: true })).toBeVisible({
      timeout: 1000,
    });
  });

  test('changes the model, effort and log options of the dashboard agents', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    const planner = plannerRow(page);
    await planner.getByLabel('Model').selectOption('Opus 5.5');
    await planner.getByLabel('Effort').selectOption('xhigh');
    await page.getByRole('button', { name: 'Kèm _summary: không' }).first().click();

    await page.reload();
    const reloaded = plannerRow(page);
    await expect(reloaded.getByLabel('Model')).toHaveValue('Opus 5.5');
    await expect(reloaded.getByLabel('Effort')).toHaveValue('xhigh');
    await expect(page.getByRole('button', { name: 'Kèm _summary: không' })).toHaveCount(3);
  });

  test('shows the real local folders and no teams before any is added', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    await expect(page.getByText('0 team · 0 agent')).toBeVisible();
    await expect(page.getByText(/data\.db$/)).toBeVisible();
    await expect(page.getByText('0 repo')).toBeVisible();
  });

  test('the section list jumps to a section', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();
    await page
      .getByRole('navigation', { name: 'Đi tới mục' })
      .getByRole('link', { name: 'Thông báo' })
      .click();
    await expect(page).toHaveURL(`${real.url}/settings#sec-notify`);
    await expect(page.getByRole('heading', { level: 2, name: 'Thông báo' })).toBeInViewport();
  });
});

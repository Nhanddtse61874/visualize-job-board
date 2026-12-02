import { expect, test } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

// A server of its own: closing items changes what the other Overview specs expect to see.
let demo: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4170, { DEMO: '1' });
});
test.afterAll(async () => {
  await demo.dispose();
});

test('the X of an item in "Cần bạn xử lý" removes it, and it stays removed', async ({ page }) => {
  await page.goto(demo.url);
  const section = page.getByRole('region', { name: /^Cần bạn xử lý/ });
  await expect(page.getByRole('heading', { level: 2, name: 'Cần bạn xử lý 5' })).toBeVisible();

  const failed = section.getByRole('listitem').filter({ hasText: 'PROJ-149 · QA: 3/24 test E2E fail' });
  await failed.getByRole('button', { name: 'Gỡ khỏi danh sách' }).click();
  await expect(failed).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Cần bạn xử lý 4' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: 'Cần bạn xử lý 4' })).toBeVisible();
  await expect(section.getByText('PROJ-149 · QA: 3/24 test E2E fail (timeout socket)')).toHaveCount(0);

  for (let left = 4; left > 0; left--) {
    await section.getByRole('button', { name: 'Gỡ khỏi danh sách' }).first().click();
    await expect(page.getByRole('heading', { level: 2, name: `Cần bạn xử lý ${left - 1}` })).toBeVisible();
  }
  await expect(section.getByText('Không có gì cần bạn xử lý.')).toBeVisible();
});

test('a ticket whose agent stopped with an error can be handed over again', async ({ page }) => {
  await page.goto(demo.url);
  await page.getByRole('button', { name: 'Giao lại cho agent PROJ-153' }).click();
  const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });
  await expect(dialog.getByText('Nâng cấp thư viện socket', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/assign-again-demo.png', fullPage: true });
});

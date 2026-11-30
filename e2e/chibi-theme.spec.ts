import { expect, test, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Điều hướng chính' });
const chooseTheme = (page: Page, name: 'Mặc định' | 'Chibi') =>
  mainNav(page).getByRole('group', { name: 'Giao diện' }).getByRole('button', { name }).click();
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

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
  test('the Chibi theme covers every screen, with characters where agents work', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await chooseTheme(page, 'Chibi');
    await expect.poll(() => theme(page)).toBe('chibi');
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      'rgb(244, 240, 252)',
    );

    // Module & cài đặt: the modules with their own agent show it.
    await expect(page.locator('article svg[viewBox="0 0 120 140"]')).toHaveCount(4);
    await page.screenshot({ path: 'test-results/chibi-settings.png', fullPage: true });

    // Overview: each running phase has a small character.
    await mainNav(page).getByRole('link', { name: 'Tổng quan' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tổng quan');
    await expect(page.locator('a[href="/agents"] svg[viewBox="0 0 120 140"]').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/chibi-overview.png', fullPage: true });

    // Agent & phase: the running phase acts out its work.
    await mainNav(page).getByRole('link', { name: 'Agent & phase' }).click();
    await expect(page.getByRole('img', { name: 'Develop đang code' })).toBeVisible();
    await expect(page.locator('animateTransform').first()).toBeAttached();
    await page.screenshot({ path: 'test-results/chibi-agents.png', fullPage: true });

    // Jira: the phases of each ticket are characters.
    await mainNav(page).getByRole('link', { name: 'Jira' }).click();
    await expect(page.locator('button svg[viewBox="0 0 120 140"]').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/chibi-jira.png', fullPage: true });

    await chooseTheme(page, 'Mặc định');
    await expect.poll(() => theme(page)).toBe('default');
    await expect(page.locator('svg[viewBox="0 0 120 140"]')).toHaveCount(0);
  });

  test('with reduced motion nothing moves, and the scene still shows', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${demo.url}/agents`);
    await chooseTheme(page, 'Chibi');
    await expect(page.getByRole('img', { name: 'Develop đang code' })).toBeVisible();
    await expect(page.locator('animate, animateTransform, animateMotion')).toHaveCount(0);
    await chooseTheme(page, 'Mặc định');
    await context.close();
  });
});

test.describe('real data', () => {
  test('the chosen theme stays after a reload and reaches other tabs', async ({ context }) => {
    const page = await context.newPage();
    const other = await context.newPage();
    await page.goto(`${real.url}/settings`);
    await other.goto(`${real.url}/`);

    await page.getByRole('button', { name: /Chibi/ }).filter({ hasText: 'Pastel' }).click();
    await expect.poll(() => theme(page)).toBe('chibi');
    await expect.poll(() => theme(other), { timeout: 1000 }).toBe('chibi');

    await page.reload();
    await expect.poll(() => theme(page)).toBe('chibi');

    await chooseTheme(page, 'Mặc định');
    await expect.poll(() => theme(page)).toBe('default');
  });
});

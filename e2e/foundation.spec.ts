import os from 'node:os';
import { expect, test } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let server: TestServer;

test.beforeAll(async () => {
  server = await startTestServer(4107);
});
test.afterAll(async () => {
  await server.dispose();
});

const NAV = 'nav[aria-label="Điều hướng chính"]';

interface ProbeWindow {
  marker?: string;
  received?: { on: { nDue: boolean } };
  receivedAt?: number;
}

test('navigates between the six pages from the main navigation', async ({ page }) => {
  await page.goto(server.url);
  const nav = page.locator(NAV);
  await expect(nav.getByRole('link')).toHaveText([
    'Tổng quan',
    'Agent & phase',
    'Việc cá nhân',
    'Grade roles',
    'Jira',
    'Lịch họp',
    'Module & cài đặt',
  ]);

  const pages: [string, string, string][] = [
    ['Agent & phase', '/agents', 'Agent & phase'],
    ['Việc cá nhân', '/tasks', 'Việc cá nhân & Plan'],
    ['Grade roles', '/grade', 'Grade roles'],
    ['Lịch họp', '/meetings', 'Lịch họp'],
    ['Module & cài đặt', '/settings', 'Module & cài đặt'],
    ['Tổng quan', '/', 'Tổng quan hôm nay'],
  ];
  for (const [link, pathname, heading] of pages) {
    await nav.getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(server.url + pathname);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(link);
    await expect(nav.locator('[aria-current="page"]')).toHaveCSS('background-color', 'rgb(30, 35, 48)');
  }

  await page.goto(`${server.url}/settings`);
  await nav.getByRole('link', { name: 'Jira', exact: true }).click();
  await expect(page).toHaveURL(`${server.url}/jira`);
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Jira');
});

test('opens a page directly by URL', async ({ page }) => {
  await page.goto(`${server.url}/meetings`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lịch họp');
});

test('navigation is sticky from 900px and stacks above the content when narrow', async ({ page }) => {
  await page.goto(server.url);
  const nav = page.locator(NAV);
  const main = page.locator('main');
  const box = async (locator: typeof nav) => {
    const result = await locator.boundingBox();
    if (!result) throw new Error('element is not visible');
    return result;
  };

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(nav).toHaveCSS('position', 'sticky');
  expect((await box(nav)).height).toBe(900);
  expect((await box(main)).x).toBeGreaterThanOrEqual((await box(nav)).width);
  await page.screenshot({ path: 'test-results/shell-1440.png' });

  await page.setViewportSize({ width: 800, height: 900 });
  await expect(nav).toHaveCSS('position', 'static');
  expect((await box(main)).x).toBeGreaterThan(0);

  await page.setViewportSize({ width: 700, height: 900 });
  expect((await box(main)).x).toBe(0);
  expect((await box(main)).y).toBeGreaterThanOrEqual((await box(nav)).height);
  await page.screenshot({ path: 'test-results/shell-700.png' });
});

test('uses the fonts and colours of the design', async ({ page }) => {
  await page.goto(server.url);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(14, 16, 20)');
  await expect(page.locator(NAV)).toHaveCSS('background-color', 'rgb(18, 20, 26)');
  expect(await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Inter');
  await expect(page.locator('h1')).toHaveCSS('font-size', '26px');
});

test('a settings change reaches a second tab within a second', async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await first.goto(server.url);
  await second.goto(server.url);

  await second.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const socket = new WebSocket(`ws://${location.host}/ws`);
        socket.onopen = () => resolve();
        socket.onmessage = (message) => {
          const event = JSON.parse(String(message.data)) as {
            type: string;
            payload: { on: { nDue: boolean } };
          };
          if (event.type !== 'settings.changed') return;
          const probe = window as ProbeWindow;
          probe.receivedAt = Date.now();
          probe.received = event.payload;
        };
      }),
  );

  const sentAt = await first.evaluate(async () => {
    const at = Date.now();
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ on: { nDue: true } }),
    });
    return at;
  });

  await second.waitForFunction(() => 'received' in window, undefined, { timeout: 1000 });
  const result = await second.evaluate(() => {
    const probe = window as ProbeWindow;
    return { nDue: probe.received?.on.nDue, receivedAt: probe.receivedAt ?? 0 };
  });
  expect(result.nDue).toBe(true);
  expect(result.receivedAt - sentAt).toBeLessThan(1000);
});

test('reconnects the realtime channel after the server restarts, without reloading', async ({ page }) => {
  let sockets = 0;
  page.on('websocket', (socket) => {
    if (socket.url().endsWith('/ws')) sockets++;
  });
  await page.goto(server.url);
  await expect.poll(() => sockets).toBe(1);
  await page.evaluate(() => {
    (window as ProbeWindow).marker = 'same page';
  });

  await server.stop();
  await server.restart();

  // A socket that opens and stays open proves the channel is back, not just retried.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<boolean>((resolve) => {
              const probe = new WebSocket(`ws://${location.host}/ws`);
              probe.onopen = () => {
                probe.close();
                resolve(true);
              };
              probe.onerror = () => resolve(false);
            }),
        ),
      { timeout: 15_000 },
    )
    .toBe(true);
  await expect.poll(() => sockets, { timeout: 15_000 }).toBeGreaterThan(1);
  expect(await page.evaluate(() => (window as ProbeWindow).marker)).toBe('same page');
});

test('does not accept connections on the LAN address', async () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .find((address) => address && address.family === 'IPv4' && !address.internal);
  test.skip(!lan, 'no LAN interface on this machine');
  if (!lan) return;
  await expect(
    fetch(`http://${lan.address}:${server.port}/api/health`, { signal: AbortSignal.timeout(3000) }),
  ).rejects.toThrow();
});

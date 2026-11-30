import { expect, test } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4160, { DEMO: '1' });
});
test.afterAll(async () => {
  await demo.dispose();
});

test.describe('"Giao cho agent" on demo data', () => {
  test('a Jira ticket without an agent opens the dialog on a Claude Code session', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Giao cho agent PROJ-150' }).click();

    const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });
    await expect(dialog.getByText('Thêm rate limit cho API đăng nhập', { exact: true })).toBeVisible();
    await expect(dialog.getByLabel('Việc cần làm')).toHaveValue('Làm ticket');
    await expect(dialog.getByRole('button', { name: /^Claude Code · Opus 5\.5/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(dialog.getByRole('button', { name: /^Supervisor · Opus 5\.5/ })).toBeVisible();
    await expect(dialog.getByText('Team AIDD')).toHaveCount(0);
    await expect(dialog.getByLabel('Model')).toHaveValue('Opus 5.5');
    await expect(dialog.getByRole('combobox', { name: 'Repo' })).toHaveValue('gameboard-api');
    await expect(dialog.getByLabel('Branch')).toHaveValue(
      'feature/PROJ-150-them-rate-limit-cho-api-dang-nhap',
    );
    await expect(
      dialog.getByText(/claude --model claude-opus-5-5 --effort high, session tên "PROJ-150"/),
    ).toBeVisible();
    await page.screenshot({ path: 'test-results/assign-demo.png', fullPage: true });
  });

  test('the model is changed for this hand-over only, and the session is reported as opened', async ({
    page,
  }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Giao cho agent PROJ-150' }).click();
    const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });

    await dialog.getByLabel('Model').selectOption('Sonnet 5.5');
    await expect(
      dialog.getByText('Mặc định: Opus 5.5 · high · lần này dùng Sonnet 5.5 · high'),
    ).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Repo' }).selectOption('gameboard-web');

    await dialog.getByRole('button', { name: 'Mở session Claude Code' }).click();
    await expect(dialog.getByRole('status')).toContainText('Đã mở session PROJ-150');
    await expect(dialog.getByRole('status')).toContainText('Sonnet 5.5 · high · gameboard-web');
    await dialog.getByRole('link', { name: 'Xem ở Agent & phase' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent & phase');
  });

  test('a dashboard agent is read-only, runs in the background and answers in the assistant', async ({
    page,
  }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Review bằng agent #218' }).click();
    const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });
    await expect(dialog.getByLabel('Việc cần làm')).toHaveValue('Review PR');

    await dialog.getByRole('button', { name: /^Assistant · Haiku 5\.5/ }).click();
    await expect(dialog.getByRole('combobox', { name: 'Repo' })).toHaveCount(0);
    await expect(dialog.getByText(/không ghi file, không chạy lệnh/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Chạy agent' }).click();
    await expect(dialog.getByRole('status')).toContainText('Đang chạy #218 · Assistant');
    await dialog.getByRole('button', { name: 'Đóng' }).last().click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/#218 · Assistant:/)).toBeVisible();
  });

  test('a PR with failing CI offers a fix, and Escape closes the dialog', async ({ page }) => {
    await page.goto(demo.url);
    await page.getByRole('button', { name: 'Sửa CI bằng agent #219' }).click();
    const dialog = page.getByRole('dialog', { name: 'Giao cho agent' });
    await expect(dialog.getByLabel('Việc cần làm')).toHaveValue('Sửa CI lỗi');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
});

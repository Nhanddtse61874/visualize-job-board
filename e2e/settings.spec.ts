import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

/** Opens the settings popup of a module from its card. */
async function openModule(page: Page, name: string) {
  await page.getByRole('button', { name: `Cài đặt ${name}` }).click();
  return page.getByRole('dialog', { name });
}

/** The row of a dashboard agent inside `scope`: the innermost element holding its name and its selects. */
const agentRow = (page: Page, scope: Locator, name: string) =>
  scope
    .locator('div')
    .filter({ has: page.getByText(`Agent ${name}`, { exact: true }) })
    .filter({ has: page.getByLabel('Model') })
    .last();

/** The row of a "Lưu trữ local" entry: the innermost element holding its name and its "Đổi thư mục" button. */
const storageRow = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Lưu trữ local' })
    .locator('div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'Đổi thư mục' }) })
    .last();

let demo: TestServer;
let real: TestServer;
let pickerServer: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4108, { DEMO: '1' });
  real = await startTestServer(4109);
  pickerServer = await startTestServer(4112);
});
test.afterAll(async () => {
  await demo.dispose();
  await real.dispose();
  await pickerServer.dispose();
});

test.describe('demo data', () => {
  test('shows the Settings screen of the design', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Module & cài đặt');
    await expect(page.getByText('Local · 127.0.0.1:4108')).toBeVisible();

    for (const title of [
      'Module',
      'Dùng chung',
      'Agent dùng chung',
      'Lưu trữ local',
      'Thư mục logs & MCP',
      'Kênh thông báo',
      'Log dùng chung',
      'Luồng dữ liệu',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
    }
    for (const name of ['Agent & phase', 'Việc cá nhân', 'Grade roles', 'Jira', 'PR & CI', 'Lịch họp']) {
      await expect(page.getByRole('heading', { level: 3, name, exact: true })).toBeVisible();
    }

    await expect(
      page.getByText('6/6 module đang bật · Tổng quan và Module & cài đặt luôn bật'),
    ).toBeVisible();
    await expect(page.getByText('~/dev-cockpit/data.db')).toBeVisible();
    await expect(page.getByText('18 MB')).toBeVisible();
    await expect(page.getByText('2 team · 7 agent')).toBeVisible();
    await expect(
      page.getByRole('region', { name: 'Agent dùng chung' }).getByText('Agent Assistant', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Claude app')).toHaveCount(0);

    await page.screenshot({ path: 'test-results/settings-demo.png', fullPage: true });
  });

  test('the Grade roles popup holds its agent, criteria editor, report template and log', async ({
    page,
  }) => {
    await page.goto(`${demo.url}/settings`);
    const dialog = await openModule(page, 'Grade roles');
    await expect(dialog.getByText('Agent Supervisor', { exact: true })).toBeVisible();
    await expect(dialog.getByText('~/dev-cockpit/grade-criteria.json')).toHaveCount(0);
    await expect(dialog.getByText('Đang dùng nội dung mẫu')).toBeVisible();
    await expect(dialog.getByLabel('Tên bậc 1')).toHaveValue('PE1+');
    await expect(dialog.getByText('TOPIC · 11')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Sửa topic Gắn kết & phối hợp' })).toBeVisible();
    await expect(dialog.getByText('Template báo cáo', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Chưa có template')).toBeVisible();
    await expect(dialog.getByText('~/dev-cockpit/exports/')).toBeVisible();
    await expect(dialog.getByText('Đánh giá grade', { exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/settings-grade-popup.png', fullPage: true });

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cài đặt Grade roles' })).toBeFocused();
  });

  test('rescanning a plugin in the Agent & phase popup updates its scan time', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    const dialog = await openModule(page, 'Agent & phase');
    await expect(dialog.getByText('Team Game')).toBeVisible();
    await expect(dialog.getByText('Quét lần cuối 18/11 17:40')).toBeVisible();
    await dialog.getByRole('button', { name: 'Quét lại plugin' }).nth(1).click();
    await expect(dialog.getByText('Quét lần cuối 20/11 10:15')).toHaveCount(1);
    await expect(dialog.getByText('Quét lần cuối 18/11 17:40')).toHaveCount(0);
  });
});

test.describe('demo folder picker', () => {
  test('"Đổi thư mục" opens the folder picker with the sample folders of the design', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await storageRow(page, 'Thư mục logs').getByRole('button', { name: 'Đổi thư mục' }).click();
    const dialog = page.getByRole('dialog', { name: 'Thư mục logs' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: 'Đường dẫn thư mục' })).toHaveValue(
      '~/dev-cockpit/logs/',
    );
    await expect(dialog.getByRole('group', { name: 'Thư mục con' }).getByRole('button')).toHaveCount(9);
    await expect(dialog.getByRole('button', { name: 'meeting', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'E:/', exact: true })).toBeVisible();
    await page.screenshot({ path: 'test-results/settings-folder-picker.png', fullPage: true });

    await dialog.getByRole('button', { name: 'Chọn thư mục này' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(storageRow(page, 'Thư mục logs').getByText('~/dev-cockpit/logs/')).toBeVisible();
  });

  test('"+ Tạo thư mục" adds the folder in memory and opens it, as in the prototype', async ({ page }) => {
    await page.goto(`${demo.url}/settings`);
    await storageRow(page, 'Thư mục logs').getByRole('button', { name: 'Đổi thư mục' }).click();
    const dialog = page.getByRole('dialog', { name: 'Thư mục logs' });
    // Made in a sample folder of its own: the demo server keeps it until it stops.
    await dialog.getByRole('button', { name: 'note', exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Tên thư mục mới' }).fill('mới');
    await dialog.getByRole('button', { name: '+ Tạo thư mục' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Đường dẫn thư mục' })).toHaveValue(
      '~/dev-cockpit/logs/note/mới/',
    );
    await expect(dialog.getByText('Không có thư mục con')).toBeVisible();
    await dialog.getByRole('button', { name: 'Lên thư mục cha' }).click();
    await expect(dialog.getByRole('button', { name: 'mới', exact: true })).toBeVisible();
  });

  test('"+ Thêm team" opens the picker above the module popup; Esc closes only the picker', async ({
    page,
  }) => {
    await page.goto(`${demo.url}/settings`);
    const module = await openModule(page, 'Agent & phase');
    await module.getByRole('button', { name: '+ Thêm team' }).click();
    const picker = page.getByRole('dialog', { name: 'Plugin AIDD của team' });
    await expect(picker.getByRole('button', { name: 'aidd-game', exact: true })).toBeVisible();
    await picker.getByRole('button', { name: 'aidd-game', exact: true }).click();
    await expect(picker.getByRole('textbox', { name: 'Đường dẫn thư mục' })).toHaveValue(
      '~/.claude/plugins/aidd-game/',
    );

    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await expect(module).toBeVisible();
    await expect(module.getByRole('button', { name: '+ Thêm team' })).toBeFocused();
  });
});

test.describe('folder picker on real data', () => {
  test('moves the logs folder into a new folder made in the picker', async ({ page }) => {
    await page.goto(`${pickerServer.url}/settings`);
    await storageRow(page, 'Thư mục logs').getByRole('button', { name: 'Đổi thư mục' }).click();
    const dialog = page.getByRole('dialog', { name: 'Thư mục logs' });
    const location = dialog.getByRole('textbox', { name: 'Đường dẫn thư mục' });
    await location.fill(pickerServer.home);
    await location.press('Enter');
    await expect(dialog.getByRole('button', { name: 'logs', exact: true })).toBeVisible();

    await dialog.getByRole('textbox', { name: 'Tên thư mục mới' }).fill('moved-logs');
    await dialog.getByRole('button', { name: '+ Tạo thư mục' }).click();
    await expect(location).toHaveValue(/moved-logs\/$/);
    await expect(dialog.getByText('Không có thư mục con')).toBeVisible();

    await dialog.getByRole('button', { name: 'Chọn thư mục này' }).click();
    await expect(dialog).toHaveCount(0);
    const region = page.getByRole('region', { name: 'Lưu trữ local' });
    await expect(region.getByText(/moved-logs\/$/)).toBeVisible();
    expect(existsSync(path.join(pickerServer.home, 'moved-logs'))).toBe(true);
    expect(existsSync(path.join(pickerServer.home, 'logs'))).toBe(false);

    await page.reload();
    await expect(
      page.getByRole('region', { name: 'Lưu trữ local' }).getByText(/moved-logs\/$/),
    ).toBeVisible();
  });

  test('shows the server refusal inside the picker', async ({ page }) => {
    await page.goto(`${pickerServer.url}/settings`);
    await storageRow(page, 'Thư mục xuất file').getByRole('button', { name: 'Đổi thư mục' }).click();
    const dialog = page.getByRole('dialog', { name: 'Thư mục xuất file' });
    const location = dialog.getByRole('textbox', { name: 'Đường dẫn thư mục' });
    await expect(location).toHaveValue(/exports\/$/);
    await dialog.getByRole('button', { name: 'Lên thư mục cha' }).click();
    await expect(location).not.toHaveValue(/exports\/$/);
    await dialog.getByRole('button', { name: 'Chọn thư mục này' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
      'Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ',
    );
    await expect(dialog).toBeVisible();

    await dialog.getByRole('button', { name: 'Huỷ' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('clicking "Đổi thư mục" again and again sends nothing and leaves the dashboard responsive', async ({
    page,
  }) => {
    const posts: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/api/storage/change-folder')) {
        posts.push(request.url());
      }
    });
    await page.goto(`${pickerServer.url}/settings`);
    for (let attempt = 0; attempt < 8; attempt++) {
      await storageRow(page, 'Cơ sở dữ liệu').getByRole('button', { name: 'Đổi thư mục' }).click();
      await expect(page.getByRole('dialog', { name: 'Cơ sở dữ liệu' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(posts).toHaveLength(0);

    await page
      .getByRole('navigation', { name: 'Điều hướng chính' })
      .getByRole('link', { name: 'Tổng quan' })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Tổng quan hôm nay');
  });
});

test.describe('real data', () => {
  test('a level the user is on cannot be removed', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    const dialog = await openModule(page, 'Grade roles');
    await dialog.getByRole('button', { name: 'Bỏ bậc PE2', exact: true }).click();
    await expect(dialog.getByText('⚠ Không bỏ được bậc PE2: Tôi đang ở bậc này')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Lưu bộ tiêu chí' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await dialog.getByRole('button', { name: 'Huỷ thay đổi' }).click();
    await expect(dialog.getByLabel('Tên bậc 2')).toHaveValue('PE2');
    await expect(dialog.getByText('Chưa có thay đổi')).toBeVisible();
  });

  test('the criteria are edited in the popup and the Grade screen follows', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    const dialog = await openModule(page, 'Grade roles');
    await dialog.getByLabel('Tên mục', { exact: true }).fill('Tổ chức');
    await dialog.getByRole('button', { name: 'Sửa topic Gắn kết & phối hợp' }).click();
    await dialog.getByLabel('Tên topic', { exact: true }).fill('Phối hợp liên team');
    await dialog.getByLabel('Tên bậc 2').fill('L2');
    await expect(dialog.getByText('Có thay đổi chưa lưu')).toBeVisible();
    await dialog.getByRole('button', { name: 'Lưu bộ tiêu chí' }).click();
    await expect(dialog.getByText('Chưa có thay đổi')).toBeVisible();
    await expect(dialog.getByText('Đang dùng nội dung mẫu')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/settings-grade-criteria-edited.png', fullPage: true });

    await page.goto(`${real.url}/grade`);
    await expect(page.getByRole('tab', { name: /Tổ chức/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Phối hợp liên team' })).toBeVisible();
    await expect(page.locator('#sec-members').getByRole('button', { name: /Tôi/ })).toHaveText(
      'TTôiDev · L2 · đầy đủ',
    );
    await expect(page.getByRole('button', { name: 'L2 · hiện tại' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('nội dung tiêu chí đang là mẫu')).toHaveCount(0);

    await page.goto(`${real.url}/settings`);
    const again = await openModule(page, 'Grade roles');
    await expect(again.getByLabel('Tên mục', { exact: true })).toHaveValue('Tổ chức');
  });

  test('switching a source off updates the diagram, the popup and survives a reload', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    const jiraNode = page.getByRole('button', { name: 'Tắt Jira' });
    await expect(jiraNode).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('8/8').first()).toBeVisible();

    await jiraNode.click();
    await expect(page.getByRole('button', { name: 'Bật Jira' })).toHaveCount(1);
    await expect(page.getByText('7/8')).toBeVisible();

    await page.reload();
    await expect(page.getByText('7/8')).toBeVisible();
    const dialog = await openModule(page, 'Jira');
    await expect(dialog.getByRole('button', { name: 'Bật Jira' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Bật Jira' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByText('8/8').first()).toBeVisible();
  });

  test('a change made in one tab appears in another without reloading', async ({ context }) => {
    const first = await context.newPage();
    const second = await context.newPage();
    await first.goto(`${real.url}/settings`);
    await second.goto(`${real.url}/settings`);
    const secondDialog = await openModule(second, 'Lịch họp');
    await expect(secondDialog.getByRole('button', { name: 'Tắt agent Scribe', exact: true })).toBeVisible();

    const firstDialog = await openModule(first, 'Lịch họp');
    await firstDialog.getByRole('button', { name: 'Tắt agent Scribe', exact: true }).click();
    await expect(secondDialog.getByRole('button', { name: 'Bật agent Scribe', exact: true })).toBeVisible({
      timeout: 1000,
    });
  });

  test('changes the model, effort and log options of a module agent', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    let dialog = await openModule(page, 'Việc cá nhân');
    const planner = agentRow(page, dialog, 'Planner');
    await planner.getByLabel('Model').selectOption('Opus 5.5');
    await planner.getByLabel('Effort').selectOption('xhigh');
    await expect(dialog.getByRole('button', { name: 'Kèm _summary: không' })).toHaveCount(2);
    await dialog.getByRole('button', { name: 'Kèm _summary: không' }).first().click();
    await expect(dialog.getByRole('button', { name: 'Kèm _summary: không' })).toHaveCount(1);

    await page.reload();
    await expect(page.getByText('Planner · Opus 5.5 · log plan và ghi chú')).toBeVisible();
    dialog = await openModule(page, 'Việc cá nhân');
    const reloaded = agentRow(page, dialog, 'Planner');
    await expect(reloaded.getByLabel('Model')).toHaveValue('Opus 5.5');
    await expect(reloaded.getByLabel('Effort')).toHaveValue('xhigh');
    await expect(dialog.getByRole('button', { name: 'Kèm _summary: không' })).toHaveCount(1);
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
      .getByRole('link', { name: 'Kênh thông báo' })
      .click();
    await expect(page).toHaveURL(`${real.url}/settings#sec-channels`);
    await expect(page.getByRole('heading', { level: 2, name: 'Kênh thông báo' })).toBeInViewport();
  });
});

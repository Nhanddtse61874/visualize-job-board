import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

let demo: TestServer;
// Approving a result changes the data, so the tests that do it have a demo server of their own.
let flows: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4140, { DEMO: '1' });
  flows = await startTestServer(4142, { DEMO: '1' });
  // Jira points at a port nothing listens on, so this server never opens the Atlassian sign-in page.
  real = await startTestServer(4141, { ATLASSIAN_MCP_URL: 'http://127.0.0.1:4148/mcp' });
});
test.afterAll(async () => {
  await demo.dispose();
  await flows.dispose();
  await real.dispose();
});

const runsSection = (page: Page) => page.getByRole('region', { name: /^Lần chạy/ });
const flowSection = (page: Page) => page.locator('section[aria-labelledby="flow-title"]');
const timeline = (page: Page) => page.getByRole('region', { name: 'Dòng thời gian bàn giao' });
const sessionPanel = (page: Page) => page.getByRole('complementary');
const runRow = (page: Page, text: RegExp) => runsSection(page).getByRole('button', { name: text });

test.describe('demo data', () => {
  test('shows the Agent & phase screen of the design', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent & phase');
    await expect(
      page.getByText(
        'Chạy theo plugin AIDD của từng team · mỗi phase = 1 agent = 1 session · chạy lại phase thì dùng lại session cũ · trang này chỉ hiển thị',
      ),
    ).toBeVisible();

    // Navigation badge: the number of running phases.
    const navLink = page
      .getByRole('navigation', { name: 'Điều hướng chính' })
      .getByRole('link', { name: /Agent & phase/ });
    await expect(navLink).toHaveText('Agent & phase3');
    await expect(navLink).toHaveAttribute('aria-current', 'page');

    // Roster and KPI row.
    const header = page.locator('main header');
    await expect(header).toContainText('Agent từ plugin aidd-game');
    for (const chip of [
      'Team Lead · Opus 5.5',
      'Design · Opus 5.5',
      'Develop · Sonnet 5.5',
      'QA · Sonnet 5.5',
      'Supervisor · Opus 5.5',
      'Scribe · Haiku 5.5',
      'Planner · Sonnet 5.5',
      'Assistant · Haiku 5.5',
    ]) {
      await expect(header.getByText(chip, { exact: true })).toBeVisible();
    }
    const kpis = page.getByRole('region', { name: 'Chỉ số' });
    await expect(kpis.locator('> div')).toHaveText([
      'Lần chạy đang mở7',
      'Phase đang chạy3',
      'Chờ bạn xác nhận3',
      'Phase lỗi1',
      'Token hôm nay2.41M',
      'Chi phí hôm nay$15.52',
    ]);

    // Run list: first page of five groups.
    const runs = runsSection(page);
    await expect(runs.getByRole('heading', { level: 2 })).toHaveText('Lần chạy · 21');
    await expect(
      runs.getByText(
        'Mỗi lần chạy đặt tên theo công việc (ticket Jira, đánh giá grade, log họp) · ticket lớn gom các sub-task bên dưới, mỗi sub-task là 1 lần chạy riêng',
      ),
    ).toBeVisible();
    const parent = runs.getByRole('button', { name: 'Xem session Team Lead của PROJ-140' });
    await expect(parent).toContainText('Story');
    await expect(parent).toContainText('PROJ-140 · Lobby realtime v2');
    await expect(parent).toContainText('4 sub-task');
    await expect(parent).toContainText('0/4 xong · 1 chờ bạn · 1 lỗi · 1 đang chạy');
    await expect(parent).toContainText('$11.57');
    const second = runs.getByRole('button', { name: 'Xem session Team Lead của PROJ-146' });
    await expect(second).toContainText('2 sub-task · +1 bạn tự làm');
    await expect(second).toContainText('0/2 xong · 2 đang chạy');
    await expect(second).toContainText('$2.74');

    await expect(runRow(page, /PROJ-142 · Refactor lobby socket handlers/)).toHaveText(
      '20/11Sub-taskPROJ-142 · Refactor lobby socket handlersDevelop · đang chạy$5.89',
    );
    await expect(runRow(page, /PROJ-142 · Refactor/)).toHaveAttribute('aria-pressed', 'true');
    await expect(runRow(page, /PROJ-147 · Migration bảng sessions/)).toContainText(
      'Chờ xác nhận bàn giao → Develop',
    );
    await expect(runRow(page, /PROJ-149 · E2E test lobby/)).toContainText('QA · lỗi');
    await expect(runRow(page, /PROJ-152 · Chặn join khi phòng đầy/)).toHaveText(
      '20/11Sub-taskPROJ-152 · Chặn join khi phòng đầyChưa bắt đầu—',
    );
    await expect(runRow(page, /ASSIST · Gợi ý khối tập trung và chuẩn bị 1:1/)).toContainText('$0.02');
    // Newest first by day and start time: the 19/11 ticket is on the next page.
    await expect(runRow(page, /PROJ-138 · Fix reconnect khi mất mạng/)).toHaveCount(0);
    await expect(runRow(page, /PROJ-151 · Cập nhật tài liệu deploy/)).toHaveText(
      '20/11TaskPROJ-151 · Cập nhật tài liệu deployClaude Code xong · chờ bạn duyệt$0.48',
    );
    await expect(runs.getByText('Hiển thị 1–5 / 15')).toBeVisible();
    await expect(runs.getByRole('button', { name: /^Trang \d$/ })).toHaveCount(3);

    // Phase graph of the selected run (PROJ-142, Develop running).
    const flow = flowSection(page);
    await expect(flow.getByRole('heading', { level: 2 })).toHaveText(
      'PROJ-142 · Refactor lobby socket handlers',
    );
    await expect(
      flow.getByText(
        'Team Game · plugin aidd-game · Sub-task · 20/11 · 3 phase · Develop · đang chạy · tổng $5.89',
      ),
    ).toBeVisible();
    await expect(
      flow.getByText('Thuộc PROJ-140 · Lobby realtime v2 · Team Lead và các sub-task:'),
    ).toBeVisible();
    await expect(flow.getByRole('button', { name: 'PROJ-140 · Team Lead', exact: true })).toBeVisible();
    for (const label of ['Hoàn tất', 'Đang chạy', 'Chờ bạn', 'Lỗi', 'Chưa tới', 'Bỏ qua']) {
      await expect(flow.getByText(label, { exact: true }).first()).toBeVisible();
    }
    await expect(flow.getByText('PHASE · MỖI NODE LÀ 1 SESSION')).toBeVisible();
    await expect(flow.getByText('BÀN GIAO', { exact: true })).toBeVisible();
    await expect(
      flow.getByRole('button', { name: 'Xem session Team Lead của ticket cha PROJ-140' }),
    ).toHaveText('TỪ PROJ-140Team Lead');
    await expect(flow.getByText('PR #221 · CI đang chạy')).toBeVisible();
    await expect(flow.getByRole('button', { name: 'Phase Design, Hoàn tất' })).toHaveText(
      'DesignOpus 5.5PROJ-142 · DesignHoàn tất22m$2.05ctx 31%',
    );
    const develop = flow.getByRole('button', { name: 'Phase Develop, Đang chạy' });
    await expect(develop).toHaveText('DevelopSonnet 5.5PROJ-142 · DevelopĐang chạy18m$3.84ctx 38%');
    await expect(develop).toHaveAttribute('aria-pressed', 'true');
    await expect(flow.getByRole('button', { name: 'Phase QA, Chưa tới' })).toHaveText(
      'QASonnet 5.5PROJ-142 · QAChưa tới——ctx —',
    );
    await expect(flow.getByText('Từ PROJ-140 · Đã bàn giao · 08:11 → Design')).toBeVisible();
    await expect(flow.getByText('Đã bàn giao · 10:05 → Develop')).toBeVisible();
    await expect(flow.getByText('Chưa tới → QA')).toBeVisible();
    await expect(flow.getByRole('button', { name: 'Mở session để xác nhận' })).toHaveCount(0);

    // Handoff timeline.
    await expect(timeline(page).getByRole('listitem')).toHaveText([
      '08:11Team Lead rã ticket cha PROJ-140 và bàn giao requirement.md, tasks.md (phần PROJ-142) cho Design.',
      '09:42Design bắt đầu session “PROJ-142 · Design” để thiết kế giải pháp.',
      '10:05Design bàn giao design.md cho Develop.',
      '10:05Develop bắt đầu session “PROJ-142 · Develop” để implement theo design.',
    ]);

    // Session panel.
    const panel = sessionPanel(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Develop');
    await expect(panel.getByText('PROJ-142 · Develop · Sonnet 5.5')).toBeVisible();
    for (const metric of ['Thời gian18m', 'Token412k', 'Chi phí$3.84', 'Context38%']) {
      await expect(panel.getByText(metric, { exact: true })).toBeVisible();
    }
    await expect(panel.getByRole('tab')).toHaveText(['Chat', 'Bàn giao', 'Thông tin']);
    await expect(panel.getByRole('tab', { name: 'Chat' })).toHaveAttribute('aria-selected', 'true');
    for (const text of [
      'NHẬN BÀN GIAO',
      'Nhận bàn giao: design.md',
      'Mình là agent Develop, nhiệm vụ implement theo design cho PROJ-142.',
      'Read .planning/PROJ-142/design.md',
      'Write PR #221 (đang làm)',
      'Đang làm… (18m, 412k token)',
    ]) {
      await expect(panel.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(panel.getByPlaceholder('Nhắn cho agent Develop… (Enter để gửi)')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Mở session', exact: true })).toBeVisible();

    await page.screenshot({ path: 'test-results/agents-demo.png', fullPage: true });
  });

  test('selecting a run that waits for confirmation shows the handoff card and the notice', async ({
    page,
  }) => {
    await page.goto(`${demo.url}/agents`);
    await runRow(page, /PROJ-147 · Migration bảng sessions/).click();

    const flow = flowSection(page);
    await expect(flow.getByRole('heading', { level: 2 })).toHaveText('PROJ-147 · Migration bảng sessions');
    await expect(flow.getByText('Chờ bạn xác nhận → Develop')).toBeVisible();
    await expect(flow.getByText('migration-plan.md')).toBeVisible();
    // The phase that waits for the user is selected; AIDD's confirmation is given in the session, not here.
    const panel = sessionPanel(page);
    await expect(flow.getByRole('button', { name: 'Phase Design, Chờ bạn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Design');
    await expect(
      panel.getByText('AIDD đang chờ bạn xác nhận bàn giao cho Develop trong session này'),
    ).toBeVisible();
    await expect(
      panel.getByText('Đã xong phase Design. Bàn giao: design.md, migration-plan.md'),
    ).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Duyệt kết quả' })).toHaveCount(0);
    await expect(timeline(page).getByRole('listitem').last()).toHaveText(
      'bây giờDesign đã xong, AIDD chờ bạn xác nhận trong session để bàn giao design.md, migration-plan.md cho Develop.',
    );

    await flow.getByRole('button', { name: 'Mở session để xác nhận' }).click();
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Design');
    await expect(
      panel.getByText('AIDD đang chờ bạn xác nhận bàn giao cho Develop trong session này'),
    ).toBeVisible();
    await expect(
      panel.getByText('Đã xong phase Design. Bàn giao: design.md, migration-plan.md'),
    ).toBeVisible();

    await flow.getByRole('button', { name: 'Phase QA, Chưa tới' }).click();
    await expect(
      panel.getByText('Phase này chưa bắt đầu. Session sẽ được AIDD tạo khi phase trước bàn giao xong.'),
    ).toBeVisible();
    await expect(panel.getByRole('tab')).toHaveCount(0);
  });

  test('PLAN runs say that their proposal waits, was dropped or was replaced', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    const runs = runsSection(page);
    await runs.getByLabel('Tìm').fill('Onboarding');
    const waiting = runRow(page, /PLAN · Onboarding 2 bạn mới tháng 12 · đề xuất từ nhật ký 20[/]11/);
    await expect(waiting).toContainText('Planner xong · chờ bạn duyệt');
    await waiting.click();
    const panel = sessionPanel(page);
    await expect(panel.getByText('Đề xuất của agent đang chờ bạn duyệt ở Việc cá nhân')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Duyệt kết quả' })).toHaveCount(0);
    await expect(flowSection(page).getByText('Chờ bạn duyệt', { exact: true })).toBeVisible();

    await runRow(page, /đề xuất từ nhật ký 18[/]11/).click();
    await expect(flowSection(page).getByText('Bạn đã bỏ đề xuất')).toBeVisible();
    await runs.getByLabel('Tìm').fill('Chuẩn hóa quy trình code review');
    await runRow(page, /đề xuất từ nhật ký 17[/]11/).click();
    await expect(flowSection(page).getByText('Đề xuất đã được thay')).toBeVisible();
  });

  test('a Planner proposal makes its run wait until the proposal is applied or dropped', async ({ page }) => {
    await page.goto(`${flows.url}/tasks`);
    await page
      .getByLabel('Hôm nay bạn đã làm gì cho task này')
      .fill('Xong lazy-load lịch sử ván, p50 còn 1,1s');
    await page.getByRole('button', { name: 'Gửi cho session' }).click();
    await expect(page.getByText('Đề xuất từ Planner')).toBeVisible();

    await page.goto(`${flows.url}/agents`);
    const row = runsSection(page).getByRole('button', {
      name: /PLAN · Giảm thời gian vào lobby dưới 1 giây · đề xuất từ nhật ký 20\/11/,
    });
    await expect(row).toContainText('Planner xong · chờ bạn duyệt');
    await row.click();
    await expect(flowSection(page).getByRole('button', { name: 'Phase Planner, Chờ bạn' })).toBeVisible();
    await expect(flowSection(page).getByText('Chờ bạn duyệt', { exact: true })).toBeVisible();
    const panel = sessionPanel(page);
    await expect(panel.getByText('Đề xuất của agent đang chờ bạn duyệt ở Việc cá nhân')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Duyệt kết quả' })).toHaveCount(0);

    // Dropping the proposal on its own screen finishes the run, and says so.
    await page.goto(`${flows.url}/tasks`);
    await page.getByRole('button', { name: 'Bỏ đề xuất' }).click();
    await page.goto(`${flows.url}/agents`);
    await expect(row).toContainText('Hoàn tất');
    await row.click();
    await expect(flowSection(page).getByText('Bạn đã bỏ đề xuất')).toBeVisible();
  });

  test('a finished agent waits for your review, and "Duyệt kết quả" marks it done', async ({ page }) => {
    await page.goto(`${flows.url}/agents`);
    await runRow(page, /PROJ-151 · Cập nhật tài liệu deploy/).click();

    const flow = flowSection(page);
    await expect(flow.getByRole('button', { name: 'Phase Claude Code, Chờ bạn' })).toBeVisible();
    const panel = sessionPanel(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Claude Code');
    await expect(
      panel.getByText('Agent đã xong · xem kết quả rồi duyệt, cần sửa thì nhắn cho agent'),
    ).toBeVisible();
    await expect(panel.getByText('Đã xong phase Claude Code. Bàn giao: deploy-guide.md')).toBeVisible();
    await expect(timeline(page).getByRole('listitem').last()).toHaveText(
      'bây giờClaude Code đã xong, chờ bạn duyệt kết quả: deploy-guide.md.',
    );
    await page.screenshot({ path: 'test-results/agents-review-demo.png', fullPage: true });

    await panel.getByRole('button', { name: 'Duyệt kết quả' }).click();
    await expect(flow.getByRole('button', { name: 'Phase Claude Code, Hoàn tất' })).toBeVisible();
    await expect(runRow(page, /PROJ-151/)).toContainText('Hoàn tất');
    await expect(panel.getByRole('button', { name: 'Duyệt kết quả' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Chỉ số' }).locator('> div').nth(2)).toHaveText(
      'Chờ bạn xác nhận2',
    );
    await expect(timeline(page).getByRole('listitem').last()).toHaveText('✓END Chưa có PR.');
  });

  test('a parent ticket folds its sub-tasks and opens the Team Lead session', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    const toggle = page.getByRole('button', { name: 'Mở hoặc thu gọn sub-task của PROJ-140' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveText('▾');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveText('▸');
    await expect(runRow(page, /PROJ-142 · Refactor/)).toHaveCount(0);
    await expect(runRow(page, /PROJ-148 · UI bảng kết quả cuối ván/)).toBeVisible();
    await toggle.click();
    await expect(runRow(page, /PROJ-142 · Refactor/)).toBeVisible();

    await page.getByRole('button', { name: 'Xem session Team Lead của PROJ-140' }).click();
    const flow = flowSection(page);
    await expect(flow.getByRole('heading', { level: 2 })).toHaveText('PROJ-140 · Lobby realtime v2');
    await expect(flow.getByRole('button', { name: 'Bắt đầu PROJ-140' })).toHaveText('STARTPROJ-140');
    await expect(flow.getByText('Rã thành 4 sub-task')).toBeVisible();
    await expect(sessionPanel(page).getByRole('heading', { level: 2 })).toHaveText('Agent Team Lead');
    await expect(timeline(page).getByRole('listitem').last()).toHaveText('✓END Rã thành 4 sub-task.');

    // From a sub-task, the pill "TỪ PROJ-140" leads back to the parent's Team Lead.
    await flow.getByRole('button', { name: 'PROJ-149', exact: true }).click();
    await expect(flow.getByRole('heading', { level: 2 })).toHaveText('PROJ-149 · E2E test lobby');
    await expect(sessionPanel(page).getByRole('heading', { level: 2 })).toHaveText('Agent QA');
    await expect(sessionPanel(page).getByText('LỖI', { exact: true })).toBeVisible();
    await expect(flow.getByText('Bỏ qua · cấu hình team')).toBeVisible();
    await flow.getByRole('button', { name: 'Xem session Team Lead của ticket cha PROJ-140' }).click();
    await expect(flow.getByRole('heading', { level: 2 })).toHaveText('PROJ-140 · Lobby realtime v2');
  });

  test('picking a phase node and switching tabs', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    const flow = flowSection(page);
    const panel = sessionPanel(page);

    await flow.getByRole('button', { name: 'Phase Design, Hoàn tất' }).click();
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Design');
    await expect(panel.getByText('ĐẦU VÀO', { exact: true })).toBeVisible();
    await expect(panel.getByText('KẾT QUẢ', { exact: true })).toBeVisible();

    await panel.getByRole('tab', { name: 'Bàn giao' }).click();
    await expect(panel.getByText('NHẬN TỪ PHASE TRƯỚC · PROJ-140 · Team Lead')).toBeVisible();
    for (const line of [
      '← Jira PROJ-142',
      '← PROJ-140/requirement.md',
      '← PROJ-140/tasks.md',
      '→ design.md',
    ]) {
      await expect(panel.getByText(line, { exact: true })).toBeVisible();
    }
    await expect(panel.getByText('BÀN GIAO CHO PHASE SAU · Develop')).toBeVisible();
    await expect(
      panel.getByText(
        'Theo plugin aidd-game · file bàn giao do AIDD tạo trong .planning/PROJ-142/ · dashboard chỉ đọc để hiển thị',
      ),
    ).toBeVisible();

    await panel.getByRole('tab', { name: 'Thông tin' }).click();
    for (const row of [
      'Team · pluginTeam Game · aidd-game',
      'AgentDesign',
      'ModelOpus 5.5 (theo plugin)',
      'SessionPROJ-142 · Design',
      'Số lượt chạy1',
      'Bắt đầu09:42',
      'Thư mục bàn giao.planning/PROJ-142/',
      'Nhiệm vụthiết kế giải pháp',
    ]) {
      await expect(panel.getByText(row, { exact: true })).toBeVisible();
    }

    // Picking another node goes back to the chat.
    await flow.getByRole('button', { name: 'Phase QA, Chưa tới' }).click();
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent QA');
    await flow.getByRole('button', { name: 'Phase Develop, Đang chạy' }).click();
    await expect(panel.getByRole('tab', { name: 'Chat' })).toHaveAttribute('aria-selected', 'true');
  });

  test('a run with a loop back shows the re-run rounds', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    await runsSection(page).getByRole('button', { name: 'Trang 2' }).click();
    await runRow(page, /PROJ-138 · Fix reconnect khi mất mạng/).click();
    const flow = flowSection(page);
    await expect(flow.getByText('↻ QA trả về 08:31 · Develop dùng lại session cũ')).toBeVisible();
    await expect(flow.getByText('↻ 2 lượt · cùng session')).toHaveCount(2);
    await expect(flow.getByText('PR #212 đã merge')).toBeVisible();
    await expect(
      timeline(page).getByText(
        'trả về Develop (2 test reconnect fail) → Develop tiếp tục trong session cũ “PROJ-138 · Develop”, lượt 2.',
      ),
    ).toBeVisible();
    await flow.getByRole('button', { name: 'Phase Develop, Hoàn tất' }).click();
    await expect(
      sessionPanel(page).getByText(
        'Lượt 2 · phase được chạy lại sau khi QA trả về · tiếp tục trong cùng session này',
      ),
    ).toBeVisible();
    await sessionPanel(page).getByRole('tab', { name: 'Thông tin' }).click();
    await expect(
      sessionPanel(page).getByText('Số lượt chạy2 · dùng lại session cũ, không tạo mới', { exact: true }),
    ).toBeVisible();
  });

  test('search, date range and pagination filter the run list', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    const runs = runsSection(page);

    // Pagination.
    await runs.getByRole('button', { name: 'Trang 2' }).click();
    await expect(runs.getByText('Hiển thị 6–10 / 15')).toBeVisible();
    await expect(runRow(page, /GRADE · Đánh giá grade roles FY2026_2nd · lần #3/)).toBeVisible();
    await runs.getByRole('button', { name: 'Trang sau' }).click();
    await expect(runs.getByText('Hiển thị 11–15 / 15')).toBeVisible();
    await expect(runRow(page, /LOG · Log họp · Design review màn hình kết quả/)).toBeVisible();
    await expect(runRow(page, /PROJ-120 · Lobby realtime cơ bản/)).toContainText('28/10');
    await expect(runs.getByRole('button', { name: 'Trang 3' })).toHaveAttribute('aria-current', 'page');

    // Sorting flips the whole list and goes back to the first page.
    await runs.getByLabel('Sắp xếp').selectOption('asc');
    await expect(runs.getByText('Hiển thị 1–5 / 15')).toBeVisible();
    await expect(runRow(page, /PROJ-120 · Lobby realtime cơ bản/)).toBeVisible();
    await expect(runRow(page, /PROJ-142 · Refactor lobby socket handlers/)).toHaveCount(0);
    await runs.getByLabel('Sắp xếp').selectOption('desc');
    await expect(runRow(page, /PROJ-120 · Lobby realtime cơ bản/)).toHaveCount(0);

    // Search by a parent ticket's title keeps its sub-tasks and goes back to the first page.
    await runs.getByLabel('Tìm').fill('lobby realtime v2');
    await expect(runs.getByRole('button', { name: 'Xem session Team Lead của PROJ-140' })).toBeVisible();
    await expect(runRow(page, /PROJ-152 · Chặn join/)).toBeVisible();
    await expect(runs.getByRole('button', { name: 'Xem session Team Lead của PROJ-146' })).toHaveCount(0);
    await expect(runs.getByText(/^Hiển thị/)).toHaveCount(0);

    await runs.getByLabel('Tìm').fill('migration');
    await expect(runs.getByRole('button', { name: 'Xem session Team Lead của PROJ-140' })).toContainText(
      '4 sub-task · 1 khớp lọc',
    );
    await expect(runRow(page, /PROJ-142 · Refactor/)).toHaveCount(0);

    await runs.getByLabel('Tìm').fill('không có gì khớp');
    await expect(runs.getByText('Không có lần chạy nào khớp bộ lọc.')).toBeVisible();
    await runs.getByLabel('Tìm').fill('');

    // Quick ranges are relative to today (20/11/2026 in demo mode).
    await runs.getByRole('button', { name: 'Hôm nay' }).click();
    await expect(runs.getByRole('button', { name: 'Hôm nay' })).toHaveAttribute('aria-pressed', 'true');
    await expect(runs.getByLabel('Từ ngày')).toHaveValue('2026-11-20');
    await expect(runs.getByLabel('Đến ngày')).toHaveValue('2026-11-20');
    await expect(runRow(page, /ASSIST · /)).toBeVisible();
    await expect(runRow(page, /PROJ-138 · /)).toHaveCount(0);

    await runs.getByRole('button', { name: '7 ngày' }).click();
    await expect(runs.getByLabel('Từ ngày')).toHaveValue('2026-11-14');
    await expect(runs.getByText('Hiển thị 1–5 / 12')).toBeVisible();

    await runs.getByRole('button', { name: 'Tháng này' }).click();
    await expect(runs.getByLabel('Từ ngày')).toHaveValue('2026-11-01');
    await expect(runs.getByLabel('Đến ngày')).toHaveValue('2026-11-30');
    await expect(runs.getByText('Hiển thị 1–5 / 14')).toBeVisible();

    await runs.getByLabel('Đến ngày').fill('2026-11-05');
    await expect(runRow(page, /PROJ-125 · Lỗi hiển thị vai trò khi reload/)).toContainText('03/11');
    await expect(runs.getByRole('button', { name: /^Xem session Team Lead/ })).toHaveCount(0);

    await runs.getByRole('button', { name: 'Tất cả' }).click();
    await expect(runs.getByText('Hiển thị 1–5 / 15')).toBeVisible();
  });

  test('sending a message appends it to the chat of the selected phase', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    await runRow(page, /PROJ-148 · UI bảng kết quả cuối ván/).click();
    const panel = sessionPanel(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Design');

    const input = panel.getByLabel('Nhắn cho agent');
    await input.fill('ưu tiên bản mobile trước');
    await input.press('Enter');
    await expect(panel.getByText('ưu tiên bản mobile trước', { exact: true })).toBeVisible();
    await expect(panel.getByText('Đã nhận. Mình sẽ xử lý trong session PROJ-148 · Design.')).toBeVisible();
    await expect(input).toHaveValue('');

    await input.fill('thêm trạng thái hòa');
    await panel.getByRole('button', { name: 'Gửi' }).click();
    await expect(panel.getByText('thêm trạng thái hòa', { exact: true })).toBeVisible();
    await expect(panel.getByText('Đã nhận. Mình sẽ xử lý trong session PROJ-148 · Design.')).toHaveCount(2);

    // Other phases keep their own chat.
    await runRow(page, /PROJ-142 · Refactor/).click();
    await expect(panel.getByText('ưu tiên bản mobile trước')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Mở session', exact: true })).toBeEnabled();
    await panel.getByRole('button', { name: 'Mở session', exact: true }).click();
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Develop');
  });

  test('the section list jumps to a section', async ({ page }) => {
    await page.goto(`${demo.url}/agents`);
    await page.getByRole('button', { name: 'Đi tới mục trên trang' }).click();
    const jump = page.getByRole('navigation', { name: 'Đi tới mục' });
    await expect(jump.getByRole('link')).toHaveText([
      'Lần chạy',
      'Đồ thị phase',
      'Dòng thời gian bàn giao',
      'Session của agent',
    ]);
    await jump.getByRole('link', { name: 'Session của agent' }).click();
    await expect(page).toHaveURL(`${demo.url}/agents#session-title`);
    await expect(sessionPanel(page).getByRole('heading', { level: 2 })).toBeInViewport();
  });
});

test.describe('real data', () => {
  const SESSION = '4a1c3f52-7d0e-4b6a-9c21-0f5e8d7b6a90';

  test('shows an empty screen before any session exists', async ({ page }) => {
    await page.goto(`${real.url}/agents`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent & phase');
    await expect(runsSection(page).getByRole('heading', { level: 2 })).toHaveText('Lần chạy · 0');
    await expect(page.getByText('Không có lần chạy nào khớp bộ lọc.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Chỉ số' }).locator('> div')).toHaveText([
      'Lần chạy đang mở0',
      'Phase đang chạy0',
      'Chờ bạn xác nhận0',
      'Phase lỗi0',
      'Token hôm nay0',
      'Chi phí hôm nay$0.00',
    ]);
    await expect(
      page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: /Agent & phase/ }),
    ).toHaveText('Agent & phase');
    await expect(flowSection(page)).toHaveCount(0);
    await expect(page.getByText('Supervisor · Opus 5.5')).toBeVisible();
  });

  test('posting hook events to /hooks/claude makes a session appear, live', async ({ page, request }) => {
    await page.goto(`${real.url}/agents`);
    // The page hears about sessions over the realtime channel.
    const heard = page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const socket = new WebSocket(`ws://${window.location.host}/ws`);
          socket.onopen = () => document.body.setAttribute('data-listening', 'yes');
          socket.onmessage = (message) => {
            const event = JSON.parse(String(message.data)) as { type: string; payload: { title: string }[] };
            if (event.type !== 'sessions.changed') return;
            socket.close();
            resolve(event.payload.map((session) => session.title));
          };
        }),
    );
    await expect(page.locator('body')).toHaveAttribute('data-listening', 'yes');

    const started = await request.post(`${real.url}/hooks/claude`, {
      data: {
        session_id: SESSION,
        hook_event_name: 'SessionStart',
        source: 'startup',
        cwd: real.home,
        transcript_path: `${real.home}/outside/${SESSION}.jsonl`,
        session_title: 'PROJ-142 · Develop',
        model: 'claude-sonnet-5-5',
        field_from_a_newer_claude_code: true,
      },
    });
    expect(started.ok()).toBe(true);
    expect(await started.json()).toEqual({ ok: true, stored: true });
    expect(await heard).toEqual(['PROJ-142 · Develop']);

    const stopped = await request.post(`${real.url}/hooks/claude`, {
      data: { session_id: SESSION, hook_event_name: 'Stop', last_assistant_message: 'Đã xong.' },
    });
    expect(stopped.ok()).toBe(true);

    const sessions = (await (await request.get(`${real.url}/api/sessions`)).json()) as {
      id: string;
      title: string;
      turn: string;
      hasTranscript: boolean;
      lastMessage: string;
    }[];
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      id: SESSION,
      title: 'PROJ-142 · Develop',
      turn: 'stopped',
      hasTranscript: false,
      lastMessage: 'Đã xong.',
    });

    // Not a hook event: rejected, nothing stored.
    const bad = await request.post(`${real.url}/hooks/claude`, {
      data: { session_id: 'not-a-session', hook_event_name: 'Stop' },
    });
    expect(bad.status()).toBe(400);

    // The hooks source is reported as live.
    const integrations = (await (await request.get(`${real.url}/api/integrations`)).json()) as {
      id: string;
      state: string;
    }[];
    expect(integrations).toContainEqual({ id: 'hooks', state: 'ok' });
  });

  test('the hook script Claude Code runs forwards an event and never fails', async ({ request }) => {
    const script = path.resolve(import.meta.dirname, '../scripts/dev-cockpit-hook.mjs');
    const other = '7b2d9e10-3c4f-4a5b-8d6e-1f2a3b4c5d6e';
    // Colour variables of the test runner would make Node itself print a warning to stderr.
    const env = { ...process.env };
    delete env.NO_COLOR;
    delete env.FORCE_COLOR;
    const run = (port: number, input: string) =>
      spawnSync(process.execPath, [script, String(port)], { input, encoding: 'utf8', timeout: 10_000, env });

    const sent = run(
      real.port,
      JSON.stringify({
        session_id: other,
        hook_event_name: 'SessionStart',
        source: 'startup',
        cwd: real.home,
      }),
    );
    expect([sent.status, sent.stdout, sent.stderr]).toEqual([0, '', '']);
    const sessions = (await (await request.get(`${real.url}/api/sessions`)).json()) as { id: string }[];
    expect(sessions.map((session) => session.id)).toContain(other);

    // Dashboard not running, or garbage on stdin: Claude Code must not notice.
    expect(run(4149, JSON.stringify({ session_id: other, hook_event_name: 'Stop' })).status).toBe(0);
    expect(run(real.port, 'not json').status).toBe(0);
    expect(run(real.port, '').status).toBe(0);
  });

  test('a session that stopped waits for your review until you approve it', async ({ page, request }) => {
    const review = '5c3e8a21-9b4d-4f6a-8e17-2d0c9b1a7f33';
    const hook = (name: string, extra: object = {}) =>
      request.post(`${real.url}/hooks/claude`, {
        data: { session_id: review, hook_event_name: name, cwd: real.home, ...extra },
      });
    expect((await hook('SessionStart', { source: 'startup', session_title: 'PROJ-151' })).ok()).toBe(true);
    expect((await hook('Stop', { last_assistant_message: 'Đã cập nhật.' })).ok()).toBe(true);

    await page.goto(`${real.url}/agents`);
    await expect(runRow(page, /PROJ-151/)).toContainText('Claude Code xong · chờ bạn duyệt');
    await runRow(page, /PROJ-151/).click();
    const panel = sessionPanel(page);
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('Agent Claude Code');
    await panel.getByRole('button', { name: 'Duyệt kết quả' }).click();
    await expect(runRow(page, /PROJ-151/)).toContainText('Hoàn tất');

    // The agent works again and stops once more: its new result waits for review again.
    expect((await hook('UserPromptSubmit', { prompt: 'sửa thêm' })).ok()).toBe(true);
    expect((await hook('Stop', { last_assistant_message: 'Đã sửa.' })).ok()).toBe(true);
    await expect(runRow(page, /PROJ-151/)).toContainText('Claude Code xong · chờ bạn duyệt');
  });
});

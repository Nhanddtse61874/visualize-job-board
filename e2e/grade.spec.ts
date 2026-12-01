import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { startTestServer, type TestServer } from './server';

/** `demo` is only looked at; `flows` is changed by the tests, in order; `real` starts empty. */
let demo: TestServer;
let flows: TestServer;
let notes: TestServer;
let real: TestServer;

test.beforeAll(async () => {
  demo = await startTestServer(4150, { DEMO: '1' });
  flows = await startTestServer(4151, { DEMO: '1' });
  notes = await startTestServer(4153, { DEMO: '1' });
  real = await startTestServer(4152);
});
test.afterAll(async () => {
  await demo.dispose();
  await flows.dispose();
  await notes.dispose();
  await real.dispose();
});

const open = async (page: Page, server: TestServer): Promise<void> => {
  await page.goto(`${server.url}/grade`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Grade roles');
};
const member = (page: Page, name: string): Locator =>
  page.locator('#sec-members').getByRole('button', { name: new RegExp(name) });
/** The column heading of a topic in the score table. */
const topicHead = (page: Page, index: number, name: string): Locator =>
  page.locator('section[aria-labelledby="score-title"]').getByRole('button', {
    name: new RegExp(`^#${index}\\s*${name}$`),
  });
const linksSection = (page: Page): Locator => page.locator('section[aria-labelledby="link-title"]');
const NOTE_LABEL = 'Note chung cho topic này · agent đọc khi đánh giá và map từng ý vào yêu cầu phù hợp';

test.describe('demo data', () => {
  test('shows the Grade screen of the design', async ({ page }) => {
    await open(page, demo);
    await expect(page.getByText('· 10/2026 – 03/2027 · nội dung tiêu chí đang là mẫu')).toBeVisible();
    await expect(page.getByText('FY2026_2nd_toi')).toBeVisible();
    await expect(page.getByText('Lần đánh giá #3 · 18/11 21:30')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chạy đánh giá' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xuất báo cáo · chưa có template' })).toBeVisible();

    await expect(member(page, 'Tôi')).toHaveText('TTôiDev · PE2 · đầy đủ');
    await expect(member(page, 'Minh Anh')).toHaveText('MMinh AnhDev · PE2+ · 1on1');
    await expect(member(page, 'Quang Huy')).toHaveText('QQuang HuyBSE · PE1+ · 1on1');
    await expect(page.getByText('Đầy đủ · agent + evidence + yêu cầu')).toBeVisible();
    await expect(page.getByRole('button', { name: 'PE2 · hiện tại' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('button', { name: 'PE3', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await expect(page.getByRole('tab', { name: /Organization/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: /Production/ })).toHaveText('Production12 topic');
    await expect(
      page.getByRole('heading', { name: 'Điểm theo topic · Organization · 11 topic' }),
    ).toBeVisible();
    await expect(page.getByText('Không có trong tiêu chí Organization')).toHaveCount(2);
    await expect(page.getByText('9/11 topic có yêu cầu ở PE2 · tổng / 9')).toBeVisible();
    await expect(page.getByText('5/11', { exact: true })).toBeVisible();
    await expect(page.getByText('8/10', { exact: true })).toBeVisible();

    await expect(page.getByRole('heading', { level: 2, name: 'Gắn kết & phối hợp' })).toBeVisible();
    await expect(page.getByText('Organization · Topic #1 · mục tiêu 4/5')).toBeVisible();
    await expect(page.getByText('BẠN ĐÃ LÀM GÌ ĐỂ ĐẠT')).toHaveCount(2);
    await expect(
      page.getByText('• Đã điều phối team backend, mobile và QA thống nhất API lobby trước Sprint Review'),
    ).toBeVisible();
    await expect(page.getByLabel(NOTE_LABEL)).toHaveValue(
      'Tháng 11 đã kết nối team mobile và backend để thống nhất API lobby trước Sprint Review.',
    );
    await expect(page.getByRole('img', { name: /Biểu đồ radar .* 11 topic/ })).toBeVisible();

    await expect(page.getByText('Inbox · 2 file chưa phân loại')).toBeVisible();
    for (const folder of [
      'meeting/ 14',
      'sharing/ 3',
      '1on1/ 6',
      'plan/ 9',
      'note/ 5',
      'agent/ 12',
      'tool/ 8',
      'grade/ 3',
    ])
      await expect(page.getByText(folder, { exact: true })).toBeVisible();

    const links = linksSection(page);
    await expect(links.getByText('12liên kết giữa topic')).toBeVisible();
    await expect(links.getByText('4chuỗi')).toBeVisible();
    await expect(links.getByText('16/23topic đã liên kết')).toBeVisible();
    await expect(links.getByText('Topic chưa liên kết · 7')).toBeVisible();
    await expect(links.getByText('Chuỗi 1 · 9 topic')).toBeVisible();
    await expect(
      links.getByText('7 action từ plan, log, note · gắn topic cho từng bước để tạo liên kết'),
    ).toBeVisible();

    await expect(page.getByLabel('Track của Tôi')).toHaveValue('Dev');
    await expect(page.getByLabel('Level hiện tại của Tôi')).toHaveValue('PE2');
    await expect(page.getByText('NOTE · AGENT MAP TỪ NOTE CHUNG')).toBeVisible();
    await expect(
      page.getByText(
        '• Tháng 11 đã kết nối team mobile và backend để thống nhất API lobby trước Sprint Review',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: '+ Note cho yêu cầu này · Chia sẻ thông tin kịp thời cho các bên liên quan',
      }),
    ).toBeVisible();

    await page.screenshot({ path: 'test-results/grade-demo.png', fullPage: true });
  });

  test('the Production tab changes everything inside the frame', async ({ page }) => {
    await open(page, demo);
    await page.getByRole('tab', { name: /Production/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Điểm theo topic · Production · 12 topic' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Chất lượng sản phẩm' })).toBeVisible();
    await expect(page.getByText('Chưa đạt', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Hết phạm vi tab Production · phần bên dưới dùng chung cho cả 2 mục'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Xem nguyên tắc' }).click();
    await expect(page.getByText(/Đánh giá chất lượng và độ lớn của kết quả công việc/)).toBeVisible();
    await page.getByRole('button', { name: 'Thu gọn', exact: true }).click();

    // picking a topic in the table shows its detail
    await topicHead(page, 2, 'Thiết kế kỹ thuật').click();
    await expect(page.getByText('Production · Topic #2 · mục tiêu 4/5')).toBeVisible();
    await expect(page.getByText('Chưa đủ evidence')).toBeVisible();
    await page.screenshot({ path: 'test-results/grade-demo-production.png', fullPage: true });
  });

  test('another member gets the light view with 1on1 notes', async ({ page }) => {
    await open(page, demo);
    await member(page, 'Minh Anh').click();
    await expect(page.getByText('FY2026_2nd_minh-anh')).toBeVisible();
    await expect(page.getByText('Gọn · điểm + note từ 1on1')).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: '1on1 · Minh Anh' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chạy đánh giá' })).toHaveCount(0);
    await expect(page.locator('section[aria-labelledby="logs-title"]')).toHaveCount(0);
    await expect(linksSection(page)).toHaveCount(0);
    await expect(page.getByText('Nhập tay · căn cứ từ log 1on1 · bấm vào số để đổi điểm')).toBeVisible();
    await expect(page.getByText('19/11/2026')).toBeVisible();
    await expect(page.getByText('1on1_minh-anh_20261105.md')).toBeVisible();
    await expect(page.getByText('→ Dẫn buổi sharing về testing trong tháng 12')).toBeVisible();
    await expect(page.getByText('• Đang hơi quá tải vì 2 dự án song song')).toBeVisible();
    await expect(page.getByText('2 buổi trong kỳ')).toBeVisible();

    // date filter: the last 7 days leave one of the two sessions
    await page.getByRole('button', { name: '7 ngày' }).click();
    await expect(page.getByText('Tìm thấy 1/2')).toBeVisible();
    await expect(page.getByText('05/11/2026')).toHaveCount(0);
    await page.getByRole('button', { name: 'Tất cả' }).click();
    await expect(page.getByText('05/11/2026')).toBeVisible();

    // the jump list has "1on1" instead of the entries of the full view
    const jumpButton = page.getByRole('button', { name: 'Đi tới mục trên trang' });
    const jump = page.getByRole('navigation', { name: 'Đi tới mục' });
    await jumpButton.click();
    await expect(jump.getByRole('link')).toHaveText([
      'Thành viên',
      'Trung bình theo role',
      'Bảng điểm theo topic',
      '1on1',
      'Radar hiện tại vs mục tiêu',
      'Nguyên tắc chung',
    ]);
    await jumpButton.click();
    await page.screenshot({ path: 'test-results/grade-demo-light.png', fullPage: true });

    await member(page, 'Tôi').click();
    await jumpButton.click();
    await expect(jump.getByRole('link')).toHaveText([
      'Thành viên',
      'Trung bình theo role',
      'Bảng điểm theo topic',
      'Chi tiết topic',
      'Radar hiện tại vs mục tiêu',
      'Nguyên tắc chung',
      'Kho logs',
      'Liên kết giữa các topic',
    ]);
  });

  test('the period tabs show the links of each period', async ({ page }) => {
    await open(page, demo);
    const links = linksSection(page);
    await expect(links.getByRole('tab', { name: 'FY2026_2nd · 10–03' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await links.getByRole('tab', { name: 'FY2026_1st · 04–09' }).click();
    await expect(links.getByText('3liên kết giữa topic')).toBeVisible();
    await expect(links.getByText('2chuỗi')).toBeVisible();
    await expect(links.getByText('2 action từ plan, log, note')).toBeVisible();

    // a topic of the graph shows what it is linked with
    await links.getByRole('button', { name: 'Kiểm thử & tự động hóa, liên kết với 2 topic' }).click();
    await expect(
      links.getByText('Liên kết với 2 topic · ← dẫn tới topic này, → topic này dẫn tới'),
    ).toBeVisible();
    await expect(links.getByText('qua Viết test cho reconnect')).toHaveCount(2);

    await links.getByRole('tab', { name: 'FY2026_2nd · 10–03' }).click();
    await expect(links.getByText('12liên kết giữa topic')).toBeVisible();
  });

  test('the evaluation window decides which levels are shown', async ({ page }) => {
    await open(page, flows);
    const pe3 = page.getByRole('button', { name: 'PE3', exact: true });
    await pe3.click();
    await expect(pe3).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Kết nối nhiều team để cùng giải quyết vấn đề chung')).toBeVisible();
    await pe3.click();
    await expect(page.getByText('Kết nối nhiều team để cùng giải quyết vấn đề chung')).toHaveCount(0);
  });

  test('a score and a target can be changed and stay changed', async ({ page }) => {
    await open(page, flows);
    await page.getByRole('button', { name: 'Điểm hiện tại Phát triển người khác: 3. Bấm để đổi' }).click();
    const changed = page.getByRole('button', { name: 'Điểm hiện tại Phát triển người khác: 4. Bấm để đổi' });
    await expect(changed).toBeVisible();
    await page.getByLabel('Điểm mục tiêu Phát triển người khác').selectOption('5');
    await expect(page.getByLabel('Điểm mục tiêu Phát triển người khác')).toHaveValue('5');

    await page.reload();
    await expect(changed).toBeVisible();
    await expect(page.getByLabel('Điểm mục tiêu Phát triển người khác')).toHaveValue('5');
  });

  test('"Chạy đánh giá" shows the running session, then proposals the user accepts or keeps', async ({
    page,
  }) => {
    await open(page, flows);
    await page.getByRole('button', { name: 'Chạy đánh giá' }).click();
    await expect(page.getByText('Session G-4 · đang đánh giá 23 topic…')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Đang đánh giá…' })).toBeVisible();
    await expect(page.getByText('Lần đánh giá #4 · 20/11 10:15')).toBeVisible();

    await expect(page.getByRole('button', { name: 'Chấp nhận tất cả đề xuất (3)' })).toBeVisible();
    await expect(page.getByText('AGENT ĐỀ XUẤT', { exact: true })).toBeVisible();
    await expect(page.getByText('4/5', { exact: true })).toBeVisible();
    await expect(page.getByText('độ tin cậy 72%')).toBeVisible();
    await expect(page.getByText(/Đạt đủ 2 yêu cầu PE2\. Buổi AIDD/)).toBeVisible();

    // the score only moves when the user accepts
    await expect(
      page.getByRole('button', { name: 'Điểm hiện tại Gắn kết & phối hợp: 3. Bấm để đổi' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Chấp nhận điểm đề xuất cho Gắn kết & phối hợp' }).click();
    await expect(
      page.getByRole('button', { name: 'Điểm hiện tại Gắn kết & phối hợp: 4. Bấm để đổi' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Chấp nhận tất cả đề xuất (2)' })).toBeVisible();
    await expect(page.getByText('AGENT ĐỀ XUẤT', { exact: true })).toHaveCount(0);

    // "Giữ điểm hiện tại" on the detail of another topic drops its proposal
    await topicHead(page, 4, 'Chia sẻ tri thức').click();
    await expect(page.getByText('độ tin cậy 61%')).toBeVisible();
    await page.getByRole('button', { name: 'Giữ điểm hiện tại' }).click();
    await expect(
      page.getByRole('button', { name: 'Điểm hiện tại Chia sẻ tri thức: 2. Bấm để đổi' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Chấp nhận tất cả đề xuất (1)' }).click();
    await expect(page.getByRole('button', { name: /Chấp nhận tất cả đề xuất/ })).toHaveCount(0);

    await page.getByRole('tab', { name: /Production/ }).click();
    await expect(
      page.getByRole('button', { name: 'Điểm hiện tại Thiết kế kỹ thuật: 4. Bấm để đổi' }),
    ).toBeVisible();
  });

  test('an evidence file opens its quote', async ({ page }) => {
    await open(page, flows);
    const chip = page.getByRole('button', { name: 'meeting_sprint-review-22_20261113.md' });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('13/11 · meeting_sprint-review-22_20261113.md · ý chính')).toBeVisible();
    await expect(page.getByText('“Điều phối 3 team thống nhất API lobby trước buổi demo.”')).toBeVisible();
    await chip.click();
    await expect(page.getByText('“Điều phối 3 team thống nhất API lobby trước buổi demo.”')).toHaveCount(0);
  });

  test('a requirement is discussed with the agent and mapped on request', async ({ page }) => {
    await open(page, flows);
    await page.getByRole('tab', { name: /Production/ }).click();
    await expect(page.getByText('1/2 đạt')).toBeVisible();
    await page.getByRole('button', { name: 'Trao đổi với agent' }).click();
    await expect(page.getByText(/Mình chưa thấy evidence cho yêu cầu này trong kỳ/)).toBeVisible();

    await page.getByLabel('Trả lời agent').fill('Mình đã viết tiêu chuẩn test cho module lobby');
    await page.getByRole('button', { name: 'Gửi' }).click();
    await expect(page.getByLabel('Trả lời agent')).toHaveValue('');
    await expect(
      page.getByText(
        'Đã ghi nhận. Mình chưa map vào yêu cầu này. Khi bạn muốn, bấm “Yêu cầu agent map evidence này”.',
      ),
    ).toBeVisible();
    await expect(page.getByText('1/2 đạt')).toBeVisible();

    await page.getByRole('button', { name: 'Yêu cầu agent map evidence này' }).click();
    await expect(
      page.getByText('Đã map theo yêu cầu của bạn. Evidence lưu thành note_trao-doi-voi-agent_20261120.md.'),
    ).toBeVisible();
    await expect(
      page.getByText('• Theo trao đổi với agent: Mình đã viết tiêu chuẩn test cho module lobby'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'note_trao-doi-voi-agent_20261120.md' })).toBeVisible();
    await expect(page.getByText('2/2 đạt')).toBeVisible();
    await expect(page.getByText('Chưa đạt', { exact: true })).toHaveCount(0);
  });

  test('1on1 lines are extracted from the log and the picked ones saved', async ({ page }) => {
    await open(page, flows);
    await member(page, 'Minh Anh').click();
    await page.getByRole('button', { name: 'Trích từ log 1on1' }).click();
    await expect(page.getByText('1on1_minh-anh_20261120.md · chọn dòng muốn lưu')).toBeVisible();
    await expect(page.getByText('Dẫn buổi sharing về testing trong tháng 12 · đang làm')).toBeVisible();
    await expect(page.getByText('Làm reviewer chính cho module result · xong')).toBeVisible();

    await page.getByRole('button', { name: 'Bỏ chọn: Thử nhận 1 task thiết kế nhỏ' }).click();
    await expect(page.getByRole('button', { name: 'Chọn: Thử nhận 1 task thiết kế nhỏ' })).toBeVisible();
    await page.getByRole('button', { name: 'Lưu vào 1on1' }).click();

    await expect(page.getByText('chọn dòng muốn lưu')).toHaveCount(0);
    await expect(page.getByText('20/11/2026')).toBeVisible();
    await expect(page.getByText('→ Chuẩn bị nội dung cho buổi review giữa kỳ')).toBeVisible();
    await expect(page.getByText('→ Thử nhận 1 task thiết kế nhỏ')).toHaveCount(0);
    await expect(page.getByText('• Cần thêm thời gian cho việc học trong tháng 12')).toBeVisible();
    await expect(page.getByText('Buổi 1on1 1–2 / 3')).toBeVisible();
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(page.getByText('05/11/2026')).toBeVisible();
    await expect(page.getByText('Buổi 1on1 3–3 / 3')).toBeVisible();

    // Oldest first: the saved one is on the last page, not the first.
    const oneOnOne = page.getByRole('complementary', { name: '1on1 · Minh Anh' });
    await oneOnOne.getByLabel('Sắp xếp').selectOption('asc');
    await expect(page.getByText('Buổi 1on1 1–2 / 3')).toBeVisible();
    await expect(page.getByText('05/11/2026')).toBeVisible();
    await expect(page.getByText('20/11/2026')).toHaveCount(0);
    // The one saved just now is the newest: it is on the last page.
    await page.getByRole('button', { name: 'Trang 2' }).click();
    await expect(page.getByText('Buổi 1on1 3–3 / 3')).toBeVisible();
    await expect(page.getByText('20/11/2026')).toBeVisible();
    await expect(page.getByText('05/11/2026')).toHaveCount(0);
  });

  test('"Phân loại" empties the inbox into the folders', async ({ page }) => {
    await open(page, flows);
    await expect(page.getByText('Inbox · 2 file chưa phân loại')).toBeVisible();
    await page.getByRole('button', { name: 'Phân loại' }).click();
    await expect(page.getByText('Inbox · 2 file chưa phân loại')).toHaveCount(0);
    await expect(page.getByText('meeting/ 15', { exact: true })).toBeVisible();
    await expect(page.getByText('tool/ 9', { exact: true })).toBeVisible();
    await expect(page.getByText('sharing/ 3', { exact: true })).toBeVisible();
  });

  test('an action is added from a source and its steps link topics', async ({ page }) => {
    await open(page, flows);
    const links = linksSection(page);
    const sources = links.getByRole('button', { name: /Nguồn tạo liên kết/ });
    await sources.click();
    await expect(links.getByText('Lookback sprint 22').first()).toBeVisible();
    await expect(links.getByText('3 bước · 3 bước đã gắn topic')).toBeVisible();

    await links.getByRole('button', { name: '+ Thêm từ nguồn' }).click();
    await expect(links.getByText('agent_proj-149-e2e-test-lobby_20261120.md · 3 bước')).toBeVisible();
    await expect(links.getByText('note_ke-hoach-release-v2_20261120.md · 2 bước')).toBeVisible();
    await links.getByRole('tab', { name: 'Note', exact: true }).click();
    await expect(links.getByText('note_rui-ro-release_20261119.md · 2 bước')).toBeVisible();
    await links.getByRole('tab', { name: 'Log', exact: true }).click();
    await expect(links.getByText('meeting_incident-mat-ket-noi-lobby_20261103.md · 3 bước')).toBeVisible();
    await links.getByRole('button', { name: 'Thêm', exact: true }).first().click();

    // the steps and their citations come from the source
    await expect(links.getByText('8 action từ plan, log, note')).toBeVisible();
    await expect(links.getByText('3 bước · 0 bước đã gắn topic')).toBeVisible();
    await expect(links.getByText('meeting_incident-mat-ket-noi-lobby_20261103.md › 00:01:10')).toBeVisible();
    await expect(
      links.getByText('meeting_incident-mat-ket-noi-lobby_20261103_summary.md › Action'),
    ).toBeVisible();

    await links
      .getByRole('button', { name: 'Gắn topic cho bước: Phát hiện cảnh báo và khoanh vùng sự cố' })
      .click();
    await expect(
      links.getByText('Nét đứt = topic đã có action khác. Thường mỗi topic chỉ cần 1 action.'),
    ).toBeVisible();
    await links.getByRole('button', { name: '#10 Vận hành & giám sát', exact: true }).click();
    await expect(
      links.getByRole('button', { name: 'Đổi topic của bước: Phát hiện cảnh báo và khoanh vùng sự cố' }),
    ).toHaveText('#10 Vận hành & giám sát');

    await links.getByRole('button', { name: 'Gắn topic cho bước: Khôi phục dịch vụ trong 40 phút' }).click();
    await links.getByRole('button', { name: '#9 Quản lý rủi ro', exact: true }).click();

    // two consecutive tagged steps make a new link and a new chain
    await expect(links.getByText('13liên kết giữa topic')).toBeVisible();
    await expect(links.getByText('Chuỗi 5 · 2 topic')).toBeVisible();
    await expect(links.getByText('Topic chưa liên kết · 5')).toBeVisible();
    await links
      .getByRole('button', { name: 'Liên kết Vận hành & giám sát tới Quản lý rủi ro, 1 action' })
      .click();
    await expect(links.getByText('#10 Vận hành & giám sát → #9 Quản lý rủi ro')).toBeVisible();
    await expect(
      links.getByText('1 action tạo ra liên kết này · bằng chứng lấy từ nguồn thực tế'),
    ).toBeVisible();

    await page.reload();
    await expect(links.getByText('13liên kết giữa topic')).toBeVisible();

    // removing the action removes the link
    await sources.click();
    await links.getByRole('button', { name: /Xử lý sự cố mất kết nối/ }).click();
    await links.getByRole('button', { name: 'Gỡ action' }).click();
    await expect(links.getByText('12liên kết giữa topic')).toBeVisible();
  });

  test('a new member starts empty', async ({ page }) => {
    await open(page, flows);
    await page.getByRole('button', { name: '+ Thêm member' }).click();
    await page.getByLabel('Tên member').fill('Thu Trang');
    // The selects of the member row carry an aria-label; the two of the form do not.
    const form = page.locator('#sec-members select:not([aria-label])');
    await form.nth(0).selectOption('BSE');
    await form.nth(1).selectOption('PE3');
    await page.getByRole('button', { name: 'Tạo member' }).click();

    await expect(member(page, 'Thu Trang')).toHaveText('TThu TrangBSE · PE3 · 1on1');
    await expect(member(page, 'Thu Trang')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('FY2026_2nd_thu-trang')).toBeVisible();
    await expect(
      page.getByText('Chưa có buổi 1on1 nào. Bỏ log 1on1 vào folder logs rồi bấm “Trích từ log 1on1”.'),
    ).toBeVisible();
    await expect(page.getByText('0/11', { exact: true })).toBeVisible();
  });
});

test.describe('notes and report on demo data', () => {
  const FIRST = 'Chủ động phối hợp với thành viên trong team để hoàn thành công việc chung';
  const SECOND = 'Chia sẻ thông tin kịp thời cho các bên liên quan';
  const saved = (page: Page) =>
    page.waitForResponse(
      (response) => response.url().endsWith('/api/grade/req-notes') && response.request().method() === 'PUT',
    );

  test('a note is kept per requirement and the Supervisor never writes over it', async ({ page }) => {
    await open(page, notes);
    await page.getByRole('button', { name: `+ Note cho yêu cầu này · ${SECOND}` }).click();
    const first = saved(page);
    await page
      .getByLabel(`Note cho yêu cầu: ${SECOND}`)
      .fill('Gửi báo cáo tuần cho PM\nBáo rủi ro PROJ-142 sớm');
    await first;
    await page.getByRole('button', { name: 'Xong' }).click();
    await expect(page.getByText('NOTE CỦA BẠN', { exact: true })).toBeVisible();
    await expect(page.getByText('• Gửi báo cáo tuần cho PM')).toBeVisible();
    await expect(page.getByText('• Báo rủi ro PROJ-142 sớm')).toBeVisible();

    // The user rewrites the note the agent mapped: it is theirs from now on.
    await page.getByRole('button', { name: `Sửa note · ${FIRST}` }).click();
    const second = saved(page);
    await page.getByLabel(`Note cho yêu cầu: ${FIRST}`).fill('Kết nối team mobile và backend');
    await second;
    await page.getByRole('button', { name: 'Xong' }).click();
    await expect(page.getByText('NOTE · AGENT MAP TỪ NOTE CHUNG')).toHaveCount(0);

    await page.getByRole('button', { name: 'Chạy đánh giá' }).click();
    await expect(page.getByText('Lần đánh giá #4 · 20/11 10:15')).toBeVisible();
    await expect(page.getByText('• Kết nối team mobile và backend')).toBeVisible();
    await expect(page.getByText('NOTE · AGENT MAP TỪ NOTE CHUNG')).toHaveCount(0);

    await page.reload();
    await expect(page.getByText('• Kết nối team mobile và backend')).toBeVisible();
    await expect(page.getByText('• Gửi báo cáo tuần cho PM')).toBeVisible();
    await page.screenshot({ path: 'test-results/grade-demo-req-notes.png', fullPage: true });
  });

  test('"Xuất báo cáo · chưa có template" leads to the report template in Grade roles settings', async ({
    page,
  }) => {
    await open(page, demo);
    await page.getByRole('button', { name: 'Xuất báo cáo · chưa có template' }).click();
    await expect(page).toHaveURL(/\/settings\?open=grade$/);
    const dialog = page.getByRole('dialog', { name: 'Grade roles' });
    await expect(dialog.getByText('Template báo cáo', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Chưa có template')).toBeVisible();
  });
});

// No agent is used here: the Supervisor and the Assistant are not available to browser tests.
test.describe('real data', () => {
  const PLAN = [
    '# Giảm thời gian vào lobby',
    '',
    '## PDCA · Chu kỳ 1',
    '',
    '### Plan (Lập kế hoạch)',
    '- [x] Phân tích nguyên nhân gốc',
    '',
    '### Do (Thực hiện)',
    '- [ ] Thêm cache danh sách vai trò _(đang làm)_',
    '',
  ].join('\n');

  test('starts with the user alone, the sample criteria and nothing evaluated', async ({ page }) => {
    await open(page, real);
    await expect(member(page, 'Tôi')).toHaveText('TTôiDev · PE2 · đầy đủ');
    // one member, "+ Thêm member" and the six levels
    await expect(page.locator('#sec-members').getByRole('button')).toHaveCount(8);
    await expect(page.getByText('Chưa có lần đánh giá nào')).toBeVisible();
    await expect(page.getByText('nội dung tiêu chí đang là mẫu')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Điểm theo topic · Organization · 11 topic' }),
    ).toBeVisible();
    await expect(page.getByText('0/11', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Chưa đạt', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Inbox ·')).toHaveCount(0);
    await expect(page.getByText('meeting/ 0', { exact: true })).toBeVisible();
    await expect(page.getByText('Topic chưa liên kết · 23')).toBeVisible();
    await page.getByRole('button', { name: /Nguồn tạo liên kết/ }).click();
    await expect(
      page.getByText(
        'Chưa có action nào trong kỳ này. Bấm “+ Thêm từ nguồn” để tạo action từ plan, log hoặc note.',
      ),
    ).toBeVisible();
  });

  test('scores, the target, the window and the note are stored', async ({ page }) => {
    await open(page, real);
    await page.getByRole('button', { name: 'Điểm hiện tại Gắn kết & phối hợp: chưa có. Bấm để đổi' }).click();
    await page.getByRole('button', { name: 'Điểm hiện tại Gắn kết & phối hợp: 1. Bấm để đổi' }).click();
    await page.getByLabel('Điểm mục tiêu Gắn kết & phối hợp').selectOption('4');
    await page.getByRole('button', { name: 'PE3', exact: true }).click();
    const saved = page.waitForResponse((response) => response.url().endsWith('/api/grade/notes/o1'));
    await page.getByLabel(NOTE_LABEL).fill('Đã kết nối 2 team trong tháng');
    await saved;

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Điểm hiện tại Gắn kết & phối hợp: 2. Bấm để đổi' }),
    ).toBeVisible();
    await expect(page.getByLabel('Điểm mục tiêu Gắn kết & phối hợp')).toHaveValue('4');
    await expect(page.getByRole('button', { name: 'PE3', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByLabel(NOTE_LABEL)).toHaveValue('Đã kết nối 2 team trong tháng');
    await expect(page.getByText('thiếu 2.00').first()).toBeVisible();
  });

  test('a plan file of the logs folder becomes an action without any agent', async ({ page }) => {
    const today = new Date();
    const two = (value: number): string => String(value).padStart(2, '0');
    const file = `plan_lobby-load_${today.getFullYear()}${two(today.getMonth() + 1)}${two(today.getDate())}.md`;
    mkdirSync(path.join(real.home, 'logs', 'plan'), { recursive: true });
    writeFileSync(path.join(real.home, 'logs', 'plan', file), PLAN);

    await open(page, real);
    const links = linksSection(page);
    await links.getByRole('button', { name: /Nguồn tạo liên kết/ }).click();
    await links.getByRole('button', { name: '+ Thêm từ nguồn' }).click();
    await expect(links.getByText(`${file} · 2 bước`)).toBeVisible();
    await links.getByRole('button', { name: 'Thêm', exact: true }).click();

    await expect(links.getByText('2 bước · 0 bước đã gắn topic')).toBeVisible();
    await expect(links.getByText(`${file} › Plan › mục 1`)).toBeVisible();
    await expect(links.getByText('Thêm cache danh sách vai trò', { exact: true })).toBeVisible();
    await links.getByRole('button', { name: '+ Thêm từ nguồn' }).click();
    await expect(links.getByText('Không còn nguồn nào chưa dùng ở loại này.')).toBeVisible();

    await links.getByRole('button', { name: 'Gắn topic cho bước: Phân tích nguyên nhân gốc' }).click();
    await links.getByRole('button', { name: '#3 Lookback & giải quyết vấn đề', exact: true }).click();
    await links.getByRole('button', { name: 'Gắn topic cho bước: Thêm cache danh sách vai trò' }).click();
    await links.getByRole('button', { name: '#8 Hiệu năng hệ thống', exact: true }).click();
    await expect(links.getByText('1liên kết giữa topic')).toBeVisible();
    await expect(links.getByText('Chuỗi 1 · 2 topic')).toBeVisible();
    await expect(links.getByText('Topic chưa liên kết · 21')).toBeVisible();
  });

  // Last: these change the level of the user and the template, which the tests above do not expect.
  test('the level and track of the user are changed on the screen', async ({ page }) => {
    await open(page, real);
    await page.getByLabel('Level hiện tại của Tôi').selectOption('PE3');
    await expect(member(page, 'Tôi')).toHaveText('TTôiDev · PE3 · đầy đủ');
    await page.reload();
    await expect(member(page, 'Tôi')).toHaveText('TTôiDev · PE3 · đầy đủ');
    await expect(page.getByLabel('Level hiện tại của Tôi')).toHaveValue('PE3');
    await page.getByLabel('Track của Tôi').selectOption('BSE');
    await expect(member(page, 'Tôi')).toHaveText('TTôiBSE · PE3 · đầy đủ');
  });

  test('the report is exported with the template set in Module & cài đặt', async ({ page }) => {
    await page.goto(`${real.url}/settings`);
    await page.getByRole('button', { name: 'Cài đặt Grade roles' }).click();
    const dialog = page.getByRole('dialog', { name: 'Grade roles' });
    const stored = page.waitForResponse((response) => response.url().endsWith('/api/grade/report-template'));
    await dialog.getByRole('button', { name: 'Dùng template gợi ý' }).click();
    await stored;
    await page.keyboard.press('Escape');

    await open(page, real);
    await page.getByRole('button', { name: 'Xuất báo cáo', exact: true }).click();
    const done = page.getByText(/^Đã xuất .*grade_report_FY\d{4}_(1st|2nd)_toi_\d{8}\.md$/);
    await expect(done).toBeVisible();
    const name = /grade_report_[^/\\]+\.md$/.exec((await done.textContent()) ?? '')?.[0] ?? '';
    const file = path.join(real.home, 'exports', name);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toContain('# Báo cáo grade roles · ');
  });
});

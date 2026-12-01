import type { NotificationsService } from './notifications.service.js';

/**
 * The bell on design/prototype/Main.dc.html shows four unread notifications; they mirror four of the
 * five items of "Cần bạn xử lý" on the same screen (the review of PROJ-151 has none of its own).
 */
export function seedDemoNotifications(notifications: NotificationsService): void {
  // The design shows this one although its rule is off by default, so it is recorded regardless.
  notifications.notify(
    {
      rule: 'nDue',
      title: 'Ticket đến hạn hôm nay',
      body: 'PROJ-150 Thêm rate limit cho API đăng nhập',
      link: 'https://gameboard.atlassian.net/browse/PROJ-150',
    },
    { evenIfRuleIsOff: true },
  );
  notifications.notify({
    rule: 'nMeet',
    title: 'Họp sắp bắt đầu',
    body: 'Sprint Review lúc 10:30 trên Teams',
    link: '/meetings',
  });
  notifications.notify({
    rule: 'nFail',
    title: 'Phase lỗi',
    body: 'PROJ-149 · QA: 3/24 test E2E fail (timeout socket)',
    link: '/agents',
  });
  notifications.notify({
    rule: 'nConfirm',
    title: 'AIDD chờ bạn xác nhận',
    body: 'PROJ-147 · Design xong, chờ bạn xác nhận bàn giao → Develop',
    link: '/agents',
  });
}

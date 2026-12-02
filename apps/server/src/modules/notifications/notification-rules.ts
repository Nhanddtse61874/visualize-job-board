import {
  toIsoDate,
  type JiraIssue,
  type Meeting,
  type PhaseNotice,
  type PullRequest,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { KvRepo } from '../../db/kv.repo.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { NotificationsService } from './notifications.service.js';

const KV_DUE_SENT = 'notify.due.sent-on';
const DUE_HOUR = 9;

/**
 * Turns changes in the data sources into notifications. Each rule compares the new state with
 * the previous one, so nothing is announced for what was already there when the server started.
 */
export class NotificationRules {
  private knownPrs: Map<string, PullRequest> | null = null;

  constructor(
    private readonly notifications: NotificationsService,
    private readonly kv: KvRepo,
    private readonly clock: Clock,
  ) {}

  /** Starts listening. Returns a function that stops. */
  listen(bus: EventBus): () => void {
    return bus.subscribe((event) => {
      if (event.type === 'prs.changed') this.onPullRequests(event.payload);
      if (event.type === 'agent-runs.notice') this.onPhase(event.payload);
      if (event.type === 'meetings.starting') this.onMeetingStarting(event.payload);
      if (event.type === 'meetings.transcript-needed') this.onTranscriptNeeded(event.payload);
    });
  }

  /** "Phase / session hoàn thành", "AIDD chờ bạn xác nhận", "Phase lỗi". */
  onPhase(notice: PhaseNotice): void {
    const link = '/agents';
    const files = notice.files.length ? ` · bàn giao ${notice.files.join(', ')}` : '';
    switch (notice.kind) {
      case 'done':
        this.notifications.notify({
          rule: 'nDone',
          title: 'Phase hoàn thành',
          body: `${notice.session} xong${files}`,
          link,
        });
        break;
      case 'review':
        this.notifications.notify({
          rule: 'nDone',
          title: 'Agent xong, chờ bạn duyệt',
          body: `${notice.session} xong${files}`,
          link,
        });
        break;
      case 'waiting':
        this.notifications.notify({
          rule: 'nConfirm',
          title: 'AIDD chờ bạn xác nhận',
          body: `${notice.session} xong, chờ bạn xác nhận bàn giao${notice.next ? ` → ${notice.next}` : ''}`,
          link,
        });
        break;
      case 'failed':
        this.notifications.notify({
          rule: 'nFail',
          title: 'Phase lỗi',
          body: `${notice.session}: ${notice.error ?? 'agent dừng vì lỗi'}`,
          link,
        });
        break;
    }
  }

  /** "Họp sắp bắt đầu": 10 minutes before the start, with the Teams link. */
  onMeetingStarting(meeting: Meeting): void {
    const start = new Date(meeting.startAt);
    const time = `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`;
    this.notifications.notify({
      rule: 'nMeet',
      title: 'Họp sắp bắt đầu',
      body: `${meeting.title} lúc ${time}${meeting.joinUrl ? ' trên Teams' : ''}`,
      link: meeting.joinUrl ?? '/meetings',
      dedupeKey: `meet:${meeting.id}:${meeting.startAt}`,
    });
  }

  /** "Cần tải transcript tay": a meeting somebody else organised ended, or the automatic fetch failed. */
  onTranscriptNeeded(meeting: Meeting): void {
    this.notifications.notify({
      rule: 'nTranscript',
      title: 'Cần tải transcript tay',
      body:
        meeting.state === 'failed'
          ? `${meeting.title}: lấy transcript tự động bị lỗi`
          : `${meeting.title} đã họp xong`,
      link: '/meetings',
    });
  }

  /** "PR chờ review / CI lỗi": a PR newly waiting for the user's review, or a CI run that just failed. */
  onPullRequests(prs: PullRequest[]): void {
    const previous = this.knownPrs;
    this.knownPrs = new Map(prs.map((pr) => [pr.url, pr]));
    if (!previous) return;

    for (const pr of prs) {
      const before = previous.get(pr.url);
      if (pr.review === 'mine' && before?.review !== 'mine') {
        this.notifications.notify({
          rule: 'nPR',
          title: 'PR chờ bạn review',
          body: `#${pr.number} ${pr.title}`,
          link: pr.url,
        });
      }
      if (pr.ci === 'fail' && before && before.ci !== 'fail' && pr.review !== 'merged') {
        this.notifications.notify({
          rule: 'nPR',
          title: 'CI lỗi',
          body: `#${pr.number} ${pr.title}`,
          link: pr.url,
        });
      }
    }
  }

  /**
   * "Ticket đến hạn": once a day, from 9:00, one notification per ticket of the user that is due
   * today and not done. Called every minute by a poller.
   */
  checkDueTickets(issues: JiraIssue[]): void {
    const now = this.clock.now();
    const today = toIsoDate(now);
    if (now.getHours() < DUE_HOUR || this.kv.read(KV_DUE_SENT) === today) return;
    this.kv.write(KV_DUE_SENT, today);

    for (const issue of issues) {
      if (!issue.mine || issue.due !== today || issue.statusCategory === 'done') continue;
      this.notifications.notify({
        rule: 'nDue',
        title: 'Ticket đến hạn hôm nay',
        body: `${issue.key} ${issue.title}`,
        link: issue.url,
        dedupeKey: `due:${issue.key}:${today}`,
      });
    }
  }
}

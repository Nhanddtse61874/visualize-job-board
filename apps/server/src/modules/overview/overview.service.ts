import path from 'node:path';
import {
  slugify,
  toIsoDate,
  type JiraIssue,
  type JiraStatusCategory,
  type Overview,
  type OverviewAttention,
  type OverviewJiraColumn,
  type OverviewTimelineItem,
  type OverviewTodo,
  type TicketWork,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { KvRepo } from '../../db/kv.repo.js';
import type { JiraService } from '../jira/jira.service.js';
import { INBOX, type LogsService } from '../logs/logs.service.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrsService } from '../pr-ci/prs.service.js';
import type { AssistantService } from './assistant.service.js';
import type { DailyBrief, DailyBriefService } from './daily-brief.service.js';
import type { OverviewMeeting, OverviewSources } from './overview-sources.js';

const SOON_MS = 30 * 60_000;
const NOTE_PREFIX = /^(ghi chú|ý tưởng|note)\s*:/i;
const CATEGORY_ORDER: Record<JiraStatusCategory, number> = { todo: 0, doing: 1, done: 2 };
const IDLE_TICKET: TicketWork = { status: 'idle', text: 'Chưa chạy agent' };
const IDLE_SUBTASK: TicketWork = { status: 'idle', text: 'Chưa chạy' };
const YOUR_SUBTASK: TicketWork = { status: 'you', text: 'Bạn làm' };

const two = (value: number): string => String(value).padStart(2, '0');
const clockOf = (date: Date): string => `${two(date.getHours())}:${two(date.getMinutes())}`;
const minutesUntil = (iso: string, now: Date): number =>
  Math.round((new Date(iso).getTime() - now.getTime()) / 60_000);

/** My open tickets due today. */
function dueTodayOf(issues: JiraIssue[], today: string): JiraIssue[] {
  return issues.filter((issue) => issue.mine && issue.due === today && issue.statusCategory !== 'done');
}

/** Adds the assistant's talking points to a meeting that has none of its own. */
function withPrep(meeting: OverviewMeeting, brief: DailyBrief | null): OverviewMeeting {
  const prep = brief?.prep.find((entry) => entry.meetingTitle === meeting.title);
  if (!prep || meeting.note || meeting.action) return meeting;
  const lines = [
    `Ghi chú chuẩn bị cho ${meeting.title}:`,
    ...prep.points.map((point, index) => `${index + 1}. ${point}`),
  ];
  return {
    ...meeting,
    note: `trợ lý đã chuẩn bị ${prep.points.length} điểm cần nói`,
    action: { label: 'Xem ghi chú', show: lines.join('\n') },
  };
}

/** The focus blocks the assistant suggested this morning, as timeline items. */
function focusItems(brief: DailyBrief | null, now: Date): OverviewTimelineItem[] {
  const at = (time: string): string => {
    const [hour, minute] = time.split(':').map(Number);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute).toISOString();
  };
  return (brief?.focusBlocks ?? []).map((block) => ({
    at: at(block.start),
    until: at(block.end),
    title: `Khối tập trung: ${block.title}`,
    meta: block.reason ? `${block.reason} · Trợ lý AI đề xuất` : 'Trợ lý AI đề xuất',
    kind: 'focus',
    action: null,
  }));
}

export class OverviewError extends Error {
  constructor(
    message: string,
    readonly statusCode: 400 | 404 = 400,
  ) {
    super(message);
  }
}

/** Ids of the "Cần bạn xử lý" items the user closed, newest last. */
const KV_DISMISSED = 'overview.attention.dismissed';
/** Old ids name occurrences long gone; the newest few hundred are plenty. */
const MAX_DISMISSED = 500;

/** Puts together everything the Overview screen shows from the modules that own the data. */
export class OverviewService {
  constructor(
    private readonly sources: OverviewSources,
    private readonly jira: JiraService,
    private readonly prs: PrsService,
    private readonly notifications: NotificationsService,
    private readonly logs: LogsService,
    private readonly assistant: AssistantService,
    private readonly brief: DailyBriefService,
    private readonly kv: KvRepo,
    private readonly clock: Clock,
    private readonly changed: () => void,
  ) {}

  /** The X of a "Cần bạn xử lý" item: it stays away until the same thing happens again. */
  dismissAttention(id: string): void {
    const now = this.clock.now();
    const listed = this.attention(
      this.sources.meetingsToday(),
      dueTodayOf(this.jira.list(), toIsoDate(now)),
      this.sources.ticketWork(),
      now,
    );
    if (!listed.some((item) => item.id === id))
      throw new OverviewError('Mục này không còn trong danh sách', 404);
    this.kv.write(
      KV_DISMISSED,
      [...this.dismissed().filter((known) => known !== id), id].slice(-MAX_DISMISSED),
    );
    this.changed();
  }

  private withoutDismissed(items: OverviewAttention[]): OverviewAttention[] {
    const dismissed = new Set(this.dismissed());
    return items.filter((item) => !dismissed.has(item.id));
  }

  private dismissed(): string[] {
    const stored = this.kv.read(KV_DISMISSED);
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
  }

  get(): Overview {
    const now = this.clock.now();
    const today = toIsoDate(now);
    const issues = this.jira.list();
    const work = this.sources.ticketWork();
    const brief = this.brief.today();
    const meetings = [...this.sources.meetingsToday()]
      .sort((a, b) => a.start.localeCompare(b.start))
      .map((meeting) => withPrep(meeting, brief));
    const phases = this.sources.phases();
    const tasks = this.sources.taskCounts();
    const doneByAgent = this.sources.doneByAgentToday();

    // A sub-task sits on its parent's card only when the parent is on the board; otherwise it is a card of its own.
    const parentKeys = new Set(issues.filter((issue) => issue.type !== 'Sub-task').map((issue) => issue.key));
    const nested = (issue: JiraIssue): boolean =>
      issue.type === 'Sub-task' && issue.parentKey !== null && parentKeys.has(issue.parentKey);
    const tickets = issues.filter((issue) => !nested(issue));
    const subtasks = issues.filter(nested);
    const dueToday = dueTodayOf(issues, today);
    const upcoming = meetings.filter((meeting) => new Date(meeting.start).getTime() >= now.getTime());
    const next = upcoming[0];

    return {
      kpis: {
        // A sub-task is counted as a sub-task, on its parent's card or not, as the Jira screen does.
        jiraOpen: tickets.filter((issue) => issue.type !== 'Sub-task' && issue.statusCategory !== 'done')
          .length,
        jiraSubtasks: issues.filter((issue) => issue.type === 'Sub-task').length,
        jiraDueToday: dueToday.length,
        meetingsToday: meetings.length,
        nextMeeting: next ? `${next.title} ${clockOf(new Date(next.start))}` : null,
        runningPhases: phases.filter((phase) => phase.status === 'running' || phase.status === 'waiting')
          .length,
        waitingConfirm: phases.filter((phase) => phase.status === 'waiting' && phase.handoff).length,
        personalTasks: tasks.open,
        groups: tasks.groups,
        nearestDue: tasks.nearestDue,
        doneToday: doneByAgent + tasks.doneToday,
        doneByAgent,
        doneByYou: tasks.doneToday,
      },
      phases,
      timeline: [...this.timeline(meetings, dueToday, now), ...focusItems(brief, now)],
      jira: {
        columns: this.columns(tickets, subtasks, work),
        sprint: issues.find((issue) => issue.sprint)?.sprint ?? null,
      },
      prs: this.prs.list(),
      attention: this.withoutDismissed(this.attention(meetings, dueToday, work, now)),
      todos: [...this.sources.todos(), ...this.quickNotes()],
      assistant: { messages: this.assistant.messages(), chips: this.assistant.chips() },
      unread: this.notifications.state().unread,
    };
  }

  /**
   * "Thêm việc đơn hoặc ghi chú nhanh…": text that starts with "Ghi chú:" or "Ý tưởng:" is kept
   * as a quick note in the logs inbox; anything else becomes a plain personal task.
   */
  addTodo(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) throw new OverviewError('Nội dung trống');
    if (NOTE_PREFIX.test(trimmed)) {
      const stem = slugify(trimmed.replace(NOTE_PREFIX, '')).slice(0, 60) || 'ghi-chu';
      const date = toIsoDate(this.clock.now()).replaceAll('-', '');
      this.logs.addToInbox(`note_${stem}_${date}.md`, `${trimmed}\n`);
      return;
    }
    if (!this.sources.addTask) throw new OverviewError('Chưa thêm được việc cá nhân');
    this.sources.addTask(trimmed);
  }

  /** Quick notes still waiting in the logs inbox, shown under the personal tasks. */
  private quickNotes(): OverviewTodo[] {
    return this.logs
      .overview()
      .inbox.filter((name) => name.startsWith('note_') && path.extname(name) === '.md')
      .flatMap((name): OverviewTodo[] => {
        try {
          const firstLine = this.logs.readInbox(name).toString('utf8').split(/\r?\n/)[0]?.trim();
          return firstLine
            ? [{ text: firstLine, tag: `Ghi chú nhanh · lưu vào logs/${INBOX}/`, done: false, hot: false }]
            : [];
        } catch {
          return [];
        }
      });
  }

  private columns(
    tickets: JiraIssue[],
    subtasks: JiraIssue[],
    work: Map<string, TicketWork>,
  ): OverviewJiraColumn[] {
    const byStatus = new Map<string, { category: JiraStatusCategory; column: OverviewJiraColumn }>();
    for (const ticket of tickets) {
      const name = ticket.status.toUpperCase();
      let entry = byStatus.get(name);
      if (!entry) {
        entry = { category: ticket.statusCategory, column: { name, tickets: [] } };
        byStatus.set(name, entry);
      }
      // A sub-task whose parent is not on the board gets the state of a nested one, so both screens agree.
      const fallback = ticket.type === 'Sub-task' ? (ticket.mine ? YOUR_SUBTASK : IDLE_SUBTASK) : IDLE_TICKET;
      const ticketWork = work.get(ticket.key) ?? fallback;
      entry.column.tickets.push({
        key: ticket.key,
        title: ticket.title,
        type: ticket.type,
        priority: ticket.priority,
        status: ticketWork.status,
        text: ticketWork.text,
        subtasks: subtasks
          .filter((sub) => sub.parentKey === ticket.key)
          .map((sub) => {
            const subWork = work.get(sub.key) ?? (sub.mine ? YOUR_SUBTASK : IDLE_SUBTASK);
            return { key: sub.key, title: sub.title, status: subWork.status, text: subWork.text };
          }),
      });
    }
    return [...byStatus.values()]
      .sort((a, b) => CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category])
      .map((entry) => entry.column);
  }

  private timeline(meetings: OverviewMeeting[], dueToday: JiraIssue[], now: Date): OverviewTimelineItem[] {
    const nextId = meetings.find((meeting) => new Date(meeting.start).getTime() >= now.getTime())?.id;
    const meetingItems = meetings.map((meeting): OverviewTimelineItem => {
      const startsIn = minutesUntil(meeting.start, now);
      const soon = meeting.id === nextId && startsIn >= 0 && startsIn * 60_000 <= SOON_MS;
      return {
        at: meeting.start,
        until: meeting.end,
        title: meeting.title,
        meta: `Teams · ${meeting.note ?? `${meeting.people} người`}${soon ? ` · bắt đầu sau ${startsIn} phút` : ''}`,
        kind: 'meet',
        action:
          soon && meeting.joinUrl
            ? { label: 'Tham gia Teams', link: meeting.joinUrl }
            : (meeting.action ?? null),
      };
    });
    // Jira due dates have no time of day; a deadline sits at the end of the working day.
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0).toISOString();
    const deadlines =
      this.sources.deadlines?.() ??
      dueToday.map((issue): OverviewTimelineItem => ({
        at: endOfDay,
        until: null,
        title: `Hạn chót: ${issue.key} ${issue.title}`,
        meta: `${issue.status} · ưu tiên ${issue.priority}`,
        kind: 'deadline',
        action: null,
      }));
    return [...this.sources.agentTimeline(), ...meetingItems, ...deadlines];
  }

  private attention(
    meetings: OverviewMeeting[],
    dueToday: JiraIssue[],
    work: Map<string, TicketWork>,
    now: Date,
  ): OverviewAttention[] {
    const soon = meetings
      .filter((meeting) => {
        const startsIn = new Date(meeting.start).getTime() - now.getTime();
        return startsIn >= 0 && startsIn <= SOON_MS;
      })
      .map((meeting): OverviewAttention => ({
        id: `meet:${meeting.id}:${meeting.start}`,
        kind: 'meet',
        when: `sau ${minutesUntil(meeting.start, now)} phút`,
        title: `${meeting.title} lúc ${clockOf(new Date(meeting.start))} trên Teams`,
        action: { label: 'Tham gia Teams', link: meeting.joinUrl ?? '/meetings' },
      }));
    const due = dueToday
      .filter((issue) => issue.priority === 'Cao' && !work.has(issue.key))
      .map((issue): OverviewAttention => ({
        id: `jira:${issue.key}:${issue.due}`,
        kind: 'jira',
        when: 'hôm nay',
        title: `${issue.key} ưu tiên cao, chưa chạy agent`,
        action: { label: 'Mở trong Jira', link: issue.url },
      }));
    return [...this.sources.agentAttention(), ...soon, ...due];
  }
}

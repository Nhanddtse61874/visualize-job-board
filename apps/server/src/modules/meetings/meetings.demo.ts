import {
  LOG_CATEGORY_IDS,
  MEETING_KIND_CATEGORY,
  type LogCategoryId,
  type MeetingKind,
  type MeetingLogLine,
  type MeetingSource,
  type MeetingState,
  type MeetingSummarySection,
  type TranscriptFailure,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { DemoAnswer } from '../../llm/demo-llm.client.js';
import { LlmError } from '../../llm/llm-client.js';
import type { SyncStatusRegistry } from '../../realtime/sync-status.js';
import type { LogsService } from '../logs/logs.service.js';
import { CALENDAR_SYNC_ID, CALENDAR_SYNC_LABEL } from './calendar-sync.js';
import type { MeetingsPace, MeetingsService } from './meetings.service.js';
import {
  SCRIBE_MEETING_LOG_TASK,
  parseScribePrompt,
  renderFullLog,
  renderSummaryLog,
  type ScribeLog,
} from './scribe-log.js';
import type { TranscriptResult, TranscriptSource } from './transcript-source.js';

/** Sample meetings of design/prototype/Meetings.dc.html, in the prototype's order. */
interface DemoMeeting {
  id: string;
  /** `dd/mm` of 2026. */
  date: string;
  /** Hours as decimals, e.g. 9.5 = 09:30. */
  start: number;
  end: number;
  title: string;
  kind: MeetingKind;
  people: number;
  state: MeetingState;
  /** Organiser when it is not the user. */
  org?: string;
  source?: MeetingSource;
  failure?: TranscriptFailure;
  note?: string;
}

const m = (
  id: string,
  date: string,
  start: number,
  end: number,
  title: string,
  kind: MeetingKind,
  people: number,
  state: MeetingState,
  extra: Pick<DemoMeeting, 'org' | 'source' | 'failure' | 'note'> = {},
): DemoMeeting => ({ id, date, start, end, title, kind, people, state, ...extra });

const DEMO_MEETINGS: DemoMeeting[] = [
  m('o1', '06/10', 9.5, 11, 'Kickoff kỳ FY2026_2nd', 'meeting', 12, 'done', { org: 'Trưởng phòng' }),
  m('o2', '20/10', 15, 16, 'Retro tháng 10', 'meeting', 8, 'done'),
  m('o3', '28/10', 14, 15, 'Họp khách hàng tháng 10', 'meeting', 5, 'skipped'),
  m('o4', '03/11', 14, 15, 'Incident: mất kết nối lobby', 'meeting', 6, 'done'),
  m('o5', '05/11', 11, 11.5, '1on1 Minh Anh', '1on1', 2, 'done'),
  m('o6', '06/11', 10, 11, 'Tech sync · kiến trúc realtime', 'meeting', 9, 'done', { org: 'Kiến trúc sư' }),
  m('o7', '06/11', 16, 17, 'Lookback sprint 22', 'meeting', 8, 'done', { org: 'Team Lead' }),
  m('k1', '09/11', 9.5, 10.5, 'Sprint planning 23', 'meeting', 8, 'done'),
  m('k2', '10/11', 14, 15, 'Design review: endpoint bootstrap', 'meeting', 5, 'done'),
  m('k3', '11/11', 10, 11, 'Họp khách hàng: yêu cầu v2', 'meeting', 6, 'done', {
    org: 'PM',
    source: 'note',
    note: 'Khách hàng muốn ưu tiên màn hình kết quả, chốt demo ngày 27/11.',
  }),
  m('k7', '12/11', 11, 11.5, '1on1 Quang Huy', '1on1', 2, 'done'),
  m('k4', '12/11', 15, 16.5, 'Sharing AIDD', 'sharing', 30, 'done', { org: 'Nhóm AIDD' }),
  m('k5', '13/11', 9, 9.25, 'Daily standup', 'meeting', 7, 'skipped'),
  m('k6', '13/11', 10.5, 11.5, 'Sprint Review 22', 'meeting', 9, 'done'),
  m('a1', '16/11', 9, 9.25, 'Daily standup', 'meeting', 7, 'skipped'),
  m('a2', '16/11', 14, 15, 'Design review: màn hình kết quả', 'meeting', 5, 'done'),
  m('a3', '17/11', 10, 11, 'Sharing: System design cơ bản', 'sharing', 14, 'done', { org: 'Quang Huy' }),
  m('a11', '17/11', 15, 16, 'Security review: API đăng nhập', 'meeting', 5, 'done', {
    org: 'Trưởng phòng',
  }),
  m('a4', '18/11', 15, 16, 'Họp team mobile & backend', 'meeting', 6, 'failed', {
    failure: 'no-transcript',
  }),
  m('a5', '19/11', 11, 11.5, '1on1 Minh Anh', '1on1', 2, 'done'),
  m('a6', '19/11', 16, 17, 'Lookback sprint 23 · theo dõi action', 'meeting', 8, 'held', {
    org: 'Team Lead',
  }),
  m('a7', '20/11', 9, 9.25, 'Daily standup', 'meeting', 7, 'held'),
  m('a8', '20/11', 10.5, 11.5, 'Sprint Review 23', 'meeting', 9, 'upcoming'),
  m('a9', '20/11', 14, 14.5, '1on1 với Team Lead', '1on1', 2, 'upcoming', { org: 'Team Lead' }),
  m('a10', '20/11', 16, 17, 'Tech sync · kiến trúc thông báo', 'meeting', 10, 'upcoming', {
    org: 'Kiến trúc sư',
  }),
  m('n1', '23/11', 9.5, 10.5, 'Sprint planning 24', 'meeting', 8, 'upcoming'),
  m('n2', '25/11', 15, 16, 'Sharing: testing (Minh Anh)', 'sharing', 20, 'upcoming', { org: 'Minh Anh' }),
  m('n3', '26/11', 11, 11.5, '1on1 Quang Huy', '1on1', 2, 'upcoming'),
  m('n4', '27/11', 14, 15.5, 'Demo khách hàng v2', 'meeting', 7, 'upcoming', { org: 'PM' }),
];

/** What fetching the transcript of a sample meeting leads to (`fetch` in the prototype); the rest succeed. */
const DEMO_FETCH_FAILURES: Record<string, TranscriptFailure> = { a4: 'no-transcript', a7: 'not-ready' };

/** The prototype's timing of the pipeline steps. */
export const DEMO_PACE: MeetingsPace = { fetchMs: 1200, spellMs: 900, classifyMs: 900 };

interface DemoLog {
  lines: MeetingLogLine[];
  summary: MeetingSummarySection[];
  tags: string[];
}

const line = (time: string, speaker: string, text: string): MeetingLogLine => ({ time, speaker, text });
const section = (title: string, items: string[]): MeetingSummarySection => ({ title, items });

/** The two meetings whose log the prototype writes out in full (`CUSTOM`). */
const CUSTOM_LOGS: Record<string, DemoLog> = {
  a2: {
    lines: [
      line('00:00:10', 'Bạn', 'Hôm nay mình review thiết kế màn hình kết quả ván chơi.'),
      line('00:01:42', 'Minh Anh', 'Phần hiển thị vai trò nên tách thành component riêng để tái sử dụng.'),
      line('00:04:05', 'Designer', 'Màu của phe thắng cần nổi bật hơn, mình sẽ gửi bản sửa.'),
      line('00:07:30', 'Bạn', 'Chốt: tách RoleBadge, dùng dữ liệu từ endpoint bootstrap.'),
      line('00:09:12', 'QA', 'Mình cần test case cho trường hợp ván bị hủy giữa chừng.'),
    ],
    summary: [
      section('Ý CHÍNH', [
        'Tách RoleBadge thành component riêng',
        'Màn hình dùng dữ liệu từ endpoint bootstrap',
      ]),
      section('QUYẾT ĐỊNH', ['Chốt thiết kế, Designer gửi bản sửa màu phe thắng']),
      section('ACTION', [
        'Minh Anh: tách RoleBadge · hạn 20/11',
        'QA: viết test case ván bị hủy · hạn 22/11',
      ]),
      section('LIÊN QUAN', ['PROJ-148 · Màn hình kết quả ván chơi', 'Plan: Giảm thời gian vào lobby']),
    ],
    tags: ['PROJ-148'],
  },
  a5: {
    lines: [
      line('00:00:05', 'Bạn', 'Tuần này em thấy thế nào?'),
      line('00:01:20', 'Minh Anh', 'Em xong tài liệu API lobby, còn review chéo thì mới được 1 PR/tuần.'),
      line('00:05:48', 'Minh Anh', 'Em muốn thử vai trò mentor cho bạn mới.'),
      line('00:08:10', 'Bạn', 'Tháng 12 em dẫn buổi sharing về testing nhé.'),
    ],
    summary: [
      section('REVIEW ACTION KỲ TRƯỚC', [
        'Tài liệu API lobby · xong',
        'Review chéo 2 PR/tuần · đang làm (mới 1 PR/tuần)',
      ]),
      section('NEXT ACTION', [
        'Dẫn buổi sharing về testing trong tháng 12',
        'Làm reviewer chính cho module result',
      ]),
      section('LƯU Ý', ['Muốn thử vai trò mentor', 'Đang hơi quá tải vì 2 dự án song song']),
    ],
    tags: [],
  },
};

/** The log the prototype shows for a meeting: written out for two of them, a template for the rest. */
function demoLog(id: string, title: string): DemoLog {
  const custom = CUSTOM_LOGS[id];
  if (custom) return custom;
  const lower = title.toLowerCase();
  return {
    lines: [
      line('00:00:08', 'Bạn', `Bắt đầu buổi ${lower}.`),
      line('00:03:21', 'Thành viên', 'Cập nhật tiến độ và các vấn đề đang gặp.'),
      line('00:12:40', 'Bạn', 'Chốt hướng xử lý và người phụ trách.'),
    ],
    summary: [
      section('Ý CHÍNH', [`(Mẫu) Các ý chính của buổi ${lower}`]),
      section('ACTION', ['(Mẫu) Danh sách việc cần làm kèm người phụ trách và hạn']),
    ],
    tags: [],
  };
}

/** `hs()` of the prototype: the number of fixes it shows is derived from the meeting id. */
export function demoFixes(id: string): number {
  let hash = 7;
  for (let index = 0; index < id.length; index++) hash = (hash * 31 + id.charCodeAt(index)) % 1000003;
  return 5 + (hash % 30);
}

const two = (value: number): string => String(value).padStart(2, '0');

function timeOf(meeting: DemoMeeting, hours: number): Date {
  const [day, month] = meeting.date.split('/').map(Number) as [number, number];
  return new Date(2026, month - 1, day, Math.floor(hours), Math.round((hours % 1) * 60));
}

/** Canned answer of Scribe for the sample meetings; anything that is not a meeting job has none. */
export const demoScribeAnswer: DemoAnswer = (request) => {
  const parsed = parseScribePrompt(request.prompt);
  if (!parsed) throw new LlmError(`Không có dữ liệu mẫu cho ${SCRIBE_MEETING_LOG_TASK}`);
  const { meeting, material } = parsed;
  const log = demoLog(meeting.id, meeting.title);
  const output: ScribeLog =
    meeting.material === 'note'
      ? {
          category: meeting.kind,
          lines: [{ time: null, speaker: 'Bạn', text: material }],
          fixCount: demoFixes(meeting.id),
          summary: [],
          tags: [],
        }
      : {
          category: meeting.kind,
          lines: log.lines,
          fixCount: demoFixes(meeting.id),
          summary: log.summary as ScribeLog['summary'],
          tags: log.tags,
        };
  return { output, costUsd: 0.02, tokens: 41_000, durationMs: 120_000, contextPercent: 6 };
};

/** Transcript source of demo mode: replays the outcomes the prototype scripts for its sample meetings. */
export class DemoTranscriptSource implements TranscriptSource {
  readonly available = true;
  private readonly failures = new Map(Object.entries(DEMO_FETCH_FAILURES));

  async fetch(meeting: { id: string; title: string }): Promise<TranscriptResult> {
    const reason = this.failures.get(meeting.id);
    if (!reason) return { ok: true, text: `[00:00:08] Bạn: Bắt đầu buổi ${meeting.title.toLowerCase()}.` };
    // "Teams chưa xử lý xong" succeeds on the next try, as in the prototype.
    if (reason === 'not-ready') this.failures.delete(meeting.id);
    return { ok: false, reason };
  }
}

export function seedDemoMeetings(deps: {
  meetings: MeetingsService;
  logs: LogsService;
  sync: SyncStatusRegistry;
  clock: Clock;
}): void {
  const { meetings, logs } = deps;
  const before = logs.overview();

  for (const sample of DEMO_MEETINGS) {
    const mine = sample.org === undefined;
    const done = sample.state === 'done';
    const source = done ? (sample.source ?? (mine ? 'teams' : 'upload')) : null;
    const upload = source === 'upload' ? 'transcript.vtt' : '';
    const organizer = sample.org ?? 'Bạn';
    const start = timeOf(sample, sample.start);
    const end = timeOf(sample, sample.end);
    const date = `2026-${two(start.getMonth() + 1)}-${two(start.getDate())}`;
    const category = MEETING_KIND_CATEGORY[sample.kind];
    const fixes = done ? demoFixes(sample.id) : null;

    let log: { category: LogCategoryId; name: string; summaryName: string | null } | undefined;
    let tags: string[] = [];
    if (done) {
      const note = sample.note ?? '';
      const content: DemoLog =
        source === 'note'
          ? {
              lines: [line('note', 'Bạn', note)],
              summary: [section('Ý CHÍNH (TỪ NOTE)', [note])],
              tags: [],
            }
          : demoLog(sample.id, sample.title);
      tags = content.tags;
      const stem = meetings.logStem(sample.title, category);
      const file = logs.write({
        category,
        stem,
        date,
        content: renderFullLog(
          {
            title: sample.title,
            when: `${sample.date}/2026 ${two(start.getHours())}:${two(start.getMinutes())}–${two(end.getHours())}:${two(end.getMinutes())}`,
            kind: sample.kind,
            organizer,
            source: source === 'note' ? 'note' : source === 'upload' ? `tải tay (${upload})` : 'Teams',
            tags,
            fixes: fixes ?? 0,
          },
          content.lines,
        ),
        summary: renderSummaryLog(sample.title, content.summary),
      });
      log = { category, name: file.name, summaryName: logs.fileName(category, stem, date, true) };
    }

    meetings.insert({
      id: sample.id,
      title: sample.title,
      kind: sample.kind,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      organizer,
      mine,
      people: sample.people,
      joinUrl: null,
      state: sample.state,
      source,
      failure: sample.failure ?? null,
      note: sample.note ?? '',
      upload,
      fixes,
      tags,
      log,
    });
  }

  // The sample logs are part of the log counts the design shows, not on top of them.
  const inStore = (name: string): boolean => {
    try {
      logs.readInbox(name);
      return true;
    } catch {
      return false;
    }
  };
  logs.useDemoBase({
    inbox: before.inbox.filter((name) => !inStore(name)),
    folders: Object.fromEntries(
      LOG_CATEGORY_IDS.map((id) => [
        id,
        Math.max(0, before.folders[id] - logs.list(id).filter((file) => !file.summary).length),
      ]),
    ) as Record<LogCategoryId, number>,
  });

  // "Teams · 6 phút trước" in the navigation of design/prototype/Main.dc.html.
  deps.sync.register(CALENDAR_SYNC_ID, CALENDAR_SYNC_LABEL);
  deps.sync.report(CALENDAR_SYNC_ID, new Date(deps.clock.now().getTime() - 6 * 60_000));
}

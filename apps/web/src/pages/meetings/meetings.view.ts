import {
  MEETING_KIND_LABELS,
  meetingStatusKey,
  mondayOf,
  toIsoDate,
  type Meeting,
  type MeetingDetail,
  type MeetingFilter,
  type MeetingKind,
  type MeetingSort,
  type MeetingStatusKey,
  type MeetingsOverview,
  type MeetingsPage,
} from '@dev-cockpit/shared';
import type { ChangeEvent, ReactNode } from 'react';
import { hexA } from '../../lib/design';
import { pageInfo } from '../../lib/paginate';
import type { SortOption } from '../../lib/sort';

/** Everything the Meetings screen shows, ported from renderVals() of design/prototype/Meetings.dc.html. */

export const MEETING_SORT_OPTIONS: readonly SortOption<MeetingSort>[] = [
  { value: 'asc', label: 'Sớm → muộn' },
  { value: 'desc', label: 'Muộn → sớm' },
];

export type LogTab = 'full' | 'summary';

/** What the user is looking at; the prototype keeps the same fields in its component state. */
export interface MeetingsUi {
  /** Monday (ISO date) of the week shown in the calendar. */
  weekStart: string;
  /** Meeting shown in the detail panel; null follows the server's suggestion. */
  selected: string | null;
  filter: MeetingFilter;
  logTab: LogTab;
  /** Meeting being asked "Bỏ qua log… cần ghi note không?". */
  asking: string | null;
  /** Meeting whose note form is open. */
  noting: string | null;
  noteText: string;
  sort: MeetingSort;
  /** null: the page that starts at today, chosen by the server. */
  page: number | null;
  q: string;
  from: string;
  to: string;
  /** Something the browser refused before asking the server, shown with the meeting it concerns. */
  notice: { id: string; text: string } | null;
}

export interface MeetingsData {
  overview: MeetingsOverview;
  /** Meetings of the week that starts at `ui.weekStart`. */
  week: Meeting[];
  /** The page of the list matching the filters in `ui`. */
  list: MeetingsPage;
  /** The selected meeting; null while the period has no meetings. */
  detail: MeetingDetail | null;
  now: Date;
}

export interface MeetingsActions {
  setUi(patch: Partial<MeetingsUi>): void;
  fetchAll(): void;
  fetchOne(id: string): void;
  upload(id: string, file: File): void;
  skip(id: string): void;
  saveNote(id: string, text: string): void;
  reopen(id: string): void;
}

export const PAGE_SIZE = 8;

/**
 * URL of the list for what the user chose. Without a chosen page the server picks the one that starts at today, so a
 * realtime reload keeps the page the user opened and changing the filter, the sort or the search goes back to today's.
 */
export function meetingsListUrl(
  ui: Pick<MeetingsUi, 'filter' | 'sort' | 'page' | 'q' | 'from' | 'to'>,
): string {
  const query = new URLSearchParams({ filter: ui.filter, sort: ui.sort, size: String(PAGE_SIZE) });
  if (ui.page !== null) query.set('page', String(ui.page));
  if (ui.q.trim()) query.set('q', ui.q.trim());
  if (ui.from) query.set('from', ui.from);
  if (ui.to) query.set('to', ui.to);
  return `/api/meetings?${query.toString()}`;
}
/** Largest transcript file the server accepts. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const HPX = 48;
const H0 = 8;
const H1 = 18;
const GRID_HEIGHT = (H1 - H0) * HPX;

const S: Record<MeetingStatusKey, { label: string; c: string }> = {
  upcoming: { label: 'Sắp họp', c: '#8A93A2' },
  held: { label: 'Chờ lấy log', c: '#F2B33D' },
  manual: { label: 'Chờ bạn tải tay', c: '#E8A15B' },
  fetching: { label: 'Đang lấy transcript…', c: '#7FB2FF' },
  spell: { label: 'Đang sửa chính tả…', c: '#7FB2FF' },
  classify: { label: 'Đang phân loại…', c: '#7FB2FF' },
  failed: { label: 'Không lấy được', c: '#FF8F8F' },
  done: { label: 'Hoàn tất', c: '#5FD49C' },
  note: { label: 'Dùng note thay log', c: '#4FD1C5' },
  skipped: { label: 'Đã bỏ qua', c: '#6B7385' },
};

/** Label, colour and log folder of each kind. */
const KIND: Record<MeetingKind, [string, string, string]> = {
  meeting: [MEETING_KIND_LABELS.meeting, '#B3A6FF', 'meeting'],
  sharing: [MEETING_KIND_LABELS.sharing, '#5FD49C', 'sharing'],
  '1on1': [MEETING_KIND_LABELS['1on1'], '#F2B33D', '1on1'],
};

const FAIL: Record<string, [string, string]> = {
  'no-transcript': [
    'KHÔNG LẤY ĐƯỢC TRANSCRIPT',
    'Cuộc họp không bật transcript nên Teams không có bản ghi để lấy. Bạn tải file tay (nếu có ghi lại bằng cách khác), hoặc bỏ qua và ghi note thay log.',
  ],
  'not-ready': [
    'TEAMS CHƯA XỬ LÝ XONG',
    'Teams chưa tạo xong transcript, thường mất vài phút sau khi họp. Bấm “Thử lại” sau ít phút, hoặc tải file tay.',
  ],
  '403': [
    'KHÔNG CÓ QUYỀN',
    'Graph API trả lỗi 403. Kiểm tra quyền OnlineMeetingTranscript.Read.All, hoặc tải file tay từ Teams (Recap → Transcript → Download).',
  ],
};

const MSG: Record<Exclude<MeetingStatusKey, 'failed' | 'manual'>, [string, string, string]> = {
  upcoming: [
    'CHƯA HỌP',
    'Cuộc họp chưa diễn ra. Sau khi họp xong, mình sẽ nhắc bạn lấy transcript.',
    '#8A93A2',
  ],
  held: [
    'CHỜ LẤY LOG',
    'Cuộc họp đã kết thúc. Bấm “Lấy transcript” để lấy từ Teams, hoặc “Bỏ qua log” nếu không cần lưu log.',
    '#F2B33D',
  ],
  fetching: [
    'ĐANG LẤY TRANSCRIPT',
    'Đang gọi Microsoft Graph để tải transcript (.vtt) của cuộc họp.',
    '#7FB2FF',
  ],
  spell: [
    'ĐANG SỬA CHÍNH TẢ',
    'Đang sửa lỗi chính tả và lỗi nhận dạng giọng nói, giữ nguyên tên người nói và mốc thời gian.',
    '#7FB2FF',
  ],
  classify: [
    'ĐANG PHÂN LOẠI',
    'Đang xác định loại log, đặt tên file, tạo bản tóm tắt và gắn liên kết với task, plan liên quan.',
    '#7FB2FF',
  ],
  done: [
    'HOÀN TẤT',
    'Đã lưu 2 bản: bản đầy đủ (đã sửa chính tả) và bản tóm tắt để agent map ý sang các tính năng khác.',
    '#5FD49C',
  ],
  note: [
    'DÙNG NOTE THAY LOG',
    'Cuộc họp không có transcript. Note của bạn đã được sửa chính tả, phân loại và lưu như log.',
    '#4FD1C5',
  ],
  skipped: [
    'ĐÃ BỎ QUA',
    'Cuộc họp này không có log. Bạn có thể bấm “Bổ sung log” bất cứ lúc nào.',
    '#6B7385',
  ],
};

/** Colour of each summary section, as the prototype paints them. */
const SUMMARY_COLORS: Record<string, string> = {
  'Ý CHÍNH': '#7FB2FF',
  'QUYẾT ĐỊNH': '#5FD49C',
  ACTION: '#F2B33D',
  'LIÊN QUAN': '#B3A6FF',
  'REVIEW ACTION KỲ TRƯỚC': '#7FB2FF',
  'NEXT ACTION': '#5FD49C',
  'LƯU Ý': '#F2B33D',
  'Ý CHÍNH (TỪ NOTE)': '#4FD1C5',
};

const SC = {
  pending: '#3A404D',
  todo: '#F2B33D',
  active: '#7FB2FF',
  error: '#FF8F8F',
  done: '#5FD49C',
  skip: '#4A5160',
} as const;
type StepState = keyof typeof SC;

const FL: [MeetingFilter, string][] = [
  ['all', 'Tất cả'],
  ['todo', 'Cần xử lý'],
  ['done', 'Đã có log'],
  ['skipped', 'Đã bỏ qua'],
  ['upcoming', 'Sắp họp'],
];

const BTN =
  'position:relative;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;';

function btn(kind: 'primary' | 'danger' | 'ghost', small: boolean): string {
  const size = small
    ? 'height:30px;padding:0 10px;font-size:12px;'
    : 'height:38px;padding:0 14px;font-size:13px;';
  if (kind === 'primary') return BTN + size + 'background:#5B9BFF;border:0;color:#0B0D11';
  if (kind === 'danger') return BTN + size + 'background:#FF8F8F;border:0;color:#0B0D11';
  return BTN + size + 'background:#262B36;border:1px solid #343A47;color:#E7E9EE;font-weight:500';
}

const two = (value: number): string => String(value).padStart(2, '0');
/** "09:30" */
const fmtT = (date: Date): string => `${two(date.getHours())}:${two(date.getMinutes())}`;
/** "16/11" */
const dayMonth = (date: Date): string => `${two(date.getDate())}/${two(date.getMonth() + 1)}`;
/** ISO date → local midnight. */
const fromIso = (iso: string): Date => new Date(`${iso}T00:00:00`);
const addDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
/** Hours since midnight as a decimal, e.g. 10.25 for 10:15. */
const hoursOf = (date: Date): number => date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

/** Monday (ISO) of the week shown first: the current week. */
export function currentWeekStart(now: Date): string {
  return toIsoDate(mondayOf(now));
}

export interface MeetingAction {
  label: string;
  /** Click handler of a button action. */
  run: () => void;
  /** Change handler of the file input of an upload action. */
  pick: (event: ChangeEvent<HTMLInputElement>) => void;
  isUpload: boolean;
  isButton: boolean;
  style: string;
  styleLg: string;
}

export function buildMeetingsView(data: MeetingsData, ui: MeetingsUi, actions: MeetingsActions) {
  const { overview, now } = data;
  const { period, counts } = overview;
  const select = (id: string): void => actions.setUi({ selected: id, asking: null, noting: null });
  const ask = (id: string): void => actions.setUi({ selected: id, asking: id, noting: null, noteText: '' });

  function onUpload(id: string) {
    return (event: ChangeEvent<HTMLInputElement>): void => {
      const input = event.target;
      const file = input.files?.[0];
      if (file) actions.upload(id, file);
      // Lets the same file be chosen again after a refusal.
      input.value = '';
    };
  }

  function actionsFor(mt: Meeting): MeetingAction[] {
    const A: MeetingAction[] = [];
    const nothing = (): void => undefined;
    function add(label: string, kind: 'primary' | 'danger' | 'ghost', run: () => void): void {
      A.push({
        label,
        run,
        pick: nothing,
        isUpload: false,
        isButton: true,
        style: btn(kind, true),
        styleLg: btn(kind, false),
      });
    }
    function addUpload(label: string, kind: 'primary' | 'danger', pick: MeetingAction['pick']): void {
      A.push({
        label,
        run: nothing,
        pick,
        isUpload: true,
        isButton: false,
        style: btn(kind, true),
        styleLg: btn(kind, false),
      });
    }
    const k = meetingStatusKey(mt);
    if (k === 'held') {
      add('Lấy transcript', 'primary', () => actions.fetchOne(mt.id));
      add('Bỏ qua log', 'ghost', () => ask(mt.id));
    }
    if (k === 'manual') {
      addUpload('Tải file transcript', 'primary', onUpload(mt.id));
      add('Bỏ qua log', 'ghost', () => ask(mt.id));
    }
    if (k === 'failed') {
      addUpload('Tải file tay', 'danger', onUpload(mt.id));
      if (mt.failure === 'not-ready' && mt.auto) add('Thử lại', 'ghost', () => actions.fetchOne(mt.id));
      add('Bỏ qua log', 'ghost', () => ask(mt.id));
    }
    if (k === 'done') add('Xem log', 'ghost', () => select(mt.id));
    if (k === 'note' || k === 'skipped') {
      add('Bổ sung log', 'ghost', () => {
        actions.reopen(mt.id);
        select(mt.id);
      });
    }
    return A;
  }

  function stepsFor(mt: Meeting) {
    const k = meetingStatusKey(mt);
    const src = mt.source;
    const held: StepState = k === 'upcoming' ? 'pending' : 'done';
    let fetch: StepState = 'pending';
    let spell: StepState = 'pending';
    let cls: StepState = 'pending';
    if (k === 'held' || k === 'manual') fetch = 'todo';
    if (k === 'fetching') fetch = 'active';
    if (k === 'failed') fetch = 'error';
    if (k === 'spell') {
      fetch = 'done';
      spell = 'active';
    }
    if (k === 'classify') {
      fetch = 'done';
      spell = 'done';
      cls = 'active';
    }
    if (k === 'done' || k === 'note') {
      fetch = 'done';
      spell = 'done';
      cls = 'done';
    }
    if (k === 'skipped') {
      fetch = 'skip';
      spell = 'skip';
      cls = 'skip';
    }
    // "mine" in the prototype: the transcript of this meeting can be fetched automatically.
    const mine = mt.auto;
    const fetchSub: Record<StepState, string> = {
      pending: mine ? '' : 'sẽ tải tay',
      todo: mine ? 'chờ bạn bấm' : 'chờ bạn tải file',
      active: 'đang lấy',
      error: 'không lấy được',
      done: src === 'upload' ? 'tải tay' : src === 'note' ? 'note thay log' : 'từ Teams',
      skip: 'bỏ qua',
    };
    const spellSub: Partial<Record<StepState, string>> = {
      pending: '',
      active: 'đang sửa',
      done: `${mt.fixes ?? 0} lỗi đã sửa`,
      skip: 'bỏ qua',
    };
    const clsSub: Partial<Record<StepState, string>> = {
      pending: '',
      active: 'đang phân loại',
      done: `${KIND[mt.kind][2]}/`,
      skip: 'bỏ qua',
    };
    return [
      {
        label: 'Đã họp',
        state: held,
        sub: held === 'done' ? dayMonth(new Date(mt.startAt)) : 'chưa họp',
        icon: '1',
      },
      { label: mine ? 'Lấy transcript' : 'Tải transcript', state: fetch, sub: fetchSub[fetch], icon: '2' },
      { label: 'Sửa chính tả', state: spell, sub: spellSub[spell] || '', icon: '3' },
      { label: 'Phân loại', state: cls, sub: clsSub[cls] || '', icon: '4' },
    ];
  }

  // ---- Week ------------------------------------------------------------------------------------

  const monday = fromIso(ui.weekStart);
  const weekDates = [0, 1, 2, 3, 4].map((offset) => addDays(monday, offset));
  const friday = weekDates[4] as Date;
  const weekIsoDates = weekDates.map(toIsoDate);
  const weekMs = data.week.filter((x) => weekIsoDates.includes(x.date));
  const weekShort =
    monday.getMonth() === friday.getMonth()
      ? `${two(monday.getDate())}–${dayMonth(friday)}`
      : `${dayMonth(monday)}–${dayMonth(friday)}`;
  const todayIso = toIsoDate(now);
  const nowHours = hoursOf(now);

  const kpis = [
    { label: 'Cuộc họp tuần này', value: String(weekMs.length), sub: `tuần ${weekShort}`, c: '#B3A6FF' },
    {
      label: 'Cần xử lý log',
      value: String(counts.todo),
      sub: 'chờ lấy tự động hoặc chờ bạn tải tay',
      c: '#F2B33D',
    },
    {
      label: 'Đang xử lý',
      value: String(overview.processing),
      sub: 'lấy · sửa chính tả · phân loại',
      c: '#7FB2FF',
    },
    { label: 'Đã có log', value: String(counts.done), sub: 'transcript hoặc note', c: '#5FD49C' },
    { label: 'Đã bỏ qua', value: String(counts.skipped), sub: 'có thể bổ sung sau', c: '#6B7385' },
  ].map((k) => ({
    ...k,
    dotStyle: `display:inline-block;width:8px;height:8px;border-radius:50%;background:${k.c}`,
  }));

  const legendKeys: MeetingStatusKey[] = [
    'upcoming',
    'held',
    'manual',
    'fetching',
    'failed',
    'done',
    'note',
    'skipped',
  ];
  const legend = legendKeys.map((k) => ({
    label: k === 'fetching' ? 'Đang xử lý' : S[k].label,
    dotStyle: `display:inline-block;width:9px;height:9px;border-radius:3px;background:${S[k].c}`,
  }));

  const DOW = ['T2', 'T3', 'T4', 'T5', 'T6'];
  const days = DOW.map((dw, di) => {
    const date = weekDates[di] as Date;
    const isToday = weekIsoDates[di] === todayIso;
    const blocks = weekMs
      .filter((x) => x.date === weekIsoDates[di])
      .map((x) => {
        const k = meetingStatusKey(x);
        const c = S[k].c;
        const on = data.detail?.meeting.id === x.id;
        const startDate = new Date(x.startAt);
        const start = hoursOf(startDate);
        const end = start + (new Date(x.endAt).getTime() - startDate.getTime()) / 3_600_000;
        // The grid shows 08:00–18:00; a meeting outside it is drawn at the nearest edge.
        const outside = start < H0 || end > H1;
        const from = Math.min(Math.max(start, H0), H1);
        const until = Math.min(Math.max(end, H0), H1);
        const h = Math.max(22, (until - from) * HPX - 3);
        let top = (from - H0) * HPX + 1;
        if (outside && top + h > GRID_HEIGHT) top = GRID_HEIGHT - h;
        return {
          title: x.title,
          time: fmtT(startDate),
          statusLabel: S[k].label,
          tall: h >= 40,
          pressed: on,
          aria: `${x.title} ${fmtT(startDate)}, ${S[k].label}`,
          dotStyle: `width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${c}${
            k === 'failed' ? ';animation:dcpulser 1.6s ease-out infinite' : ''
          }`,
          pick: () => select(x.id),
          style: `position:absolute;left:4px;right:4px;top:${top}px;height:${h}px;box-sizing:border-box;padding:4px 7px;border-radius:8px;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;overflow:hidden;background:${hexA(
            c,
            k === 'skipped' || k === 'upcoming' ? 0.08 : 0.16,
          )};border:1px ${k === 'skipped' ? 'dashed' : 'solid'} ${hexA(c, on ? 0.9 : 0.4)};border-left:3px solid ${c}${
            on ? `;box-shadow:0 0 0 3px ${hexA(c, 0.25)}` : ''
          }`,
        };
      });
    return {
      dow: dw,
      date: dayMonth(date),
      blocks,
      hasNow: isToday && nowHours >= H0 && nowHours <= H1,
      nowStyle: `position:absolute;left:0;right:0;top:${(nowHours - H0) * HPX}px;height:2px;background:#FF8F8F;z-index:2`,
      headStyle: `padding:10px 12px;border-bottom:1px solid #232731;border-left:1px solid #1E222B;${
        isToday ? 'background:rgba(91,155,255,0.08);color:#9CC2FF' : ''
      }`,
      colStyle: `position:relative;height:480px;border-left:1px solid #1E222B;background-image:repeating-linear-gradient(180deg,#1C2029 0,#1C2029 1px,transparent 1px,transparent ${HPX}px);${
        isToday ? 'background-color:rgba(91,155,255,0.04)' : ''
      }`,
    };
  });

  const hours: { label: string; style: string }[] = [];
  for (let hh = H0; hh < H1; hh++) {
    hours.push({
      label: `${two(hh)}:00`,
      style: `position:absolute;right:8px;top:${(hh - H0) * HPX - 6}px;font-size:10px;font-family:JetBrains Mono,monospace;color:#6B7385`,
    });
  }

  // Weeks can be browsed across the whole period.
  const firstWeek = toIsoDate(mondayOf(fromIso(period.from)));
  const lastWeek = toIsoDate(mondayOf(fromIso(period.to)));
  const shiftWeek = (days: number): void => {
    const next = toIsoDate(addDays(monday, days));
    actions.setUi({ weekStart: next < firstWeek ? firstWeek : next > lastWeek ? lastWeek : next });
  };

  // ---- List ------------------------------------------------------------------------------------

  const filters = FL.map(([id, label]) => ({ id, label, count: String(counts[id]) }));
  const filterStyle = (on: boolean): string =>
    'height:32px;padding:0 11px;border-radius:999px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
    (on
      ? 'background:#E7E9EE;color:#0E1014;border:1px solid #E7E9EE'
      : 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A');

  function rowOf(x: Meeting) {
    const k = meetingStatusKey(x);
    const c = S[k].c;
    const kd = KIND[x.kind];
    const on = data.detail?.meeting.id === x.id;
    const start = new Date(x.startAt);
    return {
      id: x.id,
      date: dayMonth(start),
      time: `${fmtT(start)}–${fmtT(new Date(x.endAt))}`,
      title: x.title,
      kind: kd[0],
      pressed: on,
      notMine: !x.mine,
      orgLabel: `Người tạo: ${x.organizer}`,
      kindStyle: `font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;flex-shrink:0;color:${kd[1]};background:${hexA(kd[1], 0.14)}`,
      statusLabel: S[k].label,
      statusStyle: `margin-left:6px;font-size:11px;font-weight:600;color:${c}`,
      steps: stepsFor(x).map((sp) => ({
        label: sp.label,
        style: `width:22px;height:5px;border-radius:999px;background:${SC[sp.state]}${
          sp.state === 'active' ? ';animation:dcpulse 1.2s ease-out infinite' : ''
        }`,
      })),
      actions: actionsFor(x),
      pick: () => select(x.id),
      rowStyle: `display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:11px 18px;border-bottom:1px solid #1E222B;${
        on
          ? 'background:rgba(91,155,255,0.07);box-shadow:inset 3px 0 0 #5B9BFF'
          : k === 'failed'
            ? 'background:rgba(255,143,143,0.05)'
            : ''
      }`,
    };
  }

  const listPager = pageInfo(
    {
      page: data.list.page,
      pages: data.list.pages,
      start: data.list.start,
      end: Math.min(data.list.total, data.list.start + data.list.items.length),
    },
    data.list.total,
  );
  const gmap = new Map<string, ReturnType<typeof rowOf>[]>();
  for (const x of data.list.items) {
    const start = new Date(x.startAt);
    const mo = `Tháng ${two(start.getMonth() + 1)}/${start.getFullYear()}`;
    const rows = gmap.get(mo) ?? [];
    rows.push(rowOf(x));
    gmap.set(mo, rows);
  }
  const groups = [...gmap].map(([g, rows]) => ({ label: `${g} · ${rows.length} cuộc họp`, rows }));

  // Quick ranges: this week, this month, last month (when it belongs to the period), the whole period.
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthRange = (first: Date): [string, string, string] => [
    `Tháng ${first.getMonth() + 1}`,
    toIsoDate(first),
    toIsoDate(new Date(first.getFullYear(), first.getMonth() + 1, 0)),
  ];
  const thisMonday = mondayOf(now);
  const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const quick: [string, string, string][] = [
    ['Tuần này', toIsoDate(thisMonday), toIsoDate(addDays(thisMonday, 4))],
    monthRange(monthStart),
    ...(toIsoDate(previousMonth) >= period.from ? [monthRange(previousMonth)] : []),
    ['Cả kỳ', '', ''],
  ];
  const ranges = quick.map(([label, from, to]) => {
    const on = ui.from === from && ui.to === to;
    return {
      label,
      pressed: on,
      pick: () => actions.setUi({ from, to, page: null }),
      style:
        'height:36px;padding:0 11px;border-radius:9px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
        (on
          ? 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)'
          : 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A'),
    };
  });
  const shortDate = (iso: string): string => iso.split('-').reverse().slice(0, 2).join('/');

  // ---- Detail ----------------------------------------------------------------------------------

  const sel = data.detail ? buildSelected(data.detail) : null;

  function buildSelected(detail: MeetingDetail) {
    const x = detail.meeting;
    const k0 = meetingStatusKey(x);
    const kd0 = KIND[x.kind];
    const start = new Date(x.startAt);
    const steps = stepsFor(x).map((sp, i) => {
      const c = SC[sp.state];
      const icon =
        sp.state === 'done' ? '✓' : sp.state === 'error' ? '!' : sp.state === 'skip' ? '–' : sp.icon;
      return {
        label: sp.label,
        sub: sp.sub || ' ',
        icon,
        hasLine: i < 3,
        lineStyle: `position:absolute;top:17px;left:calc(50% + 20px);right:calc(-50% + 20px);height:2px;border-radius:2px;background:${
          sp.state === 'done' ? '#4CC38A' : '#2A2F3A'
        }`,
        nodeStyle:
          'position:relative;z-index:1;width:36px;height:36px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;font-family:JetBrains Mono,monospace;' +
          (sp.state === 'done'
            ? 'background:#4CC38A;color:#0B0D11'
            : sp.state === 'pending' || sp.state === 'skip'
              ? `background:#12141A;color:#6B7385;border:1.5px ${sp.state === 'skip' ? 'dashed' : 'solid'} #3A404D`
              : `background:${hexA(c, 0.16)};color:${c};border:1.5px solid ${c};animation:${
                  sp.state === 'error' ? 'dcpulser' : 'dcpulse'
                } 1.6s ease-out infinite`),
        subStyle: `font-size:10px;line-height:1.3;color:${
          sp.state === 'error' ? '#FF8F8F' : sp.state === 'todo' ? '#F2B33D' : '#8A93A2'
        }`,
      };
    });

    let msg: [string, string, string];
    if (k0 === 'failed') {
      const fail = FAIL[x.failure ?? 'no-transcript'] ?? (FAIL['no-transcript'] as [string, string]);
      msg = [fail[0], fail[1], '#FF8F8F'];
    } else if (k0 === 'manual') {
      msg = [
        'CHỜ BẠN TẢI TRANSCRIPT',
        x.mine
          ? // Not in the prototype: your own meeting, on a machine that cannot fetch transcripts.
            'Tải transcript từ Teams (Recap → Transcript → Download), rồi tải lên đây. Mình sẽ làm tiếp bước sửa chính tả và phân loại.'
          : `Bạn không phải người tạo cuộc họp này (người tạo: ${x.organizer}) nên không lấy tự động được. Tải transcript từ Teams (Recap → Transcript → Download) hoặc xin người tạo gửi file, rồi tải lên đây. Mình sẽ làm tiếp bước sửa chính tả và phân loại.`,
        '#E8A15B',
      ];
    } else {
      msg = MSG[k0];
    }
    if (k0 === 'upcoming' && !x.mine) {
      msg = [
        'CHƯA HỌP · NGƯỜI KHÁC TẠO',
        `Người tạo: ${x.organizer}. Sau khi họp, mình sẽ nhắc bạn tải transcript tay vì không lấy tự động được.`,
        '#8A93A2',
      ];
    }
    if (k0 === 'done' && x.source === 'upload') {
      msg = [
        'HOÀN TẤT · TẢI TAY',
        `Đã nhận file ${x.upload || 'transcript.vtt'} và chạy tiếp các bước. Đã lưu bản đầy đủ và bản tóm tắt.`,
        '#5FD49C',
      ];
    }
    // Not in the prototype: why the last attempt to produce the log stopped (e.g. Scribe is off, file too large).
    const problem = x.error ?? (ui.notice?.id === x.id ? ui.notice.text : null);
    const msgText = problem ? `${msg[1]} ${problem}` : msg[1];

    const hasLog = k0 === 'done' || k0 === 'note';
    const log = hasLog ? detail.log : null;
    const folder = log?.folder ?? kd0[2];
    const full = (log?.lines ?? []).map((ln) => ({
      t: ln.time ? `[${ln.time}]` : '',
      who: ln.speaker ? `${ln.speaker}:` : '',
      text: ln.text,
      whoStyle: `color:${x.source === 'note' ? '#4FD1C5' : ln.speaker === 'Bạn' ? '#9CC2FF' : '#C9B8FF'}`,
    }));
    const summary = (log?.summary ?? []).map((sg) => ({
      title: sg.title,
      color: SUMMARY_COLORS[sg.title] ?? '#7FB2FF',
      items: sg.items,
    }));
    const tags = hasLog
      ? [
          { text: `Loại: ${folder}`, c: kd0[1] },
          { text: `logs/${folder}/`, c: '#9CC2FF' },
          {
            text:
              x.source === 'note' ? 'Nguồn: note' : x.source === 'upload' ? 'Nguồn: tải tay' : 'Nguồn: Teams',
            c: '#C9CED8',
          },
          ...(log?.tags ?? []).map((tag) => ({ text: tag, c: '#9CC2FF' })),
        ].map((t) => ({
          text: t.text,
          style: `font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:${t.c};background:${hexA(t.c, 0.12)}`,
        }))
      : [];

    return {
      id: x.id,
      title: x.title,
      kind: kd0[0],
      org: x.mine ? 'Bạn' : x.organizer,
      date: `${dayMonth(start)}/${start.getFullYear()}`,
      time: `${fmtT(start)}–${fmtT(new Date(x.endAt))}`,
      people: String(x.people),
      kindStyle: `font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;color:${kd0[1]};background:${hexA(kd0[1], 0.14)}`,
      steps,
      msgTitle: msg[0],
      msg: msgText,
      msgStyle: `padding:12px 14px;border-radius:12px;color:${msg[2]};background:${hexA(msg[2], 0.08)};border:1px solid ${hexA(msg[2], 0.4)}`,
      actions: actionsFor(x),
      asking: ui.asking === x.id,
      noting: ui.noting === x.id,
      hasLog,
      filePath:
        ui.logTab === 'full'
          ? `Bản đầy đủ · logs/${folder}/${log?.fullName ?? ''}`
          : log?.summaryName
            ? `Bản tóm tắt · logs/${folder}/${log.summaryName}`
            : // Not in the prototype: the category is set to keep no _summary file.
              'Bản tóm tắt · không lưu',
      full,
      summary,
      tags,
      fixNote:
        x.source === 'note'
          ? 'Note đã được sửa chính tả trước khi lưu.'
          : `Đã sửa ${x.fixes ?? 0} lỗi chính tả và nhận dạng giọng nói · giữ nguyên tên người nói và mốc thời gian.`,
      note: x.note,
    };
  }

  const logTabs: { id: LogTab; label: ReactNode }[] = [
    { id: 'full', label: 'Bản đầy đủ (đã sửa chính tả)' },
    { id: 'summary', label: 'Bản tóm tắt' },
  ];
  const logTabStyle = (on: boolean): string =>
    'flex:1;height:34px;border-radius:7px;border:0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;' +
    (on ? 'background:#262B36;color:#E7E9EE' : 'background:transparent;color:#A0A8B6');

  const heldCount = overview.fetchable;
  const failedFirst = overview.failed[0];

  return {
    periodId: period.id,
    periodLabel: period.label,
    periodFrom: period.from,
    periodTo: period.to,
    kpis,
    legend,
    days,
    hours,
    weekLabel: `${dayMonth(monday)} – ${dayMonth(friday)}`,
    prevWeek: () => shiftWeek(-7),
    nextWeek: () => shiftWeek(7),
    filters,
    filter: ui.filter,
    filterStyle,
    pickFilter: (filter: MeetingFilter) => actions.setUi({ filter, page: null }),
    groups,
    emptyList: data.list.total === 0,
    totalCount: String(counts.all),
    sel,
    logTabs,
    logTab: ui.logTab,
    logTabStyle,
    pickLogTab: (logTab: LogTab) => actions.setUi({ logTab }),
    isFull: ui.logTab === 'full',
    isSummary: ui.logTab === 'summary',
    noteText: ui.noteText,
    onNote: (event: ChangeEvent<HTMLTextAreaElement>) => actions.setUi({ noteText: event.target.value }),
    noteYes: () => {
      if (sel) actions.setUi({ asking: null, noting: sel.id, noteText: sel.note || '' });
    },
    noteNo: () => {
      if (!sel) return;
      actions.skip(sel.id);
      actions.setUi({ asking: null });
    },
    cancelAsk: () => actions.setUi({ asking: null, noting: null }),
    saveNote: () => {
      const text = ui.noteText.trim();
      if (!sel || !text) return;
      actions.saveNote(sel.id, text);
    },
    hasFailed: overview.failed.length > 0,
    failedCount: String(overview.failed.length),
    pg: listPager,
    goPage: (page: number) => actions.setUi({ page }),
    sort: {
      value: ui.sort,
      options: MEETING_SORT_OPTIONS,
      onChange: (sort: MeetingSort) => actions.setUi({ sort, page: null }),
    },
    q: ui.q,
    from: ui.from,
    to: ui.to,
    onQ: (event: ChangeEvent<HTMLInputElement>) => actions.setUi({ q: event.target.value, page: null }),
    onFrom: (event: ChangeEvent<HTMLInputElement>) => actions.setUi({ from: event.target.value, page: null }),
    onTo: (event: ChangeEvent<HTMLInputElement>) => actions.setUi({ to: event.target.value, page: null }),
    isSearching: Boolean(ui.q.trim() || ui.from || ui.to),
    resultInfo:
      `Tìm thấy ${data.list.total} cuộc họp` +
      (ui.from || ui.to
        ? ` · ${ui.from ? shortDate(ui.from) : '…'} → ${ui.to ? shortDate(ui.to) : '…'}`
        : ''),
    ranges,
    showFailed: () => {
      if (!failedFirst) return;
      actions.setUi({
        filter: 'todo',
        page: null,
        selected: failedFirst.id,
        weekStart: toIsoDate(mondayOf(new Date(failedFirst.startAt))),
      });
    },
    hasPending: counts.todo > 0,
    pendingCount: String(counts.todo),
    fetchAllLabel: heldCount
      ? `Lấy transcript các cuộc họp bạn tạo (${heldCount})`
      : 'Không còn cuộc họp bạn tạo chờ lấy log',
    fetchAllStyle:
      'height:44px;padding:0 16px;border-radius:12px;border:0;font:inherit;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px;cursor:pointer;' +
      (heldCount
        ? 'background:#5B9BFF;color:#0B0D11;box-shadow:0 10px 24px -12px rgba(91,155,255,0.8)'
        : 'background:#262B36;color:#6B7385'),
    fetchAll: actions.fetchAll,
  };
}

export type MeetingsView = ReturnType<typeof buildMeetingsView>;

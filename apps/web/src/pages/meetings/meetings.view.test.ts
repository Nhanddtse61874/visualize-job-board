import type { Meeting, MeetingDetail, MeetingLog, MeetingsOverview } from '@dev-cockpit/shared';
import type { ChangeEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  meetingsListUrl,
  buildMeetingsView,
  currentWeekStart,
  type MeetingsActions,
  type MeetingsData,
  type MeetingsUi,
} from './meetings.view';

/** Friday 20/11/2026 10:15, the moment the design depicts. */
const NOW = new Date(2026, 10, 20, 10, 15);
const at = (month: number, day: number, hours: number): string =>
  new Date(2026, month - 1, day, Math.floor(hours), Math.round((hours % 1) * 60)).toISOString();
const two = (value: number): string => String(value).padStart(2, '0');

function meeting(
  id: string,
  day: number,
  start: number,
  end: number,
  title: string,
  extra: Partial<Meeting> & { month?: number } = {},
): Meeting {
  const { month = 11, ...rest } = extra;
  return {
    id,
    title,
    kind: 'meeting',
    startAt: at(month, day, start),
    endAt: at(month, day, end),
    date: `2026-${two(month)}-${two(day)}`,
    organizer: 'Bạn',
    mine: true,
    auto: true,
    people: 6,
    joinUrl: null,
    state: 'upcoming',
    source: null,
    failure: null,
    note: '',
    upload: '',
    fixes: null,
    error: null,
    ...rest,
  };
}

const a2 = meeting('a2', 16, 14, 15, 'Design review: màn hình kết quả', {
  people: 5,
  state: 'done',
  source: 'teams',
  fixes: 9,
});
const a4 = meeting('a4', 18, 15, 16, 'Họp team mobile & backend', {
  state: 'failed',
  failure: 'no-transcript',
});
const a5 = meeting('a5', 19, 11, 11.5, '1on1 Minh Anh', {
  kind: '1on1',
  people: 2,
  state: 'done',
  source: 'teams',
  fixes: 12,
});
const a6 = meeting('a6', 19, 16, 17, 'Lookback sprint 23 · theo dõi action', {
  people: 8,
  state: 'held',
  organizer: 'Team Lead',
  mine: false,
  auto: false,
});
const a7 = meeting('a7', 20, 9, 9.25, 'Daily standup', { people: 7, state: 'held' });
const a8 = meeting('a8', 20, 10.5, 11.5, 'Sprint Review 23', { people: 9 });
const a9 = meeting('a9', 20, 14, 14.5, '1on1 với Team Lead', {
  kind: '1on1',
  people: 2,
  organizer: 'Team Lead',
  mine: false,
  auto: false,
});
const a1 = meeting('a1', 16, 9, 9.25, 'Daily standup', { people: 7, state: 'skipped' });
const k3 = meeting('k3', 11, 10, 11, 'Họp khách hàng: yêu cầu v2', {
  state: 'done',
  source: 'note',
  organizer: 'PM',
  mine: false,
  auto: false,
  fixes: 20,
  note: 'Khách hàng muốn ưu tiên màn hình kết quả, chốt demo ngày 27/11.',
});
const o1 = meeting('o1', 6, 9.5, 11, 'Kickoff kỳ FY2026_2nd', {
  month: 10,
  people: 12,
  state: 'done',
  source: 'upload',
  upload: 'transcript.vtt',
  organizer: 'Trưởng phòng',
  mine: false,
  auto: false,
  fixes: 22,
});
const WEEK = [a1, a2, a4, a5, a6, a7, a8, a9];

const overview: MeetingsOverview = {
  period: { id: 'FY2026_2nd', from: '2026-10-01', to: '2027-03-31', label: '10/2026 – 03/2027' },
  counts: { all: 29, todo: 3, done: 16, skipped: 3, upcoming: 7 },
  processing: 0,
  failed: [{ id: 'a4', startAt: a4.startAt }],
  fetchable: 1,
  focusId: 'a4',
};

const a2Log: MeetingLog = {
  folder: 'meeting',
  fullName: 'meeting_design-review-man-hinh-ket-qua_20261116.md',
  summaryName: 'meeting_design-review-man-hinh-ket-qua_20261116_summary.md',
  lines: [
    { time: '00:00:10', speaker: 'Bạn', text: 'Hôm nay mình review thiết kế màn hình kết quả ván chơi.' },
    { time: '00:01:42', speaker: 'Minh Anh', text: 'Phần hiển thị vai trò nên tách thành component riêng.' },
    { time: '', speaker: '', text: 'Không rõ ai nói.' },
  ],
  summary: [
    { title: 'Ý CHÍNH', items: ['Tách RoleBadge thành component riêng'] },
    { title: 'QUYẾT ĐỊNH', items: ['Chốt thiết kế'] },
    { title: 'ACTION', items: ['QA: viết test case ván bị hủy · hạn 22/11'] },
    { title: 'LIÊN QUAN', items: ['PROJ-148 · Màn hình kết quả ván chơi'] },
    { title: 'MỤC LẠ', items: ['x'] },
  ],
  tags: ['PROJ-148'],
};

function actions(): MeetingsActions {
  return {
    setUi: vi.fn(),
    fetchAll: vi.fn(),
    fetchOne: vi.fn(),
    upload: vi.fn(),
    skip: vi.fn(),
    saveNote: vi.fn(),
    reopen: vi.fn(),
  };
}

function build(
  options: {
    detail?: MeetingDetail | null;
    ui?: Partial<MeetingsUi>;
    data?: Partial<MeetingsData>;
    list?: Meeting[];
    total?: number;
    page?: number;
    pages?: number;
    start?: number;
  } = {},
) {
  const act = actions();
  const items = options.list ?? [a8, a7, a6, a5, a4, a2, a1, o1];
  const ui: MeetingsUi = {
    weekStart: '2026-11-16',
    selected: null,
    filter: 'all',
    logTab: 'full',
    asking: null,
    noting: null,
    noteText: '',
    sort: 'asc',
    page: null,
    q: '',
    from: '',
    to: '',
    notice: null,
    ...options.ui,
  };
  const data: MeetingsData = {
    overview,
    week: WEEK,
    list: {
      items,
      total: options.total ?? 29,
      page: options.page ?? 0,
      pages: options.pages ?? Math.max(1, Math.ceil((options.total ?? 29) / 8)),
      start: options.start ?? (options.page ?? 0) * 8,
      size: 8,
    },
    detail: options.detail === undefined ? { meeting: a4, log: null } : options.detail,
    now: NOW,
    ...options.data,
  };
  return { v: buildMeetingsView(data, ui, act), act };
}

const selected = (m: Meeting, log: MeetingLog | null = null, ui: Partial<MeetingsUi> = {}) => {
  const { v, act } = build({ detail: { meeting: m, log }, ui });
  if (!v.sel) throw new Error('no selection');
  return { sel: v.sel, v, act };
};

describe('header and KPIs', () => {
  it('shows the period, the header button and the five numbers', () => {
    const { v, act } = build();
    expect([v.periodId, v.periodLabel, v.periodFrom, v.periodTo]).toEqual([
      'FY2026_2nd',
      '10/2026 – 03/2027',
      '2026-10-01',
      '2027-03-31',
    ]);
    expect(v.fetchAllLabel).toBe('Lấy transcript các cuộc họp bạn tạo (1)');
    expect(v.fetchAllStyle).toBe(
      'height:44px;padding:0 16px;border-radius:12px;border:0;font:inherit;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px;cursor:pointer;background:#5B9BFF;color:#0B0D11;box-shadow:0 10px 24px -12px rgba(91,155,255,0.8)',
    );
    v.fetchAll();
    expect(act.fetchAll).toHaveBeenCalled();

    expect(v.kpis.map((k) => [k.label, k.value, k.sub])).toEqual([
      ['Cuộc họp tuần này', '8', 'tuần 16–20/11'],
      ['Cần xử lý log', '3', 'chờ lấy tự động hoặc chờ bạn tải tay'],
      ['Đang xử lý', '0', 'lấy · sửa chính tả · phân loại'],
      ['Đã có log', '16', 'transcript hoặc note'],
      ['Đã bỏ qua', '3', 'có thể bổ sung sau'],
    ]);
    expect(v.kpis[0]?.dotStyle).toBe(
      'display:inline-block;width:8px;height:8px;border-radius:50%;background:#B3A6FF',
    );
    expect([v.hasFailed, v.failedCount, v.hasPending, v.pendingCount, v.totalCount]).toEqual([
      true,
      '1',
      true,
      '3',
      '29',
    ]);
  });

  it('greys the header button out when nothing can be fetched', () => {
    const { v } = build({ data: { overview: { ...overview, fetchable: 0, failed: [] } } });
    expect(v.fetchAllLabel).toBe('Không còn cuộc họp bạn tạo chờ lấy log');
    expect(v.fetchAllStyle.endsWith('background:#262B36;color:#6B7385')).toBe(true);
    expect(v.hasFailed).toBe(false);
  });
});

describe('week calendar', () => {
  it('lays out Monday to Friday with today, the hours and the legend', () => {
    const { v } = build();
    expect(v.weekLabel).toBe('16/11 – 20/11');
    expect(v.days.map((d) => `${d.dow} ${d.date}`)).toEqual([
      'T2 16/11',
      'T3 17/11',
      'T4 18/11',
      'T5 19/11',
      'T6 20/11',
    ]);
    expect(v.days.map((d) => d.hasNow)).toEqual([false, false, false, false, true]);
    expect(v.days[4]?.nowStyle).toBe(
      'position:absolute;left:0;right:0;top:108px;height:2px;background:#FF8F8F;z-index:2',
    );
    expect(v.days[4]?.headStyle).toBe(
      'padding:10px 12px;border-bottom:1px solid #232731;border-left:1px solid #1E222B;background:rgba(91,155,255,0.08);color:#9CC2FF',
    );
    expect(v.days[0]?.colStyle).toBe(
      'position:relative;height:480px;border-left:1px solid #1E222B;background-image:repeating-linear-gradient(180deg,#1C2029 0,#1C2029 1px,transparent 1px,transparent 48px);',
    );
    expect(v.hours.map((h) => h.label)).toEqual(
      ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'], // prettier-ignore
    );
    expect(v.hours[1]?.style).toBe(
      'position:absolute;right:8px;top:42px;font-size:10px;font-family:JetBrains Mono,monospace;color:#6B7385',
    );
    expect(v.legend.map((item) => item.label)).toEqual([
      'Sắp họp',
      'Chờ lấy log',
      'Chờ bạn tải tay',
      'Đang xử lý',
      'Không lấy được',
      'Hoàn tất',
      'Dùng note thay log',
      'Đã bỏ qua',
    ]);
    expect(v.legend[2]?.dotStyle).toBe(
      'display:inline-block;width:9px;height:9px;border-radius:3px;background:#E8A15B',
    );
  });

  it('draws each meeting as a block positioned by its time and coloured by its status', () => {
    const { v, act } = build();
    const failed = v.days[2]?.blocks[0];
    expect(failed).toMatchObject({
      title: 'Họp team mobile & backend',
      time: '15:00',
      statusLabel: 'Không lấy được',
      tall: true,
      pressed: true,
      aria: 'Họp team mobile & backend 15:00, Không lấy được',
    });
    expect(failed?.dotStyle).toBe(
      'width:7px;height:7px;border-radius:50%;flex-shrink:0;background:#FF8F8F;animation:dcpulser 1.6s ease-out infinite',
    );
    expect(failed?.style).toBe(
      'position:absolute;left:4px;right:4px;top:337px;height:45px;box-sizing:border-box;padding:4px 7px;border-radius:8px;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;overflow:hidden;background:rgba(255,143,143,0.16);border:1px solid rgba(255,143,143,0.9);border-left:3px solid #FF8F8F;box-shadow:0 0 0 3px rgba(255,143,143,0.25)',
    );

    const skipped = v.days[0]?.blocks[0];
    expect(skipped).toMatchObject({ title: 'Daily standup', tall: false, pressed: false });
    expect(skipped?.style).toBe(
      'position:absolute;left:4px;right:4px;top:49px;height:22px;box-sizing:border-box;padding:4px 7px;border-radius:8px;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;overflow:hidden;background:rgba(107,115,133,0.08);border:1px dashed rgba(107,115,133,0.4);border-left:3px solid #6B7385',
    );
    expect(v.days[4]?.blocks.map((b) => [b.title, b.statusLabel])).toEqual([
      ['Daily standup', 'Chờ lấy log'],
      ['Sprint Review 23', 'Sắp họp'],
      ['1on1 với Team Lead', 'Sắp họp'],
    ]);
    expect(v.days[3]?.blocks[1]?.statusLabel).toBe('Chờ bạn tải tay');

    skipped?.pick();
    expect(act.setUi).toHaveBeenCalledWith({ selected: 'a1', asking: null, noting: null });
  });

  it('keeps meetings outside 08:00–18:00 inside the grid and leaves the weekend out', () => {
    const early = meeting('e', 17, 6, 7, 'Họp sớm');
    const late = meeting('l', 17, 17.5, 19, 'Họp muộn');
    const saturday = meeting('s', 21, 10, 11, 'Thứ bảy');
    const { v } = build({ data: { week: [early, late, saturday] } });
    const styles = v.days[1]?.blocks.map((b) =>
      b.style.match(/top:(-?[\d.]+)px;height:([\d.]+)px/)?.slice(1),
    );
    expect(styles).toEqual([
      ['1', '22'],
      ['457', '22'],
    ]);
    expect(v.days.flatMap((d) => d.blocks)).toHaveLength(2);
    expect(v.kpis[0]?.value).toBe('2');
  });

  it('hides the now-line outside the grid hours and on other weeks', () => {
    expect(build({ data: { now: new Date(2026, 10, 20, 19, 0) } }).v.days.some((d) => d.hasNow)).toBe(false);
    expect(build({ ui: { weekStart: '2026-11-09' } }).v.days.some((d) => d.hasNow)).toBe(false);
  });

  it('browses weeks within the period and labels a week that spans two months', () => {
    expect(currentWeekStart(NOW)).toBe('2026-11-16');
    const { v, act } = build({ ui: { weekStart: '2026-11-30' } });
    expect(v.weekLabel).toBe('30/11 – 04/12');
    expect(v.kpis[0]?.sub).toBe('tuần 30/11–04/12');
    v.prevWeek();
    expect(act.setUi).toHaveBeenLastCalledWith({ weekStart: '2026-11-23' });
    v.nextWeek();
    expect(act.setUi).toHaveBeenLastCalledWith({ weekStart: '2026-12-07' });

    const first = build({ ui: { weekStart: '2026-09-28' } });
    first.v.prevWeek();
    expect(first.act.setUi).toHaveBeenLastCalledWith({ weekStart: '2026-09-28' });
    const last = build({ ui: { weekStart: '2027-03-29' } });
    last.v.nextWeek();
    expect(last.act.setUi).toHaveBeenLastCalledWith({ weekStart: '2027-03-29' });
  });
});

describe('list', () => {
  it('groups the page by month and describes each row', () => {
    const { v, act } = build();
    expect(v.groups.map((g) => [g.label, g.rows.length])).toEqual([
      ['Tháng 11/2026 · 7 cuộc họp', 7],
      ['Tháng 10/2026 · 1 cuộc họp', 1],
    ]);
    const lookback = v.groups[0]?.rows[2];
    expect(lookback).toMatchObject({
      date: '19/11',
      time: '16:00–17:00',
      title: 'Lookback sprint 23 · theo dõi action',
      kind: 'Họp',
      pressed: false,
      notMine: true,
      orgLabel: 'Người tạo: Team Lead',
      statusLabel: 'Chờ bạn tải tay',
      statusStyle: 'margin-left:6px;font-size:11px;font-weight:600;color:#E8A15B',
      kindStyle:
        'font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;flex-shrink:0;color:#B3A6FF;background:rgba(179,166,255,0.14)',
      rowStyle:
        'display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:11px 18px;border-bottom:1px solid #1E222B;',
    });
    expect(lookback?.steps.map((sp) => [sp.label, sp.style])).toEqual([
      ['Đã họp', 'width:22px;height:5px;border-radius:999px;background:#5FD49C'],
      ['Tải transcript', 'width:22px;height:5px;border-radius:999px;background:#F2B33D'],
      ['Sửa chính tả', 'width:22px;height:5px;border-radius:999px;background:#3A404D'],
      ['Phân loại', 'width:22px;height:5px;border-radius:999px;background:#3A404D'],
    ]);

    const failed = v.groups[0]?.rows[4];
    expect(failed?.pressed).toBe(true);
    expect(
      failed?.rowStyle.endsWith('background:rgba(91,155,255,0.07);box-shadow:inset 3px 0 0 #5B9BFF'),
    ).toBe(true);
    expect(build({ detail: { meeting: a2, log: null } }).v.groups[0]?.rows[4]?.rowStyle).toContain(
      'background:rgba(255,143,143,0.05)',
    );
    expect(v.groups[0]?.rows[3]).toMatchObject({ kind: '1on1', notMine: false });

    lookback?.pick();
    expect(act.setUi).toHaveBeenCalledWith({ selected: 'a6', asking: null, noting: null });
  });

  it('animates the step that is running', () => {
    const { v } = build({ list: [{ ...a7, state: 'spell', source: 'upload' }] });
    expect(v.groups[0]?.rows[0]?.statusLabel).toBe('Đang sửa chính tả…');
    expect(v.groups[0]?.rows[0]?.steps[2]?.style).toBe(
      'width:22px;height:5px;border-radius:999px;background:#7FB2FF;animation:dcpulse 1.2s ease-out infinite',
    );
  });

  it('offers the actions of each status', () => {
    const rows = build({
      list: [
        a7,
        a6,
        a4,
        { ...a4, id: 'nr', failure: 'not-ready' },
        { ...a4, id: 'nr2', failure: 'not-ready', auto: false },
        a2,
        k3,
        a1,
        a8,
        { ...a7, id: 'f', state: 'fetching' },
      ],
    }).v.groups.flatMap((g) => g.rows);
    expect(rows.map((r) => r.actions.map((ac) => `${ac.label}${ac.isUpload ? ' (file)' : ''}`))).toEqual([
      ['Lấy transcript', 'Bỏ qua log'],
      ['Tải file transcript (file)', 'Bỏ qua log'],
      ['Tải file tay (file)', 'Bỏ qua log'],
      ['Tải file tay (file)', 'Thử lại', 'Bỏ qua log'],
      ['Tải file tay (file)', 'Bỏ qua log'],
      ['Xem log'],
      ['Bổ sung log'],
      ['Bổ sung log'],
      [],
      [],
    ]);
    const [fetchAction, skipAction] = rows[0]?.actions ?? [];
    expect(fetchAction).toMatchObject({
      isButton: true,
      style:
        'position:relative;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;height:30px;padding:0 10px;font-size:12px;background:#5B9BFF;border:0;color:#0B0D11',
      styleLg:
        'position:relative;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;font:inherit;font-weight:600;cursor:pointer;height:38px;padding:0 14px;font-size:13px;background:#5B9BFF;border:0;color:#0B0D11',
    });
    expect(
      skipAction?.style.endsWith('background:#262B36;border:1px solid #343A47;color:#E7E9EE;font-weight:500'),
    ).toBe(true);
    expect(rows[2]?.actions[0]?.style.endsWith('background:#FF8F8F;border:0;color:#0B0D11')).toBe(true);
  });

  it('turns the actions into calls', () => {
    const { v, act } = build({ list: [a7, a6, a2, a1] });
    const [held, manual, done, skipped] = v.groups.flatMap((g) => g.rows);

    held?.actions[0]?.run();
    expect(act.fetchOne).toHaveBeenCalledWith('a7');
    held?.actions[1]?.run();
    expect(act.setUi).toHaveBeenLastCalledWith({ selected: 'a7', asking: 'a7', noting: null, noteText: '' });

    const file = new File(['WEBVTT'], 'lookback.vtt');
    const input = { files: [file], value: 'C:\\fakepath\\lookback.vtt' };
    manual?.actions[0]?.pick({ target: input } as unknown as ChangeEvent<HTMLInputElement>);
    expect(act.upload).toHaveBeenCalledWith('a6', file);
    expect(input.value).toBe('');
    manual?.actions[0]?.pick({
      target: { files: [], value: '' },
    } as unknown as ChangeEvent<HTMLInputElement>);
    expect(act.upload).toHaveBeenCalledTimes(1);

    done?.actions[0]?.run();
    expect(act.setUi).toHaveBeenLastCalledWith({ selected: 'a2', asking: null, noting: null });
    skipped?.actions[0]?.run();
    expect(act.reopen).toHaveBeenCalledWith('a1');
    expect(act.setUi).toHaveBeenLastCalledWith({ selected: 'a1', asking: null, noting: null });
  });

  it('builds the filter tabs, the pager and the search summary', () => {
    const { v, act } = build({ ui: { filter: 'todo', q: ' sprint ', from: '2026-11-16' }, total: 6 });
    expect(v.filters).toEqual([
      { id: 'all', label: 'Tất cả', count: '29' },
      { id: 'todo', label: 'Cần xử lý', count: '3' },
      { id: 'done', label: 'Đã có log', count: '16' },
      { id: 'skipped', label: 'Đã bỏ qua', count: '3' },
      { id: 'upcoming', label: 'Sắp họp', count: '7' },
    ]);
    expect(v.filter).toBe('todo');
    expect(v.filterStyle(true)).toBe(
      'height:32px;padding:0 11px;border-radius:999px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:#E7E9EE;color:#0E1014;border:1px solid #E7E9EE',
    );
    expect(v.filterStyle(false).endsWith('background:#12141A;color:#C9CED8;border:1px solid #2A2F3A')).toBe(
      true,
    );
    v.pickFilter('done');
    expect(act.setUi).toHaveBeenLastCalledWith({ filter: 'done', page: null });

    expect([v.isSearching, v.resultInfo]).toEqual([true, 'Tìm thấy 6 cuộc họp · 16/11 → …']);
    expect(v.pg).toMatchObject({ show: false, info: 'Hiển thị 1–6 / 6' });
    expect(v.emptyList).toBe(false);

    const paged = build({ page: 3, pages: 4, start: 21 });
    expect(paged.v.pg).toMatchObject({
      show: true,
      page: 3,
      pages: 4,
      start: 21,
      end: 29,
      info: 'Hiển thị 22–29 / 29',
    });
    paged.v.goPage(1);
    expect(paged.act.setUi).toHaveBeenLastCalledWith({ page: 1 });
    expect([paged.v.isSearching, paged.v.resultInfo]).toEqual([false, 'Tìm thấy 29 cuộc họp']);

    const empty = build({ list: [], total: 0, ui: { to: '2026-10-31', from: '2026-10-01' } });
    expect(empty.v.emptyList).toBe(true);
    expect(empty.v.resultInfo).toBe('Tìm thấy 0 cuộc họp · 01/10 → 31/10');
    expect(empty.v.groups).toEqual([]);
  });

  it('forwards typing in the search and date inputs', () => {
    const { v, act } = build();
    v.onQ({ target: { value: 'sprint' } } as ChangeEvent<HTMLInputElement>);
    expect(act.setUi).toHaveBeenLastCalledWith({ q: 'sprint', page: null });
    v.onFrom({ target: { value: '2026-11-01' } } as ChangeEvent<HTMLInputElement>);
    expect(act.setUi).toHaveBeenLastCalledWith({ from: '2026-11-01', page: null });
    v.onTo({ target: { value: '2026-11-30' } } as ChangeEvent<HTMLInputElement>);
    expect(act.setUi).toHaveBeenLastCalledWith({ to: '2026-11-30', page: null });
  });

  it('offers quick ranges computed from today', () => {
    const { v, act } = build({ ui: { from: '2026-11-01', to: '2026-11-30' } });
    expect(v.ranges.map((r) => [r.label, r.pressed])).toEqual([
      ['Tuần này', false],
      ['Tháng 11', true],
      ['Tháng 10', false],
      ['Cả kỳ', false],
    ]);
    expect(v.ranges[1]?.style).toBe(
      'height:36px;padding:0 11px;border-radius:9px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)',
    );
    expect(v.ranges[0]?.style.endsWith('background:#12141A;color:#C9CED8;border:1px solid #2A2F3A')).toBe(
      true,
    );
    v.ranges[0]?.pick();
    expect(act.setUi).toHaveBeenLastCalledWith({ from: '2026-11-16', to: '2026-11-20', page: null });
    v.ranges[2]?.pick();
    expect(act.setUi).toHaveBeenLastCalledWith({ from: '2026-10-01', to: '2026-10-31', page: null });
    v.ranges[3]?.pick();
    expect(act.setUi).toHaveBeenLastCalledWith({ from: '', to: '', page: null });
    expect(build().v.ranges[3]?.pressed).toBe(true);

    // In the first month of a period the previous month is outside it.
    const october = build({ data: { now: new Date(2026, 9, 14, 9, 0) } });
    expect(october.v.ranges.map((r) => r.label)).toEqual(['Tuần này', 'Tháng 10', 'Cả kỳ']);
    // January: the previous month is December of the year before.
    const january = build({ data: { now: new Date(2027, 0, 12, 9, 0) } });
    expect(january.v.ranges.map((r) => r.label)).toEqual(['Tuần này', 'Tháng 1', 'Tháng 12', 'Cả kỳ']);
    january.v.ranges[2]?.pick();
    expect(january.act.setUi).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-31', page: null });
  });

  it('offers both orders and reopens the list at today when the order changes', () => {
    const { v, act } = build();
    expect(v.sort).toMatchObject({
      value: 'asc',
      options: [
        { value: 'asc', label: 'Sớm → muộn' },
        { value: 'desc', label: 'Muộn → sớm' },
      ],
    });
    v.sort.onChange('desc');
    expect(act.setUi).toHaveBeenLastCalledWith({ sort: 'desc', page: null });
  });

  it('keeps the page the user chose on a reload and reopens the default page when the list changes', () => {
    const url = (ui: Partial<MeetingsUi>) =>
      meetingsListUrl({ filter: 'all', sort: 'asc', page: null, q: '', from: '', to: '', ...ui });
    expect(url({})).toBe('/api/meetings?filter=all&sort=asc&size=8');
    // A realtime event reloads the same URL: the chosen page stays.
    const { v, act } = build({ ui: { page: 2 } });
    v.goPage(1);
    expect(act.setUi).toHaveBeenLastCalledWith({ page: 1 });
    expect(url({ page: 1 })).toBe('/api/meetings?filter=all&sort=asc&size=8&page=1');
    // The page the user chose is what the URL asks for, and a different page asks for a different URL.
    expect(url({ page: 1 })).toContain('page=1');
    expect(url({ page: 1 })).not.toBe(url({ page: 2 }));
    // Filter, sort and search patches carry `page: null`, so the page is left out of the URL again.
    v.pickFilter('done');
    v.sort.onChange('desc');
    v.onQ({ target: { value: 'sprint' } } as never);
    for (const [call] of vi.mocked(act.setUi).mock.calls.slice(-3)) {
      expect(call).toMatchObject({ page: null });
      expect(url({ page: 2, ...call })).not.toContain('page=');
    }
    expect(url({ sort: 'desc', page: null })).toBe('/api/meetings?filter=all&sort=desc&size=8');
  });

  it('the banner button shows the first failed meeting, its week and the "Cần xử lý" tab', () => {
    const { v, act } = build({ ui: { weekStart: '2026-11-23' } });
    v.showFailed();
    expect(act.setUi).toHaveBeenCalledWith({
      filter: 'todo',
      page: null,
      selected: 'a4',
      weekStart: '2026-11-16',
    });
  });
});

describe('detail panel', () => {
  it('describes the failed meeting the design opens with', () => {
    const { sel } = selected(a4);
    expect(sel).toMatchObject({
      title: 'Họp team mobile & backend',
      kind: 'Họp',
      org: 'Bạn',
      date: '18/11/2026',
      time: '15:00–16:00',
      people: '6',
      msgTitle: 'KHÔNG LẤY ĐƯỢC TRANSCRIPT',
      msg: 'Cuộc họp không bật transcript nên Teams không có bản ghi để lấy. Bạn tải file tay (nếu có ghi lại bằng cách khác), hoặc bỏ qua và ghi note thay log.',
      msgStyle:
        'padding:12px 14px;border-radius:12px;color:#FF8F8F;background:rgba(255,143,143,0.08);border:1px solid rgba(255,143,143,0.4)',
      kindStyle:
        'font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;color:#B3A6FF;background:rgba(179,166,255,0.14)',
      hasLog: false,
      asking: false,
      noting: false,
      tags: [],
    });
    expect(sel.steps.map((sp) => [sp.label, sp.icon, sp.sub, sp.hasLine])).toEqual([
      ['Đã họp', '✓', '18/11', true],
      ['Lấy transcript', '!', 'không lấy được', true],
      ['Sửa chính tả', '3', ' ', true],
      ['Phân loại', '4', ' ', false],
    ]);
    expect(sel.steps[0]?.nodeStyle).toBe(
      'position:relative;z-index:1;width:36px;height:36px;border-radius:50%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;font-family:JetBrains Mono,monospace;background:#4CC38A;color:#0B0D11',
    );
    expect(sel.steps[0]?.lineStyle).toBe(
      'position:absolute;top:17px;left:calc(50% + 20px);right:calc(-50% + 20px);height:2px;border-radius:2px;background:#4CC38A',
    );
    expect(
      sel.steps[1]?.nodeStyle.endsWith(
        'background:rgba(255,143,143,0.16);color:#FF8F8F;border:1.5px solid #FF8F8F;animation:dcpulser 1.6s ease-out infinite',
      ),
    ).toBe(true);
    expect(sel.steps[1]?.subStyle).toBe('font-size:10px;line-height:1.3;color:#FF8F8F');
    expect(
      sel.steps[2]?.nodeStyle.endsWith('background:#12141A;color:#6B7385;border:1.5px solid #3A404D'),
    ).toBe(true);
    expect(sel.steps[2]?.lineStyle.endsWith('background:#2A2F3A')).toBe(true);
    expect(sel.actions.map((ac) => ac.label)).toEqual(['Tải file tay', 'Bỏ qua log']);
  });

  it('words the message by status, organiser and reason', () => {
    const text = (m: Meeting) => {
      const { sel } = selected(m);
      return [sel.msgTitle, sel.msg];
    };
    expect(text({ ...a4, failure: 'not-ready' })).toEqual([
      'TEAMS CHƯA XỬ LÝ XONG',
      'Teams chưa tạo xong transcript, thường mất vài phút sau khi họp. Bấm “Thử lại” sau ít phút, hoặc tải file tay.',
    ]);
    expect(text({ ...a4, failure: '403' })).toEqual([
      'KHÔNG CÓ QUYỀN',
      'Graph API trả lỗi 403. Kiểm tra quyền OnlineMeetingTranscript.Read.All, hoặc tải file tay từ Teams (Recap → Transcript → Download).',
    ]);
    expect(text(a7)).toEqual([
      'CHỜ LẤY LOG',
      'Cuộc họp đã kết thúc. Bấm “Lấy transcript” để lấy từ Teams, hoặc “Bỏ qua log” nếu không cần lưu log.',
    ]);
    expect(text(a6)).toEqual([
      'CHỜ BẠN TẢI TRANSCRIPT',
      'Bạn không phải người tạo cuộc họp này (người tạo: Team Lead) nên không lấy tự động được. Tải transcript từ Teams (Recap → Transcript → Download) hoặc xin người tạo gửi file, rồi tải lên đây. Mình sẽ làm tiếp bước sửa chính tả và phân loại.',
    ]);
    expect(text(a8)).toEqual([
      'CHƯA HỌP',
      'Cuộc họp chưa diễn ra. Sau khi họp xong, mình sẽ nhắc bạn lấy transcript.',
    ]);
    expect(text(a9)).toEqual([
      'CHƯA HỌP · NGƯỜI KHÁC TẠO',
      'Người tạo: Team Lead. Sau khi họp, mình sẽ nhắc bạn tải transcript tay vì không lấy tự động được.',
    ]);
    expect(text({ ...a7, state: 'fetching' })).toEqual([
      'ĐANG LẤY TRANSCRIPT',
      'Đang gọi Microsoft Graph để tải transcript (.vtt) của cuộc họp.',
    ]);
    expect(text({ ...a7, state: 'spell', source: 'teams' })).toEqual([
      'ĐANG SỬA CHÍNH TẢ',
      'Đang sửa lỗi chính tả và lỗi nhận dạng giọng nói, giữ nguyên tên người nói và mốc thời gian.',
    ]);
    expect(text({ ...a7, state: 'classify', source: 'teams' })).toEqual([
      'ĐANG PHÂN LOẠI',
      'Đang xác định loại log, đặt tên file, tạo bản tóm tắt và gắn liên kết với task, plan liên quan.',
    ]);
    expect(text(a2)).toEqual([
      'HOÀN TẤT',
      'Đã lưu 2 bản: bản đầy đủ (đã sửa chính tả) và bản tóm tắt để agent map ý sang các tính năng khác.',
    ]);
    expect(text(o1)).toEqual([
      'HOÀN TẤT · TẢI TAY',
      'Đã nhận file transcript.vtt và chạy tiếp các bước. Đã lưu bản đầy đủ và bản tóm tắt.',
    ]);
    expect(text(k3)).toEqual([
      'DÙNG NOTE THAY LOG',
      'Cuộc họp không có transcript. Note của bạn đã được sửa chính tả, phân loại và lưu như log.',
    ]);
    expect(text(a1)).toEqual([
      'ĐÃ BỎ QUA',
      'Cuộc họp này không có log. Bạn có thể bấm “Bổ sung log” bất cứ lúc nào.',
    ]);
  });

  it('follows the manual path for your own meeting when transcripts cannot be fetched on this machine', () => {
    const own = { ...a7, auto: false };
    const { sel } = selected(own);
    expect(sel.org).toBe('Bạn');
    expect([sel.msgTitle, sel.msg]).toEqual([
      'CHỜ BẠN TẢI TRANSCRIPT',
      'Tải transcript từ Teams (Recap → Transcript → Download), rồi tải lên đây. Mình sẽ làm tiếp bước sửa chính tả và phân loại.',
    ]);
    expect(sel.steps[1]).toMatchObject({ label: 'Tải transcript', sub: 'chờ bạn tải file' });
    expect(sel.steps[1]?.subStyle).toBe('font-size:10px;line-height:1.3;color:#F2B33D');
    expect(sel.actions.map((ac) => ac.label)).toEqual(['Tải file transcript', 'Bỏ qua log']);

    const upcoming = selected({ ...a8, auto: false }).sel;
    expect(upcoming.msgTitle).toBe('CHƯA HỌP');
    expect(upcoming.steps[1]).toMatchObject({ label: 'Tải transcript', sub: 'sẽ tải tay' });
    expect(selected(a8).sel.steps.map((sp) => sp.sub)).toEqual(['chưa họp', ' ', ' ', ' ']);
    expect(selected(a7).sel.steps[1]).toMatchObject({ label: 'Lấy transcript', sub: 'chờ bạn bấm' });
  });

  it('adds why the last attempt stopped to the message', () => {
    const reason = 'Agent Scribe đang tắt. Bật lại ở Module & cài đặt.';
    expect(selected({ ...a6, error: reason }).sel.msg.endsWith(`phân loại. ${reason}`)).toBe(true);
    const notice = { id: 'a6', text: 'File transcript lớn hơn 5 MB' };
    expect(selected(a6, null, { notice }).sel.msg.endsWith('phân loại. File transcript lớn hơn 5 MB')).toBe(
      true,
    );
    expect(selected(a7, null, { notice }).sel.msg).not.toContain('5 MB');
  });

  it('shows the steps of a finished, a noted, a skipped and a running meeting', () => {
    expect(selected(a2, a2Log).sel.steps.map((sp) => [sp.icon, sp.sub])).toEqual([
      ['✓', '16/11'],
      ['✓', 'từ Teams'],
      ['✓', '9 lỗi đã sửa'],
      ['✓', 'meeting/'],
    ]);
    expect(selected(o1).sel.steps[1]?.sub).toBe('tải tay');
    expect(selected(a5).sel.steps[3]?.sub).toBe('1on1/');
    expect(selected(k3).sel.steps.map((sp) => sp.sub)).toEqual([
      '11/11',
      'note thay log',
      '20 lỗi đã sửa',
      'meeting/',
    ]);
    const skipped = selected(a1).sel.steps;
    expect(skipped.map((sp) => [sp.icon, sp.sub])).toEqual([
      ['✓', '16/11'],
      ['–', 'bỏ qua'],
      ['–', 'bỏ qua'],
      ['–', 'bỏ qua'],
    ]);
    expect(
      skipped[1]?.nodeStyle.endsWith('background:#12141A;color:#6B7385;border:1.5px dashed #3A404D'),
    ).toBe(true);
    const running = selected({ ...a7, state: 'classify', source: 'upload' }).sel.steps;
    expect(running.map((sp) => sp.sub)).toEqual(['20/11', 'tải tay', '0 lỗi đã sửa', 'đang phân loại']);
    expect(
      running[3]?.nodeStyle.endsWith(
        'background:rgba(127,178,255,0.16);color:#7FB2FF;border:1.5px solid #7FB2FF;animation:dcpulse 1.6s ease-out infinite',
      ),
    ).toBe(true);
    expect(selected({ ...a7, state: 'fetching' }).sel.steps[1]?.sub).toBe('đang lấy');
    expect(selected({ ...a7, state: 'spell', source: 'teams' }).sel.steps[2]?.sub).toBe('đang sửa');
  });

  it('shows the full log, its file and the classification tags', () => {
    const { sel, v, act } = selected(a2, a2Log);
    expect(sel.hasLog).toBe(true);
    expect([v.isFull, v.isSummary, v.logTab]).toEqual([true, false, 'full']);
    expect(sel.filePath).toBe('Bản đầy đủ · logs/meeting/meeting_design-review-man-hinh-ket-qua_20261116.md');
    expect(sel.full).toEqual([
      {
        t: '[00:00:10]',
        who: 'Bạn:',
        text: 'Hôm nay mình review thiết kế màn hình kết quả ván chơi.',
        whoStyle: 'color:#9CC2FF',
      },
      {
        t: '[00:01:42]',
        who: 'Minh Anh:',
        text: 'Phần hiển thị vai trò nên tách thành component riêng.',
        whoStyle: 'color:#C9B8FF',
      },
      { t: '', who: '', text: 'Không rõ ai nói.', whoStyle: 'color:#C9B8FF' },
    ]);
    expect(sel.fixNote).toBe(
      'Đã sửa 9 lỗi chính tả và nhận dạng giọng nói · giữ nguyên tên người nói và mốc thời gian.',
    );
    expect(sel.tags).toEqual([
      {
        text: 'Loại: meeting',
        style:
          'font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:#B3A6FF;background:rgba(179,166,255,0.12)',
      },
      {
        text: 'logs/meeting/',
        style:
          'font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:#9CC2FF;background:rgba(156,194,255,0.12)',
      },
      {
        text: 'Nguồn: Teams',
        style:
          'font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:#C9CED8;background:rgba(201,206,216,0.12)',
      },
      {
        text: 'PROJ-148',
        style:
          'font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;color:#9CC2FF;background:rgba(156,194,255,0.12)',
      },
    ]);
    expect(v.logTabs).toEqual([
      { id: 'full', label: 'Bản đầy đủ (đã sửa chính tả)' },
      { id: 'summary', label: 'Bản tóm tắt' },
    ]);
    expect(v.logTabStyle(true)).toBe(
      'flex:1;height:34px;border-radius:7px;border:0;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:#262B36;color:#E7E9EE',
    );
    expect(v.logTabStyle(false).endsWith('background:transparent;color:#A0A8B6')).toBe(true);
    v.pickLogTab('summary');
    expect(act.setUi).toHaveBeenLastCalledWith({ logTab: 'summary' });
  });

  it('shows the summary with the colour of each section', () => {
    const { sel, v } = selected(a2, a2Log, { logTab: 'summary' });
    expect([v.isFull, v.isSummary]).toEqual([false, true]);
    expect(sel.filePath).toBe(
      'Bản tóm tắt · logs/meeting/meeting_design-review-man-hinh-ket-qua_20261116_summary.md',
    );
    expect(sel.summary.map((sg) => [sg.title, sg.color])).toEqual([
      ['Ý CHÍNH', '#7FB2FF'],
      ['QUYẾT ĐỊNH', '#5FD49C'],
      ['ACTION', '#F2B33D'],
      ['LIÊN QUAN', '#B3A6FF'],
      ['MỤC LẠ', '#7FB2FF'],
    ]);
    expect(sel.summary[2]?.items).toEqual(['QA: viết test case ván bị hủy · hạn 22/11']);

    const oneOnOne = selected(a5, {
      ...a2Log,
      folder: '1on1',
      summary: ['REVIEW ACTION KỲ TRƯỚC', 'NEXT ACTION', 'LƯU Ý'].map((title) => ({ title, items: ['x'] })),
    }).sel;
    expect(oneOnOne.summary.map((sg) => sg.color)).toEqual(['#7FB2FF', '#5FD49C', '#F2B33D']);
    expect(oneOnOne.tags.slice(0, 2).map((tag) => tag.text)).toEqual(['Loại: 1on1', 'logs/1on1/']);
    expect(oneOnOne.tags[0]?.style).toContain('color:#F2B33D');

    const noSummary = selected(a2, { ...a2Log, summaryName: null, summary: [] }, { logTab: 'summary' }).sel;
    expect(noSummary.filePath).toBe('Bản tóm tắt · không lưu');
  });

  it('shows a note used instead of a log, and an uploaded transcript', () => {
    const note = 'Khách hàng muốn ưu tiên màn hình kết quả, chốt demo ngày 27/11.';
    const { sel } = selected(k3, {
      folder: 'meeting',
      fullName: 'meeting_hop-khach-hang-yeu-cau-v2_20261111.md',
      summaryName: 'meeting_hop-khach-hang-yeu-cau-v2_20261111_summary.md',
      lines: [{ time: 'note', speaker: 'Bạn', text: note }],
      summary: [{ title: 'Ý CHÍNH (TỪ NOTE)', items: [note] }],
      tags: [],
    });
    expect(sel.org).toBe('PM');
    expect(sel.full).toEqual([{ t: '[note]', who: 'Bạn:', text: note, whoStyle: 'color:#4FD1C5' }]);
    expect(sel.summary).toEqual([{ title: 'Ý CHÍNH (TỪ NOTE)', color: '#4FD1C5', items: [note] }]);
    expect(sel.fixNote).toBe('Note đã được sửa chính tả trước khi lưu.');
    expect(sel.tags.map((tag) => tag.text)).toEqual(['Loại: meeting', 'logs/meeting/', 'Nguồn: note']);
    expect(sel.actions.map((ac) => ac.label)).toEqual(['Bổ sung log']);
    expect(selected(o1, a2Log).sel.tags[2]?.text).toBe('Nguồn: tải tay');
  });

  it('asks about a note, opens the form and saves or skips', () => {
    const asking = selected(a4, null, { asking: 'a4' });
    expect([asking.sel.asking, asking.sel.noting]).toEqual([true, false]);
    asking.v.noteYes();
    expect(asking.act.setUi).toHaveBeenLastCalledWith({ asking: null, noting: 'a4', noteText: '' });
    asking.v.noteNo();
    expect(asking.act.skip).toHaveBeenCalledWith('a4');
    expect(asking.act.setUi).toHaveBeenLastCalledWith({ asking: null });
    asking.v.cancelAsk();
    expect(asking.act.setUi).toHaveBeenLastCalledWith({ asking: null, noting: null });

    // A meeting that had a note gets it back in the form.
    const again = selected({ ...k3, state: 'held', source: null }, null, { asking: 'k3' });
    again.v.noteYes();
    expect(again.act.setUi).toHaveBeenLastCalledWith({ asking: null, noting: 'k3', noteText: k3.note });

    const noting = selected(a4, null, { noting: 'a4', noteText: '  Chốt demo ngày 27/11  ' });
    expect([noting.sel.asking, noting.sel.noting, noting.v.noteText]).toEqual([
      false,
      true,
      '  Chốt demo ngày 27/11  ',
    ]);
    noting.v.onNote({ target: { value: 'x' } } as ChangeEvent<HTMLTextAreaElement>);
    expect(noting.act.setUi).toHaveBeenLastCalledWith({ noteText: 'x' });
    noting.v.saveNote();
    expect(noting.act.saveNote).toHaveBeenCalledWith('a4', 'Chốt demo ngày 27/11');

    const blank = selected(a4, null, { noting: 'a4', noteText: '   ' });
    blank.v.saveNote();
    expect(blank.act.saveNote).not.toHaveBeenCalled();
    // The question belongs to one meeting: another one does not show it.
    expect(selected(a2, a2Log, { asking: 'a4', noting: 'a4' }).sel).toMatchObject({
      asking: false,
      noting: false,
    });
  });

  it('has nothing selected while the period has no meetings', () => {
    const { v } = build({
      detail: null,
      list: [],
      total: 0,
      data: {
        week: [],
        overview: {
          ...overview,
          counts: { all: 0, todo: 0, done: 0, skipped: 0, upcoming: 0 },
          failed: [],
          fetchable: 0,
          focusId: null,
        },
      },
    });
    expect(v.sel).toBeNull();
    expect([v.totalCount, v.emptyList, v.hasPending, v.hasFailed]).toEqual(['0', true, false, false]);
    v.noteYes();
    v.noteNo();
    v.saveNote();
    v.showFailed();
    expect(v.kpis[0]?.value).toBe('0');
  });
});

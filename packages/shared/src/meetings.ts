import type { Period } from './period.js';
import type { LogCategoryId } from './settings.js';

/** Kind of a meeting as the design labels it: "Họp", "Sharing", "1on1". */
export const MEETING_KINDS = ['meeting', 'sharing', '1on1'] as const;
export type MeetingKind = (typeof MEETING_KINDS)[number];

/** Label of each kind on the screen. The name search also matches it. */
export const MEETING_KIND_LABELS: Record<MeetingKind, string> = {
  meeting: 'Họp',
  sharing: 'Sharing',
  '1on1': '1on1',
};

/** Log category each meeting kind is filed under. */
export const MEETING_KIND_CATEGORY: Record<MeetingKind, LogCategoryId> = {
  meeting: 'meeting',
  sharing: 'sharing',
  '1on1': 'oneonone',
};

/**
 * Where a meeting is on its way to a log.
 * `upcoming` → `held` → (`fetching` →) `spell` → `classify` → `done`, with `failed` when the
 * transcript could not be fetched and `skipped` when the user wants no log.
 */
export const MEETING_STATES = [
  'upcoming',
  'held',
  'fetching',
  'spell',
  'classify',
  'failed',
  'done',
  'skipped',
] as const;
export type MeetingState = (typeof MEETING_STATES)[number];

/** What the log was made from. */
export type MeetingSource = 'teams' | 'upload' | 'note';

/** Why an automatic transcript fetch failed. */
export const TRANSCRIPT_FAILURES = ['no-transcript', 'not-ready', '403'] as const;
export type TranscriptFailure = (typeof TRANSCRIPT_FAILURES)[number];

/** Status as the screen shows it: the state, split further by who must act and by the source. */
export type MeetingStatusKey = MeetingState | 'manual' | 'note';

export const MEETING_FILTERS = ['all', 'todo', 'done', 'skipped', 'upcoming'] as const;
export type MeetingFilter = (typeof MEETING_FILTERS)[number];

/** Order of the list by start time: earliest first (`asc`) or latest first (`desc`). */
export const MEETING_SORTS = ['asc', 'desc'] as const;
export type MeetingSort = (typeof MEETING_SORTS)[number];
export const DEFAULT_MEETING_SORT: MeetingSort = 'asc';

export interface Meeting {
  id: string;
  title: string;
  kind: MeetingKind;
  /** ISO timestamps. */
  startAt: string;
  endAt: string;
  /** Local date of the start, ISO `yyyy-mm-dd`. */
  date: string;
  /** Display name of the organiser. */
  organizer: string;
  /** True when the user organised the meeting. */
  mine: boolean;
  /** True when the transcript can be fetched automatically; otherwise the user uploads a file. */
  auto: boolean;
  /** Number of attendees, the organiser included. */
  people: number;
  /** Teams join link, when the invitation has one. */
  joinUrl: string | null;
  state: MeetingState;
  source: MeetingSource | null;
  /** Set while `state` is `failed`. */
  failure: TranscriptFailure | null;
  /** The note used instead of a log, as the user typed it. */
  note: string;
  /** Display name of the uploaded transcript file. Never used as a path. */
  upload: string;
  /** Number of spelling and speech-recognition fixes Scribe made; null before a log exists. */
  fixes: number | null;
  /** Why the last attempt to produce the log stopped, e.g. Scribe is switched off. */
  error: string | null;
}

/** Status key of a meeting, as computed by `key()` in design/prototype/Meetings.dc.html. */
export function meetingStatusKey(meeting: Pick<Meeting, 'state' | 'source' | 'auto'>): MeetingStatusKey {
  if (meeting.state === 'done' && meeting.source === 'note') return 'note';
  if (meeting.state === 'held' && !meeting.auto) return 'manual';
  return meeting.state;
}

/** Filter tab a meeting is counted under; null while it is being processed. */
export function meetingFilterOf(
  meeting: Pick<Meeting, 'state' | 'source' | 'auto'>,
): Exclude<MeetingFilter, 'all'> | null {
  const key = meetingStatusKey(meeting);
  if (key === 'held' || key === 'manual' || key === 'failed') return 'todo';
  if (key === 'done' || key === 'note') return 'done';
  if (key === 'skipped') return 'skipped';
  if (key === 'upcoming') return 'upcoming';
  return null;
}

/** Numbers of the header, the KPI row and the filter tabs. Payload of `meetings.changed`. */
export interface MeetingsOverview {
  /** The evaluation period the screen lists. */
  period: Period;
  counts: Record<MeetingFilter, number>;
  /** Meetings whose transcript is being fetched, corrected or classified. */
  processing: number;
  /** Meetings whose transcript fetch failed, earliest first. */
  failed: { id: string; startAt: string }[];
  /** Held meetings the user organised whose transcript can be fetched now. */
  fetchable: number;
  /** Meeting to show in the detail panel before the user picks one. */
  focusId: string | null;
}

export interface MeetingsQuery {
  filter?: MeetingFilter;
  /** Matches the title or the kind label, case-insensitive. */
  q?: string;
  /** Inclusive ISO dates. */
  from?: string;
  to?: string;
  sort?: MeetingSort;
  /** 0-based; omitted: the page that starts at today (see `pageAround` on the server). */
  page?: number;
  size?: number;
}

/** One page of the list, in the order asked for. */
export interface MeetingsPage {
  items: Meeting[];
  /** Number of meetings matching the query, over all pages. */
  total: number;
  /** Page actually returned (clamped into range); without `page` in the query, the page that starts at today. */
  page: number;
  /** Number of pages. The first page can be shorter: pages are cut so that one starts at today. */
  pages: number;
  /** Index of the first item of this page in the whole list. */
  start: number;
  size: number;
}

export interface MeetingLogLine {
  /** e.g. `00:01:42`; `note` for a note used instead of a log; empty when the transcript has no times. */
  time: string;
  speaker: string;
  text: string;
}

export const MEETING_SUMMARY_TITLES = [
  'Ý CHÍNH',
  'QUYẾT ĐỊNH',
  'ACTION',
  'LIÊN QUAN',
  'REVIEW ACTION KỲ TRƯỚC',
  'NEXT ACTION',
  'LƯU Ý',
  'Ý CHÍNH (TỪ NOTE)',
] as const;

export interface MeetingSummarySection {
  /** One of MEETING_SUMMARY_TITLES when written by the dashboard. */
  title: string;
  items: string[];
}

/** The stored log of a meeting, read back from the logs folder. */
export interface MeetingLog {
  /** Folder name under logs/, e.g. `meeting`, `1on1`. */
  folder: string;
  fullName: string;
  /** null when the category keeps no `_summary` file. */
  summaryName: string | null;
  lines: MeetingLogLine[];
  summary: MeetingSummarySection[];
  /** Classification tags found by Scribe, e.g. ticket keys. */
  tags: string[];
}

export interface MeetingDetail {
  meeting: Meeting;
  /** null until the meeting has a log. */
  log: MeetingLog | null;
}

/** What Overview shows about today. */
export interface MeetingsToday {
  meetings: Meeting[];
  /** The next meeting that has not started yet. */
  next: Meeting | null;
}

/** Monday of the week that contains the given local date. */
export function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

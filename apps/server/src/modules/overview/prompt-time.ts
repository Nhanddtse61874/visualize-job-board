import type { OverviewMeeting } from './overview-sources.js';

const two = (value: number): string => String(value).padStart(2, '0');
const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

/** `14:05` in local time. */
export function localClock(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/**
 * The moment as an agent should read it: local date and time, e.g. `Thứ bảy 2026-11-21 14:05`.
 * An ISO timestamp is in UTC, which an agent reads as the wrong time of day.
 */
export function localStamp(date: Date): string {
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${WEEKDAYS[date.getDay()]} ${day} ${localClock(date)}`;
}

/** A meeting as given to an agent: local clock times instead of ISO timestamps. */
export function meetingForPrompt(meeting: OverviewMeeting) {
  return {
    title: meeting.title,
    start: localClock(new Date(meeting.start)),
    end: localClock(new Date(meeting.end)),
    people: meeting.people,
    note: meeting.note,
  };
}

/** One calendar entry as a source reports it. Recurring meetings are reported once per occurrence. */
export interface CalendarEvent {
  /** Stable across polls; each occurrence of a recurring meeting has its own id. */
  id: string;
  subject: string;
  /** ISO timestamps. */
  start: string;
  end: string;
  /** Display name of the organiser. */
  organizer: string;
  /** True when the user organised the meeting. */
  isOrganizer: boolean;
  /** Attendees including the organiser; 1 for an appointment nobody else is invited to. */
  attendeeCount: number;
  /** Teams join link, when the invitation has one. */
  joinUrl: string | null;
  allDay: boolean;
  cancelled: boolean;
}

/**
 * The calendar cannot be read because something is missing on this machine (Outlook not installed,
 * no mail profile, switched off). Reported as "chưa cấu hình"; any other error is "lỗi kết nối".
 */
export class CalendarUnavailableError extends Error {}

/** Read-only access to the user's calendar. */
export interface CalendarSource {
  /** Entries that overlap `[from, to)`. */
  list(from: Date, to: Date): Promise<CalendarEvent[]>;
}

/** Used when the calendar is switched off in `.env` (`CALENDAR_SOURCE=off`), e.g. by the e2e servers. */
export class DisabledCalendarSource implements CalendarSource {
  async list(): Promise<CalendarEvent[]> {
    throw new CalendarUnavailableError('Lịch đang tắt trong .env (CALENDAR_SOURCE=off).');
  }
}

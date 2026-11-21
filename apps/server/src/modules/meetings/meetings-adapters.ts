import type { OverviewSources } from '../overview/overview-sources.js';
import type { MeetingsService } from './meetings.service.js';

/** The part of the Overview that comes from "Lịch họp": today's meetings. */
export function meetingsOverviewPart(meetings: MeetingsService): Pick<OverviewSources, 'meetingsToday'> {
  return {
    meetingsToday: () =>
      meetings.today().meetings.map((meeting) => ({
        id: meeting.id,
        title: meeting.title,
        start: meeting.startAt,
        end: meeting.endAt,
        people: meeting.people,
        joinUrl: meeting.joinUrl,
      })),
  };
}

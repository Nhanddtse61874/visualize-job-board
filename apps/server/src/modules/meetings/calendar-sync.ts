import { isToggleLive, periodOf } from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { IntegrationRegistry } from '../../integrations/registry.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SyncStatusRegistry } from '../../realtime/sync-status.js';
import type { SettingsService } from '../settings/settings.service.js';
import { CalendarUnavailableError, type CalendarSource } from './calendar-source.js';
import type { MeetingsService } from './meetings.service.js';
import type { TranscriptSource } from './transcript-source.js';

export const CALENDAR_SYNC_ID = 'cal';
export const CALENDAR_SYNC_LABEL = 'Teams';

const POLL_MS = 5 * 60_000;
const TICK_MS = 30_000;

export interface CalendarSyncDeps {
  source: CalendarSource;
  meetings: MeetingsService;
  settings: SettingsService;
  sync: SyncStatusRegistry;
  integrations: IntegrationRegistry;
  clock: Clock;
}

/** Copies the calendar of the current period into the meetings table and reports how it went. */
export class CalendarSync {
  private polling = false;

  constructor(private readonly deps: CalendarSyncDeps) {}

  /** One poll. Skipped while "Lịch Teams / Outlook" or the Lịch họp module is off. Never throws. */
  async poll(): Promise<void> {
    const { source, meetings, settings, sync, integrations, clock } = this.deps;
    if (this.polling || !isToggleLive(settings.getAll(), 'cal')) return;
    this.polling = true;
    try {
      const period = periodOf(clock.now());
      const from = new Date(`${period.from}T00:00:00`);
      const last = new Date(`${period.to}T00:00:00`);
      const to = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
      const events = await source.list(from, to);
      meetings.applyCalendar(events, { from, to });
      sync.register(CALENDAR_SYNC_ID, CALENDAR_SYNC_LABEL);
      sync.report(CALENDAR_SYNC_ID, clock.now());
      integrations.report({ id: 'cal', state: 'ok' });
    } catch (error) {
      integrations.report({
        id: 'cal',
        state: error instanceof CalendarUnavailableError ? 'unconfigured' : 'error',
        detail: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.polling = false;
    }
  }
}

/**
 * The module's background work: the calendar poll every 5 minutes (and at once when the calendar is
 * switched on), and the clock tick that moves meetings from "upcoming" to "held".
 */
export function createMeetingsJobs(deps: {
  calendar: CalendarSync;
  meetings: MeetingsService;
  transcripts: TranscriptSource;
  integrations: IntegrationRegistry;
  settings: SettingsService;
  bus: EventBus;
}): { start(): void; stop(): void } {
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;
  return {
    start() {
      if (pollTimer) return;
      if (!deps.transcripts.available) {
        deps.integrations.report({
          id: 'transcript',
          state: 'unconfigured',
          detail: 'Máy này chưa lấy transcript tự động được. Tải file transcript tay ở màn hình Lịch họp.',
        });
      }
      let calendarOn = isToggleLive(deps.settings.getAll(), 'cal');
      unsubscribe = deps.bus.subscribe((event) => {
        if (event.type !== 'settings.changed') return;
        const isOn = isToggleLive(event.payload, 'cal');
        const turnedOn = isOn && !calendarOn;
        calendarOn = isOn;
        if (turnedOn) void deps.calendar.poll();
      });
      void deps.calendar.poll();
      pollTimer = setInterval(() => void deps.calendar.poll(), POLL_MS);
      tickTimer = setInterval(() => {
        try {
          // Reminders ("họp sắp bắt đầu", "cần tải transcript") stop with the module.
          if (deps.settings.getAll().modules.meetings) deps.meetings.tick();
        } catch {
          // the database is being moved or closed; the next tick tries again
        }
      }, TICK_MS);
      pollTimer.unref();
      tickTimer.unref();
    },
    stop() {
      unsubscribe?.();
      unsubscribe = null;
      if (pollTimer) clearInterval(pollTimer);
      if (tickTimer) clearInterval(tickTimer);
      pollTimer = null;
      tickTimer = null;
    },
  };
}

import { isToggleLive } from '@dev-cockpit/shared';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SettingsService } from '../settings/settings.service.js';
import { projectsDirOf } from './claude-home.js';
import type { SessionsService } from './sessions.service.js';
import { TranscriptWatcher } from './transcript-watcher.js';

const TICK_MS = 30_000;

/**
 * Work on sessions that runs without a request: watching the transcript files while
 * "Đọc transcript session" is on, checking whether the hooks are installed, and a regular tick
 * for whatever depends on sessions. Started with the other background jobs, never by createApp.
 */
export class SessionsBackground {
  private readonly watcher: TranscriptWatcher | null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly sessions: SessionsService,
    private readonly settings: SettingsService,
    private readonly bus: EventBus,
    claudeHome: string | null,
    /** Called every 30 seconds, e.g. to rebuild what is derived from sessions and `.planning/`. */
    private readonly onTick: () => void,
  ) {
    this.watcher = claudeHome
      ? new TranscriptWatcher(projectsDirOf(claudeHome), (file) => sessions.ingestTranscriptFile(file))
      : null;
  }

  start(): void {
    if (this.timer) return;
    this.apply();
    this.unsubscribe = this.bus.subscribe((event) => {
      if (event.type === 'settings.changed') this.apply();
    });
    this.timer = setInterval(() => {
      this.sessions.checkHooks();
      // The projects folder appears with the first Claude Code session; start watching once it does.
      if (isToggleLive(this.settings.getAll(), 'sessions')) this.watcher?.start();
      this.onTick();
    }, TICK_MS);
    this.timer.unref();
    this.onTick();
  }

  stop(): void {
    this.watcher?.stop();
    this.unsubscribe?.();
    this.unsubscribe = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private apply(): void {
    this.sessions.checkHooks();
    if (!this.watcher) return;
    // Off with "Đọc transcript session" and with the Agent & phase module.
    if (!isToggleLive(this.settings.getAll(), 'sessions')) {
      this.watcher.stop();
      return;
    }
    if (this.watcher.running) return;
    this.watcher.start();
    void this.sessions.scanTranscripts();
  }
}

import { randomUUID } from 'node:crypto';
import {
  isToggleLive,
  type AppNotification,
  type NotificationRule,
  type NotificationsState,
} from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { DbHandle, Migration } from '../../db/database.js';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SettingsService } from '../settings/settings.service.js';
import type { DesktopNotifier } from './desktop-notifier.js';

export const notificationsMigrations: Migration[] = [
  {
    id: '0040_notifications',
    sql: `CREATE TABLE notifications (
      id TEXT PRIMARY KEY,
      rule TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT,
      dedupe_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      read_at TEXT
    );
    CREATE INDEX notifications_created_at ON notifications (created_at DESC)`,
  },
];

const KEPT = 200;
const LISTED = 50;

interface Row {
  id: string;
  rule: NotificationRule;
  title: string;
  body: string;
  link: string | null;
  created_at: string;
  read_at: string | null;
}

export interface NotifyInput {
  rule: NotificationRule;
  title: string;
  body: string;
  link?: string | null;
  /** The same key is only ever notified once, e.g. `meet:<meeting id>`. */
  dedupeKey?: string;
}

/**
 * Notifications: a rule (what happened) must be switched on for anything to be recorded; the
 * channels (desktop, sound) decide how the user is told beyond the bell in the app.
 */
export class NotificationsService {
  constructor(
    private readonly db: DbHandle,
    private readonly bus: EventBus,
    private readonly settings: SettingsService,
    private readonly desktop: DesktopNotifier | null,
    private readonly clock: Clock,
  ) {}

  state(): NotificationsState {
    const db = this.db.get();
    const rows = db
      .prepare('SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT ?')
      .all(LISTED) as Row[];
    const unread = (
      db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE read_at IS NULL').get() as { n: number }
    ).n;
    return {
      unread,
      items: rows.map((row) => ({
        id: row.id,
        rule: row.rule,
        title: row.title,
        body: row.body,
        link: row.link,
        createdAt: row.created_at,
        read: row.read_at !== null,
      })),
    };
  }

  /** Records a notification and tells the user through the enabled channels. Returns null when nothing was sent. */
  notify(input: NotifyInput, options: { evenIfRuleIsOff?: boolean } = {}): AppNotification | null {
    const settings = this.settings.getAll();
    const { on } = settings;
    if (!isToggleLive(settings, input.rule) && !options.evenIfRuleIsOff) return null;

    const db = this.db.get();
    const notification: AppNotification = {
      id: randomUUID(),
      rule: input.rule,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
      createdAt: this.clock.now().toISOString(),
      read: false,
    };
    const result = db
      .prepare(
        `INSERT OR IGNORE INTO notifications (id, rule, title, body, link, dedupe_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        notification.id,
        notification.rule,
        notification.title,
        notification.body,
        notification.link,
        input.dedupeKey ?? null,
        notification.createdAt,
      );
    if (result.changes === 0) return null;

    db.prepare(
      `DELETE FROM notifications WHERE id NOT IN
         (SELECT id FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT ?)`,
    ).run(KEPT);
    this.bus.publish('notifications.changed', this.state());

    // Channels are best effort: a failing toast must never break the action that caused it.
    if (this.desktop && on.chPush) void this.desktop.show(input.title, input.body).catch(() => undefined);
    if (this.desktop && on.chSound) void this.desktop.playSound().catch(() => undefined);
    return notification;
  }

  markAllRead(): NotificationsState {
    this.db
      .get()
      .prepare('UPDATE notifications SET read_at = ? WHERE read_at IS NULL')
      .run(this.clock.now().toISOString());
    const state = this.state();
    this.bus.publish('notifications.changed', state);
    return state;
  }
}

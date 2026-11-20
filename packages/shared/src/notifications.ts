/** Notification rules of the Settings screen (the `n*` switches). */
export const NOTIFICATION_RULES = [
  'nDone',
  'nConfirm',
  'nFail',
  'nMeet',
  'nTranscript',
  'nPR',
  'nDue',
] as const;

export type NotificationRule = (typeof NOTIFICATION_RULES)[number];

export interface AppNotification {
  id: string;
  rule: NotificationRule;
  title: string;
  body: string;
  /** Where the notification leads: an app path (`/agents`) or an external URL. */
  link: string | null;
  /** ISO timestamp. */
  createdAt: string;
  read: boolean;
}

export interface NotificationsState {
  unread: number;
  /** Newest first. */
  items: AppNotification[];
}

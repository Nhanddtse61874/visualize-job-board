import type { LogsOverview } from '@dev-cockpit/shared';
import type { LogsService } from './logs.service.js';

/** Log counts of "Kho logs" as drawn in design/prototype/Grade.dc.html. */
const DEMO_LOGS_BASE: LogsOverview = {
  inbox: [],
  folders: { meeting: 14, sharing: 3, oneonone: 6, plan: 9, note: 5, agent: 12, tool: 8, grade: 3 },
};

/** The design shows two unclassified files in the inbox. */
export function seedDemoLogs(logs: LogsService): void {
  logs.useDemoBase(DEMO_LOGS_BASE);
  logs.addToInbox(
    'Ghi am hop 18-11.vtt',
    'WEBVTT\n\n00:00:05.000 --> 00:00:12.000\nQuang Huy: Mình cập nhật tiến độ màn hình kết quả.\n',
  );
  logs.addToInbox('export_jira_nov.csv', 'key,summary,status\nPROJ-138,Fix reconnect khi mất mạng,Done\n');
}

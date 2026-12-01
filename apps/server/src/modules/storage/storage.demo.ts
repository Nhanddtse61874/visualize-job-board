import {
  LOG_CATEGORY_IDS,
  LOG_FOLDER_NAMES,
  type LogCategoryId,
  type StorageInfo,
} from '@dev-cockpit/shared';

/** "Lưu trữ local" exactly as drawn in design/prototype/Settings.dc.html. */
export const DEMO_STORAGE_INFO: StorageInfo = {
  rows: [
    { id: 'database', path: '~/dev-cockpit/data.db', size: '18 MB' },
    { id: 'logs', path: '~/dev-cockpit/logs/', size: '54 file' },
    { id: 'exports', path: '~/dev-cockpit/exports/', size: '6 file' },
    { id: 'workspace', path: 'E:/work/gameboard-api · E:/work/gameboard-web', size: '2 repo' },
  ],
  workspaceFolders: ['E:/work/'],
  logFolders: Object.fromEntries(
    LOG_CATEGORY_IDS.map((id) => [id, `~/dev-cockpit/logs/${LOG_FOLDER_NAMES[id]}/`]),
  ) as Record<LogCategoryId, string>,
  inbox: '~/dev-cockpit/logs/inbox/',
};

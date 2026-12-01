import type { FolderListing } from '@dev-cockpit/shared';
import { FolderError } from '../../storage/folder-path.js';
import type { FolderBrowser } from './folders.service.js';

/** "Chọn thư mục" exactly as drawn in design/prototype/Settings.dc.html. */
export const DEMO_FOLDER_ROOTS = ['~/', 'C:/', 'E:/'];
export const DEMO_FOLDERS: Record<string, string[]> = {
  '~/': ['.claude', 'dev-cockpit', 'Documents', 'Downloads'],
  '~/.claude/': ['plugins', 'projects'],
  '~/.claude/plugins/': ['aidd-game', 'aidd-platform'],
  '~/dev-cockpit/': ['exports', 'logs'],
  '~/dev-cockpit/logs/': ['1on1', 'agent', 'grade', 'inbox', 'meeting', 'note', 'plan', 'sharing', 'tool'],
  'C:/': ['Program Files', 'Users', 'Windows'],
  'E:/': ['work'],
  'E:/work/': ['gameboard-api', 'gameboard-web', 'platform-infra'],
};

const asFolder = (input: string): string => {
  const slashed = input.trim().replaceAll('\\', '/');
  return slashed.endsWith('/') ? slashed : `${slashed}/`;
};
const parentOf = (folder: string): string | null =>
  DEMO_FOLDER_ROOTS.includes(folder) ? null : folder.replace(/[^/]+\/$/, '');

/** Demo mode: the sample folders of the design; nothing is read from or written to disk. */
export class DemoFolderBrowser implements FolderBrowser {
  async roots(): Promise<string[]> {
    return DEMO_FOLDER_ROOTS;
  }

  async list(input?: string): Promise<FolderListing> {
    const folder = asFolder(input ?? '~/');
    const parent = parentOf(folder);
    const known =
      folder in DEMO_FOLDERS ||
      DEMO_FOLDER_ROOTS.includes(folder) ||
      (parent !== null && (DEMO_FOLDERS[parent] ?? []).includes(folder.slice(parent.length, -1)));
    if (!known) throw new FolderError('Không tìm thấy thư mục', 404);
    return {
      path: folder,
      parent,
      folders: (DEMO_FOLDERS[folder] ?? []).map((name) => ({ name, path: `${folder}${name}/` })),
    };
  }

  /** Like every other action of demo mode, creating a folder does nothing. */
  async create(parent: string): Promise<FolderListing> {
    return this.list(parent);
  }
}

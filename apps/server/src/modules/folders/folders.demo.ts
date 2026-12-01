import type { FolderListing } from '@dev-cockpit/shared';
import { FolderError } from '../../storage/folder-path.js';
import { isValidFolderName, type FolderBrowser } from './folders.service.js';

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

/**
 * Demo mode: the sample folders of the design; nothing is read from or written to disk. Folders made in
 * the picker live in memory only, as in the prototype, and last until the server stops.
 */
export class DemoFolderBrowser implements FolderBrowser {
  private readonly made = new Map<string, string[]>();

  private childrenOf(folder: string): string[] {
    return [...(DEMO_FOLDERS[folder] ?? []), ...(this.made.get(folder) ?? [])];
  }

  async roots(): Promise<string[]> {
    return DEMO_FOLDER_ROOTS;
  }

  async list(input?: string): Promise<FolderListing> {
    const folder = asFolder(input ?? '~/');
    const parent = parentOf(folder);
    const known =
      folder in DEMO_FOLDERS ||
      DEMO_FOLDER_ROOTS.includes(folder) ||
      (parent !== null && this.childrenOf(parent).includes(folder.slice(parent.length, -1)));
    if (!known) throw new FolderError('Không tìm thấy thư mục', 404);
    return {
      path: folder,
      parent,
      folders: this.childrenOf(folder).map((name) => ({ name, path: `${folder}${name}/` })),
    };
  }

  /** Adds the folder in memory and opens it, as "+ Tạo thư mục" does in the prototype. */
  async create(parentInput: string, name: string): Promise<FolderListing> {
    const parent = (await this.list(parentInput)).path;
    const trimmed = name.trim();
    if (!isValidFolderName(trimmed)) throw new FolderError('Tên thư mục không hợp lệ');
    if (!this.childrenOf(parent).includes(trimmed)) {
      this.made.set(parent, [...(this.made.get(parent) ?? []), trimmed]);
    }
    return this.list(`${parent}${trimmed}/`);
  }
}

import type { FolderListing, LogCategoryId, StorageInfo, StorageTarget } from '@dev-cockpit/shared';
import { ICONS as I } from '../../lib/icons';
import { folderTargetName, moduleAvatarStyle } from './settings.view';

export type FolderPickTarget = StorageTarget | 'team';

/** What the picker shows for a target, and where it opens. */
export interface FolderPick {
  name: string;
  note: string;
  /** Display path of the folder the data is in now; null opens the home folder. */
  start: string | null;
}

export interface FolderPickerState {
  listing: FolderListing | null;
  roots: string[];
  loading: boolean;
  submitting: boolean;
  error: string | null;
  draft: string;
  newName: string;
}

export interface FolderPickerActions {
  open(path: string): void;
  setDraft(draft: string): void;
  openDraft(): void;
  up(): void;
  setNewName(name: string): void;
  create(): void;
  choose(): void;
  close(): void;
}

const MOVE_NOTE = 'File trong thư mục cũ được chuyển sang đây, không ghi đè file đã có.';
export const PLUGINS_FOLDER = '~/.claude/plugins/';

export function folderPickOf(target: FolderPickTarget, storage: StorageInfo): FolderPick {
  if (target === 'team') {
    return {
      name: 'Plugin AIDD của team',
      note: 'Chọn thư mục gốc của plugin, nơi có thư mục agents/.',
      start: PLUGINS_FOLDER,
    };
  }
  const rowPath = (id: string): string => storage.rows.find((row) => row.id === id)?.path ?? '';
  const name = folderTargetName(target);
  if (target === 'database') {
    const file = rowPath('database');
    return {
      name,
      note: 'File data.db được chép sang thư mục này và dùng tiếp ngay.',
      start: file.slice(0, file.lastIndexOf('/') + 1) || null,
    };
  }
  if (target === 'workspace') {
    return {
      name,
      note: 'Dashboard đọc các repo trong thư mục này, hoặc chính thư mục nếu nó là một repo.',
      start: rowPath('workspace').split(' · ')[0] || null,
    };
  }
  if (target === 'logs' || target === 'exports')
    return { name, note: MOVE_NOTE, start: rowPath(target) || null };
  return {
    name,
    note: MOVE_NOTE,
    start: storage.logFolders[target.slice('log:'.length) as LogCategoryId] ?? null,
  };
}

const UP =
  'display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;flex-shrink:0;box-sizing:border-box;border-radius:8px;background:#262B36;border:1px solid #343A47;color:#E7E9EE;cursor:pointer';
const ROOT_BTN =
  'min-height:32px;padding:0 12px;border-radius:8px;font:inherit;font-family:JetBrains Mono,monospace;font-size:12px;font-weight:600;cursor:pointer;';
const ROOT_ON = 'background:rgba(91,155,255,0.16);color:#7FB2FF;border:1px solid rgba(91,155,255,0.45)';
const ROOT_OFF = 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A';
const CREATE =
  'height:40px;padding:0 12px;border-radius:9px;background:transparent;border:1px dashed #4A5160;color:#C9CED8;font:inherit;font-size:12px;cursor:pointer';
const CHOOSE =
  'display:inline-flex;align-items:center;min-height:40px;padding:0 20px;border-radius:8px;border:none;background:#5B9BFF;color:#0E1014;font:inherit;font-size:13px;font-weight:800;cursor:pointer';
const DIM = ';opacity:0.5;cursor:default';

/** "Chọn thư mục", ported from the `pk` block of renderVals() in design/prototype/Settings.dc.html. */
export function buildFolderPickerView(
  pick: FolderPick,
  state: FolderPickerState,
  actions: FolderPickerActions,
) {
  const { listing } = state;
  const busy = state.loading || state.submitting;
  const path = listing?.path ?? '';
  const canUp = !busy && Boolean(listing?.parent);
  const canCreate = !busy && listing !== null && state.newName.trim() !== '';
  const canChoose = !busy && listing !== null;
  return {
    name: pick.name,
    note: pick.note,
    icon: I.folder,
    avatarStyle: moduleAvatarStyle('#F2B33D'),
    path,
    draft: state.draft,
    busy,
    submitting: state.submitting,
    setDraft: actions.setDraft,
    openDraft: actions.openDraft,
    canUp,
    up: actions.up,
    upStyle: UP + (canUp ? '' : DIM),
    roots: state.roots.map((root) => {
      const pressed = path.startsWith(root);
      return {
        label: root,
        pressed,
        open: () => actions.open(root),
        style: ROOT_BTN + (pressed ? ROOT_ON : ROOT_OFF),
      };
    }),
    // While a folder is being read, the old list is hidden so nothing stale can be clicked.
    folders: state.loading
      ? []
      : (listing?.folders ?? []).map((folder) => ({
          name: folder.name,
          open: () => actions.open(folder.path),
        })),
    loading: state.loading,
    empty: !state.loading && listing !== null && listing.folders.length === 0,
    newName: state.newName,
    setNewName: actions.setNewName,
    canCreate,
    create: actions.create,
    createStyle: CREATE + (canCreate ? '' : DIM),
    hasError: state.error !== null,
    error: state.error ?? '',
    canChoose,
    choose: actions.choose,
    chooseLabel: state.submitting ? 'Đang lưu…' : 'Chọn thư mục này',
    chooseStyle: CHOOSE + (canChoose ? '' : DIM),
    close: actions.close,
  };
}

export type FolderPickerView = ReturnType<typeof buildFolderPickerView>;

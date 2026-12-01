import type { FolderListing, StorageInfo } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFolderPickerView,
  folderPickOf,
  type FolderPick,
  type FolderPickerActions,
  type FolderPickerState,
} from './folder-picker.view';

const storage: StorageInfo = {
  rows: [
    { id: 'database', path: '~/dev-cockpit/data.db', size: '18 MB' },
    { id: 'logs', path: '~/dev-cockpit/logs/', size: '54 file' },
    { id: 'exports', path: '~/dev-cockpit/exports/', size: '6 file' },
    { id: 'workspace', path: 'E:/work/api · E:/work/web', size: '2 repo' },
  ],
  logFolders: {
    meeting: '~/dev-cockpit/logs/meeting/',
    sharing: '~/dev-cockpit/logs/sharing/',
    oneonone: '~/dev-cockpit/logs/1on1/',
    plan: '~/dev-cockpit/logs/plan/',
    note: '~/dev-cockpit/logs/note/',
    agent: '~/dev-cockpit/logs/agent/',
    tool: '~/dev-cockpit/logs/tool/',
    grade: '~/dev-cockpit/logs/grade/',
  },
  inbox: '~/dev-cockpit/logs/inbox/',
};

const listing: FolderListing = {
  path: '~/dev-cockpit/',
  parent: '~/',
  folders: [{ name: 'logs', path: '~/dev-cockpit/logs/' }],
};

const pick: FolderPick = { name: 'Thư mục logs', note: 'n', start: '~/dev-cockpit/logs/' };

function stateOf(change: Partial<FolderPickerState> = {}): FolderPickerState {
  return {
    listing,
    roots: ['~/', 'C:/'],
    loading: false,
    submitting: false,
    error: null,
    draft: '~/dev-cockpit/',
    newName: '',
    ...change,
  };
}

function actionsOf(): FolderPickerActions {
  return {
    open: vi.fn(),
    setDraft: vi.fn(),
    openDraft: vi.fn(),
    up: vi.fn(),
    setNewName: vi.fn(),
    create: vi.fn(),
    choose: vi.fn(),
    close: vi.fn(),
  };
}

describe('folderPickOf', () => {
  it('names each target and opens where its data is now', () => {
    const of = (target: Parameters<typeof folderPickOf>[0], info = storage) => folderPickOf(target, info);
    expect(of('database')).toMatchObject({ name: 'Cơ sở dữ liệu', start: '~/dev-cockpit/' });
    expect(of('logs')).toMatchObject({ name: 'Thư mục logs', start: '~/dev-cockpit/logs/' });
    expect(of('workspace')).toMatchObject({ name: 'Workspace AIDD', start: 'E:/work/api' });
    const empty: StorageInfo = {
      ...storage,
      rows: storage.rows.map((row) => (row.id === 'workspace' ? { ...row, path: '' } : row)),
    };
    expect(of('workspace', empty).start).toBeNull();
    expect(of('log:oneonone')).toMatchObject({ name: 'Log 1on1', start: '~/dev-cockpit/logs/1on1/' });
    expect(of('team')).toMatchObject({ name: 'Plugin AIDD của team', start: '~/.claude/plugins/' });
  });
});

describe('buildFolderPickerView', () => {
  it('lists the subfolders and marks the root of the open folder', () => {
    const actions = actionsOf();
    const v = buildFolderPickerView(pick, stateOf(), actions);
    expect(v.roots.map((root) => root.pressed)).toEqual([true, false]);
    expect(v.folders.map((folder) => folder.name)).toEqual(['logs']);
    v.folders[0]?.open();
    expect(actions.open).toHaveBeenCalledWith('~/dev-cockpit/logs/');
    expect(v.path).toBe('~/dev-cockpit/');
  });

  it('locks navigation while reading and choosing while saving', () => {
    const reading = buildFolderPickerView(pick, stateOf({ loading: true, newName: 'x' }), actionsOf());
    expect([reading.canUp, reading.canChoose, reading.canCreate]).toEqual([false, false, false]);
    expect(reading.folders).toEqual([]);
    expect(reading.upStyle).toContain('opacity:0.5');

    const saving = buildFolderPickerView(pick, stateOf({ submitting: true }), actionsOf());
    expect(saving.chooseLabel).toBe('Đang lưu…');
    expect(saving.canChoose).toBe(false);

    const top = buildFolderPickerView(pick, stateOf({ listing: { ...listing, parent: null } }), actionsOf());
    expect(top.canUp).toBe(false);

    const blank = buildFolderPickerView(pick, stateOf({ newName: '  ' }), actionsOf());
    expect(blank.canCreate).toBe(false);
    expect(buildFolderPickerView(pick, stateOf({ newName: 'x' }), actionsOf()).canCreate).toBe(true);
  });

  it('shows "Không có thư mục con" only for a read, empty folder', () => {
    const none = { ...listing, folders: [] };
    expect(buildFolderPickerView(pick, stateOf({ listing: none }), actionsOf()).empty).toBe(true);
    expect(buildFolderPickerView(pick, stateOf({ listing: none, loading: true }), actionsOf()).empty).toBe(
      false,
    );
    expect(buildFolderPickerView(pick, stateOf({ listing: null }), actionsOf()).empty).toBe(false);
    expect(buildFolderPickerView(pick, stateOf(), actionsOf()).empty).toBe(false);
  });
});

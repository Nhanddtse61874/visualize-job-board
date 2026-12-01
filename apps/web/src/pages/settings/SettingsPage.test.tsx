import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FolderListing, StorageInfo } from '@dev-cockpit/shared';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { stubApi } from '../../test/api-stub';
import { SettingsPage } from './SettingsPage';

beforeEach(() =>
  stubApi({
    '/api/grade/criteria-file': {
      path: '~/dev-cockpit/grade-criteria.json',
      levels: ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'],
      isSample: true,
    },
  }),
);

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
  );
}

describe('module settings popup', () => {
  it('opens from the card and shows the settings of that module only', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Cài đặt Grade roles' }));

    const dialog = screen.getByRole('dialog', { name: 'Grade roles' });
    expect(within(dialog).getByText('Agent Supervisor')).toBeInTheDocument();
    expect(within(dialog).getByText('~/dev-cockpit/grade-criteria.json')).toBeInTheDocument();
    expect(within(dialog).getByText('Đang dùng nội dung mẫu')).toBeInTheDocument();
    expect(within(dialog).queryByText('Agent Planner')).not.toBeInTheDocument();
  });

  it('closes with "Xong", the close button and Esc, giving focus back to the opener', async () => {
    const user = userEvent.setup();
    renderPage();
    const opener = await screen.findByRole('button', { name: 'Cài đặt Lịch họp' });

    for (const close of [
      () => user.click(screen.getByRole('button', { name: 'Xong' })),
      () => user.click(screen.getByRole('button', { name: 'Đóng' })),
      () => user.keyboard('{Escape}'),
    ]) {
      await user.click(opener);
      expect(screen.getByRole('dialog', { name: 'Lịch họp' })).toBeInTheDocument();
      await close();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    }
  });
});

const STORAGE: StorageInfo = {
  rows: [
    { id: 'database', path: '~/dev-cockpit/data.db', size: '18 MB' },
    { id: 'logs', path: '~/dev-cockpit/logs/', size: '54 file' },
    { id: 'exports', path: '~/dev-cockpit/exports/', size: '6 file' },
    { id: 'workspace', path: 'E:/work/api', size: '1 repo' },
  ],
  workspaceFolders: ['E:/work/'],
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

const folder = (path: string, parent: string): FolderListing => ({ path, parent, folders: [] });

describe('folder picker', () => {
  it('"Đổi thư mục" and "+ Thêm team" open the folder picker over the page', async () => {
    stubApi({
      '/api/grade/criteria-file': {
        path: '~/dev-cockpit/grade-criteria.json',
        levels: ['PE2'],
        isSample: true,
      },
      '/api/storage': STORAGE,
      '/api/folders/roots': ['~/'],
      '/api/folders?path=~%2Fdev-cockpit%2Flogs%2F': folder('~/dev-cockpit/logs/', '~/dev-cockpit/'),
      '/api/folders?path=~%2F.claude%2Fplugins%2F': folder('~/.claude/plugins/', '~/.claude/'),
    });
    const user = userEvent.setup();
    renderPage();

    const region = await screen.findByRole('region', { name: 'Lưu trữ local' });
    const change = within(region).getAllByRole('button', { name: 'Đổi thư mục' })[1]!;
    await user.click(change);
    expect(await screen.findByRole('dialog', { name: 'Thư mục logs' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(change).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Cài đặt Agent & phase' }));
    await user.click(screen.getByRole('button', { name: '+ Thêm team' }));
    expect(await screen.findByRole('dialog', { name: 'Plugin AIDD của team' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Agent & phase' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Plugin AIDD của team' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Agent & phase' })).toBeInTheDocument();
  });
});

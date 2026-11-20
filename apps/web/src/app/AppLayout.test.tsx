import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_SETTINGS } from '@dev-cockpit/shared';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AppLayout } from './AppLayout';

const RESPONSES: Record<string, unknown> = {
  '/api/settings': DEFAULT_SETTINGS,
  '/api/storage': { rows: [], logFolders: {}, inbox: '' },
  '/api/health': { status: 'ok', version: 'test', demo: false, address: '127.0.0.1:4000', now: null },
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(RESPONSES[url] ?? []), { status: 200 })),
  );
});

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const mainNav = () => screen.getByRole('navigation', { name: 'Điều hướng chính' });

describe('main navigation', () => {
  it('lists the seven entries in the order of the design', () => {
    renderApp();
    const links = within(mainNav()).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Tổng quan',
      'Agent & phase',
      'Việc cá nhân',
      'Grade roles',
      'Jira',
      'Lịch họp',
      'Module & cài đặt',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/agents',
      '/tasks',
      '/grade',
      '/#jira-title',
      '/meetings',
      '/settings',
    ]);
  });

  it('marks only the current page, with the highlighted background', () => {
    renderApp('/settings');
    const current = within(mainNav())
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.textContent)).toEqual(['Module & cài đặt']);
    expect(current[0]).toHaveStyle({ background: '#1E2330' });
  });

  it('never marks Jira as current, even on Overview', () => {
    renderApp('/');
    expect(within(mainNav()).getByRole('link', { name: 'Jira' })).not.toHaveAttribute('aria-current');
    expect(within(mainNav()).getByRole('link', { name: 'Tổng quan' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('navigates to each page', async () => {
    const user = userEvent.setup();
    renderApp();
    const pages: [string, string][] = [
      ['Agent & phase', 'Agent & phase'],
      ['Việc cá nhân', 'Việc cá nhân & Plan'],
      ['Grade roles', 'Grade roles'],
      ['Lịch họp', 'Lịch họp'],
      ['Module & cài đặt', 'Module & cài đặt'],
      ['Tổng quan', 'Tổng quan hôm nay'],
    ];
    for (const [link, heading] of pages) {
      await user.click(within(mainNav()).getByRole('link', { name: link }));
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(heading);
    }
  });

  it('shows the running phase count only when it is known', () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppLayout />
      </MemoryRouter>,
    );
    expect(within(mainNav()).getByRole('link', { name: 'Agent & phase' })).toHaveTextContent(
      /^Agent & phase$/,
    );
    unmount();

    render(
      <MemoryRouter>
        <AppLayout runningCount={3} />
      </MemoryRouter>,
    );
    expect(within(mainNav()).getByRole('link', { name: /Agent & phase/ })).toHaveTextContent(
      'Agent & phase3',
    );
  });
});

describe('sync footer', () => {
  it('shows data sources on Overview only', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              {
                id: 'jira',
                label: 'Jira',
                lastSyncAt: new Date(Date.now() - 120_000).toISOString(),
                realtime: false,
              },
              { id: 'hooks', label: 'Claude hooks', lastSyncAt: null, realtime: true },
              { id: 'cal', label: 'Teams', lastSyncAt: null, realtime: false },
            ]),
            { status: 200 },
          ),
      ),
    );
    const { unmount } = renderApp('/');
    expect(await screen.findByText('Jira · 2 phút trước')).toBeInTheDocument();
    expect(screen.getByText('Claude hooks · realtime')).toBeInTheDocument();
    expect(screen.getByText('Teams · chưa đồng bộ')).toBeInTheDocument();
    unmount();

    renderApp('/settings');
    await Promise.resolve();
    expect(screen.queryByText(/Claude hooks/)).not.toBeInTheDocument();
  });
});

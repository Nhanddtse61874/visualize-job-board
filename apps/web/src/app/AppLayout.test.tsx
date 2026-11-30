import { DEFAULT_SETTINGS, type ModuleId } from '@dev-cockpit/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../test/api-stub';
import { App } from './App';
import { AppLayout } from './AppLayout';

beforeEach(() => stubApi());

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
    expect(current[0]?.getAttribute('style')).toContain('#1E2330');
  });

  it('marks Overview on Overview, and Jira instead once the Jira section was chosen', async () => {
    // jsdom has no layout, so no scrollIntoView.
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const user = userEvent.setup();
    renderApp('/');
    const jira = () => within(mainNav()).getByRole('link', { name: 'Jira' });
    const overview = () => within(mainNav()).getByRole('link', { name: 'Tổng quan' });
    expect(jira()).not.toHaveAttribute('aria-current');
    expect(overview()).toHaveAttribute('aria-current', 'page');

    await user.click(jira());
    expect(jira()).toHaveAttribute('aria-current', 'location');
    expect(jira().getAttribute('style')).toContain('#1E2330');
    expect(overview()).not.toHaveAttribute('aria-current');

    await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalled());

    await user.click(overview());
    expect(overview()).toHaveAttribute('aria-current', 'page');
    expect(jira()).not.toHaveAttribute('aria-current');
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

describe('switched-off modules', () => {
  const withModulesOff = (...ids: ModuleId[]) =>
    stubApi({
      '/api/settings': {
        ...DEFAULT_SETTINGS,
        modules: { ...DEFAULT_SETTINGS.modules, ...Object.fromEntries(ids.map((id) => [id, false])) },
      },
    });

  it('hides their menu entries and says which modules are off', async () => {
    withModulesOff('grade', 'meetings');
    renderApp('/settings');
    expect(
      await screen.findByText('2 module đang tắt: Grade roles, Lịch họp. Bật lại ở Module & cài đặt.'),
    ).toBeInTheDocument();
    const links = within(mainNav()).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Tổng quan',
      'Agent & phase',
      'Việc cá nhân',
      'Jira',
      'Module & cài đặt',
    ]);
  });

  it('shows no note while every module is on', async () => {
    renderApp('/settings');
    await screen.findByRole('heading', { level: 1, name: 'Module & cài đặt' });
    expect(screen.queryByText(/module đang tắt/)).not.toBeInTheDocument();
  });

  it('sends the address of a switched-off module to Overview', async () => {
    withModulesOff('grade');
    renderApp('/grade');
    expect(await screen.findByRole('heading', { level: 1, name: /Tổng quan hôm nay/ })).toBeInTheDocument();
  });
});

describe('theme', () => {
  it('applies the chosen theme to the whole page', async () => {
    stubApi({ '/api/settings': { ...DEFAULT_SETTINGS, appearance: { theme: 'chibi' } } });
    renderApp('/settings');
    await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('chibi'));
    expect(within(mainNav()).getByRole('button', { name: 'Chibi' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves the choice made in the menu', async () => {
    const user = userEvent.setup();
    renderApp('/settings');
    const group = within(mainNav()).getByRole('group', { name: 'Giao diện' });
    expect(within(group).getByRole('button', { name: 'Mặc định' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(group).getByRole('button', { name: 'Chibi' }));
    const patch = vi
      .mocked(fetch)
      .mock.calls.find(([url, init]) => url === '/api/settings' && init?.method === 'PATCH');
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ appearance: { theme: 'chibi' } });
  });
});

describe('sync footer', () => {
  it('shows data sources on Overview only', async () => {
    stubApi({
      '/api/sync-status': [
        {
          id: 'jira',
          label: 'Jira',
          lastSyncAt: new Date(Date.now() - 120_000).toISOString(),
          realtime: false,
        },
        { id: 'hooks', label: 'Claude hooks', lastSyncAt: null, realtime: true },
        { id: 'cal', label: 'Teams', lastSyncAt: null, realtime: false },
      ],
    });
    const { unmount } = renderApp('/');
    expect(
      await screen.findByRole('button', { name: 'Jira · 2 phút trước · Đồng bộ ngay' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Claude hooks · realtime')).toBeInTheDocument();
    expect(screen.getByText('Teams · chưa đồng bộ')).toBeInTheDocument();
    unmount();

    renderApp('/settings');
    await Promise.resolve();
    expect(screen.queryByText(/Claude hooks/)).not.toBeInTheDocument();
  });

  it('reads Jira again when its line is clicked ("Đồng bộ ngay")', async () => {
    stubApi({
      '/api/sync-status': [{ id: 'jira', label: 'Jira', lastSyncAt: null, realtime: false }],
    });
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Jira · chưa đồng bộ · Đồng bộ ngay' }));
    const calls = vi.mocked(fetch).mock.calls.map(([url, init]) => [url, init?.method ?? 'GET']);
    expect(calls).toContainEqual(['/api/jira/refresh', 'POST']);
  });
});

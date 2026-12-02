import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FolderListing, StorageInfo } from '@dev-cockpit/shared';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { realtime } from '../../lib/realtime';
import { EMPTY_GRADE, stubApi } from '../../test/api-stub';
import { SettingsPage } from './SettingsPage';

const GRADE = {
  ...EMPTY_GRADE,
  criteria: { ...EMPTY_GRADE.criteria, levels: ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'] },
};

beforeEach(() => stubApi({ '/api/grade': GRADE }));

function renderPage(entry = '/settings') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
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
    expect(within(dialog).getByText('Bộ tiêu chí')).toBeInTheDocument();
    expect(within(dialog).getByText('Đang dùng nội dung mẫu')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tên bậc 1')).toHaveValue('PE1+');
    expect(within(dialog).getByText('Template báo cáo')).toBeInTheDocument();
    expect(within(dialog).getByText('Chưa có template')).toBeInTheDocument();
    expect(within(dialog).queryByText('~/dev-cockpit/grade-criteria.json')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Agent Planner')).not.toBeInTheDocument();
  });

  it('opens the popup named in ?open=', async () => {
    renderPage('/settings?open=grade');
    expect(await screen.findByRole('dialog', { name: 'Grade roles' })).toBeInTheDocument();
  });

  it('ignores an ?open= that names no module', async () => {
    renderPage('/settings?open=nope');
    await screen.findByRole('button', { name: 'Cài đặt Grade roles' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

describe('saving the criteria is refused', () => {
  const topic = (id: string, req: string[]) => ({ id, name: `Topic ${id}`, desc: '', req: { PE2: req } });
  const tab = (name: string, topics: ReturnType<typeof topic>[]) => ({
    name,
    levels: ['PE2'],
    principle: '',
    topics,
  });
  const gradeState = (usage: { reqKeys: string[]; topicIds: string[] }, rev = 0) => ({
    ...EMPTY_GRADE,
    criteria: {
      levels: ['PE2'],
      tracks: ['Dev'],
      tabs: {
        org: tab('Org', [topic('o1', ['x']), topic('o2', ['y'])]),
        prod: tab('Prod', [topic('p1', ['z'])]),
      },
    },
    criteriaUsage: usage,
    criteriaRev: rev,
    members: [],
  });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  /** The page with a server that answers the first save with `refusal`, and then reads as `after`. */
  async function refusedSave(
    refusal: { code: string; message: string },
    after: ReturnType<typeof gradeState>,
  ) {
    stubApi({ '/api/grade': gradeState({ reqKeys: [], topicIds: [] }) });
    const base = globalThis.fetch;
    const puts: { accepted: { requirements: string[]; topics: string[] } }[] = [];
    let readsAfterRefusal: ((state: unknown) => void) | null = null;
    let refused = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/grade/criteria' && init?.method === 'PUT') {
          puts.push(JSON.parse(String(init.body)) as (typeof puts)[number]);
          if (!refused) {
            refused = true;
            return json(409, { error: refusal });
          }
          return json(200, after);
        }
        if (url === '/api/grade' && refused)
          return new Promise<Response>((resolve) => {
            readsAfterRefusal = (state) => resolve(json(200, state));
          });
        return base(url, init);
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Cài đặt Grade roles' }));
    const dialog = screen.getByRole('dialog', { name: 'Grade roles' });
    await user.click(within(dialog).getByRole('button', { name: 'Sửa topic Topic o2' }));
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ yêu cầu 1 · PE2 · Topic o2' }));
    const save = within(dialog).getByRole('button', { name: 'Lưu bộ tiêu chí' });
    expect(save).toHaveAttribute('aria-disabled', 'false');
    await user.click(save);
    return { user, dialog, save, puts, finishRead: (state: unknown) => readsAfterRefusal?.(state) };
  }

  it('shows the new list after "loss changed" and saves only that list, once it is on screen', async () => {
    const changed = { reqKeys: ['o2|PE2|0'], topicIds: [] };
    const { user, dialog, save, puts, finishRead } = await refusedSave(
      { code: 'criteria_loss_changed', message: 'Dữ liệu sẽ bị bỏ khác với cảnh báo bạn đã xem' },
      gradeState(changed),
    );
    // The data is being read again: the error shows, the old list (none) is still there, saving waits.
    expect(await within(dialog).findByText(/Dữ liệu sẽ bị bỏ khác với cảnh báo/)).toBeInTheDocument();
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await user.click(save);
    expect(puts).toHaveLength(1);

    finishRead(gradeState(changed));
    expect(await within(dialog).findByText(/Lưu sẽ bỏ 1 yêu cầu có kết quả/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Dữ liệu sẽ bị bỏ khác với cảnh báo/)).toBeInTheDocument();
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'false'));
    await user.click(save);
    await waitFor(() => expect(puts).toHaveLength(2));
    expect(puts[1]?.accepted).toEqual({ requirements: ['o2|PE2|0'], topics: [] });
  });

  it('keeps the draft after "criteria changed" and drops it only on "Tải lại bộ tiêu chí"', async () => {
    const { user, dialog, save, puts } = await refusedSave(
      { code: 'criteria_changed', message: 'Bộ tiêu chí vừa được sửa ở nơi khác — tải lại rồi sửa tiếp' },
      gradeState({ reqKeys: [], topicIds: [] }, 1),
    );
    expect(await within(dialog).findByText(/vừa được sửa ở nơi khác/)).toBeInTheDocument();
    expect(save).toHaveAttribute('aria-disabled', 'true');
    // The edit is still there, and no automatic reload took it away.
    expect(within(dialog).getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    await user.click(save);
    expect(puts).toHaveLength(1);

    await user.click(within(dialog).getByRole('button', { name: 'Tải lại bộ tiêu chí' }));
    expect(await within(dialog).findByText('Chưa có thay đổi')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tải lại bộ tiêu chí' })).not.toBeInTheDocument();
  });
});

describe('saving the criteria', () => {
  it('does not call the draft out of date for the event its own save causes', async () => {
    const topic = (id: string, req: string[]) => ({ id, name: `Topic ${id}`, desc: '', req: { PE2: req } });
    const tab = (name: string, topics: ReturnType<typeof topic>[]) => ({
      name,
      levels: ['PE2'],
      principle: '',
      topics,
    });
    const criteria = (second: string[]) => ({
      levels: ['PE2'],
      tracks: ['Dev'],
      tabs: {
        org: tab('Org', [topic('o1', ['x']), topic('o2', second)]),
        prod: tab('Prod', [topic('p1', ['z'])]),
      },
    });
    const state = (second: string[], rev: number) => ({
      ...EMPTY_GRADE,
      criteria: criteria(second),
      criteriaRev: rev,
      rev: rev + 1,
      members: [],
    });
    stubApi({ '/api/grade': state(['y'], 0) });
    const base = globalThis.fetch;
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) =>
        url === '/api/grade/criteria' && init?.method === 'PUT'
          ? new Promise<Response>((resolve) => {
              finish = resolve;
            })
          : base(url, init),
      ),
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Cài đặt Grade roles' }));
    const dialog = screen.getByRole('dialog', { name: 'Grade roles' });
    await user.click(within(dialog).getByRole('button', { name: 'Sửa topic Topic o2' }));
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ yêu cầu 1 · PE2 · Topic o2' }));
    await user.click(within(dialog).getByRole('button', { name: 'Lưu bộ tiêu chí' }));

    // The server announces the new criteria before it answers the request that made them.
    const handlers = (realtime as unknown as { handlers: Set<(event: unknown) => void> }).handlers;
    act(() => {
      for (const handler of [...handlers])
        handler({ type: 'grade.changed', payload: state([], 1), at: 'now' });
    });
    expect(within(dialog).queryByText(/vừa được sửa ở nơi khác/)).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Tải lại bộ tiêu chí' })).not.toBeInTheDocument();

    await act(async () => finish(new Response(JSON.stringify(state([], 1)), { status: 200 })));
    expect(await within(dialog).findByText('Chưa có thay đổi')).toBeInTheDocument();
    expect(within(dialog).queryByText(/vừa được sửa ở nơi khác/)).not.toBeInTheDocument();
  });
});

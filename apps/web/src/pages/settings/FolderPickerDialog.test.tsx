import type { FolderListing } from '@dev-cockpit/shared';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api';
import { FolderPickerDialog } from './FolderPickerDialog';
import type { FolderPick } from './folder-picker.view';

type Answer = unknown;
let answers: Record<string, Answer> = {};
let gates: Record<string, Promise<void>> = {};
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  answers = {};
  gates = {};
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const answer = answers[key];
    await gates[key];
    if (answer === undefined) {
      return new Response(
        JSON.stringify({ error: { code: 'not_found', message: 'Không tìm thấy thư mục' } }),
        {
          status: 404,
        },
      );
    }
    if (answer instanceof Error) {
      return new Response(JSON.stringify({ error: { code: 'bad_request', message: answer.message } }), {
        status: 400,
      });
    }
    return new Response(JSON.stringify(answer), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

const listing = (path: string, parent: string | null, names: string[] = []): FolderListing => ({
  path,
  parent,
  folders: names.map((name) => ({ name, path: `${path}${name}/` })),
});

const logsPick: FolderPick = { name: 'Thư mục logs', note: 'note', start: '~/dev-cockpit/' };

function renderPicker(options: { pick?: FolderPick; onChoose?: (folder: string) => Promise<unknown> } = {}) {
  const onChoose = vi.fn(options.onChoose ?? (async () => undefined));
  const onClose = vi.fn();
  render(<FolderPickerDialog pick={options.pick ?? logsPick} onChoose={onChoose} onClose={onClose} />);
  return { onChoose, onClose };
}

describe('FolderPickerDialog', () => {
  it('opens at the start folder, goes into a subfolder and chooses it', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/', ['logs']);
    answers['GET /api/folders/roots'] = ['~/', 'C:/'];
    answers['GET /api/folders?path=~%2Fdev-cockpit%2Flogs%2F'] = listing(
      '~/dev-cockpit/logs/',
      '~/dev-cockpit/',
    );
    const user = userEvent.setup();
    const { onChoose, onClose } = renderPicker();

    expect(screen.getByRole('dialog', { name: 'Thư mục logs' })).toBeInTheDocument();
    const path = screen.getByRole('textbox', { name: 'Đường dẫn thư mục' });
    await waitFor(() => expect(path).toHaveValue('~/dev-cockpit/'));
    expect(await screen.findByRole('button', { name: '~/' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(await screen.findByRole('button', { name: 'logs' }));
    await waitFor(() => expect(path).toHaveValue('~/dev-cockpit/logs/'));
    expect(await screen.findByText('Không có thư mục con')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Chọn thư mục này' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onChoose).toHaveBeenCalledWith('~/dev-cockpit/logs/');
  });

  it('falls back to the home folder when the start folder is gone', async () => {
    answers['GET /api/folders'] = listing('~/', 'C:/Users/');
    answers['GET /api/folders/roots'] = ['~/'];
    renderPicker({ pick: { ...logsPick, start: '~/gone/' } });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Đường dẫn thư mục' })).toHaveValue('~/'));
  });

  it('opens a typed path and creates a folder in it', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/');
    answers['GET /api/folders/roots'] = ['~/'];
    answers['GET /api/folders?path=E%3A%5Cwork'] = listing('E:/work/', 'E:/');
    answers['POST /api/folders'] = listing('E:/work/new/', 'E:/work/');
    const user = userEvent.setup();
    renderPicker();
    const path = screen.getByRole('textbox', { name: 'Đường dẫn thư mục' });
    await waitFor(() => expect(path).toHaveValue('~/dev-cockpit/'));

    await user.clear(path);
    await user.type(path, 'E:\\work{Enter}');
    await waitFor(() => expect(path).toHaveValue('E:/work/'));

    const name = screen.getByRole('textbox', { name: 'Tên thư mục mới' });
    await user.type(name, 'new');
    await user.click(screen.getByRole('button', { name: '+ Tạo thư mục' }));
    await waitFor(() => expect(path).toHaveValue('E:/work/new/'));
    expect(name).toHaveValue('');
    const post = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === 'POST',
    );
    expect(JSON.parse((post?.[1] as RequestInit).body as string)).toEqual({
      parent: 'E:/work/',
      name: 'new',
    });
  });

  it('Enter in the new folder name creates once and not while a folder is loading', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/');
    answers['GET /api/folders/roots'] = ['~/'];
    answers['POST /api/folders'] = listing('~/dev-cockpit/new/', '~/dev-cockpit/');
    let release: () => void = () => undefined;
    gates['POST /api/folders'] = new Promise<void>((resolve) => {
      release = resolve;
    });
    const user = userEvent.setup();
    renderPicker();
    const path = screen.getByRole('textbox', { name: 'Đường dẫn thư mục' });
    await waitFor(() => expect(path).toHaveValue('~/dev-cockpit/'));
    const name = screen.getByRole('textbox', { name: 'Tên thư mục mới' });

    await user.type(name, 'new{Enter}{Enter}');
    const posts = (): number =>
      fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST').length;
    expect(posts()).toBe(1);
    release();
    await waitFor(() => expect(path).toHaveValue('~/dev-cockpit/new/'));
    expect(posts()).toBe(1);
  });

  it('shows the server refusal and stays open', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/');
    answers['GET /api/folders/roots'] = ['~/'];
    const refusal = 'Thư mục mới không được nằm trong thư mục cũ hoặc chứa thư mục cũ';
    const user = userEvent.setup();
    const { onClose } = renderPicker({
      onChoose: async () => Promise.reject(new ApiError(400, 'bad_request', refusal)),
    });
    const choose = await screen.findByRole('button', { name: 'Chọn thư mục này' });
    await waitFor(() => expect(choose).toBeEnabled());

    await user.click(choose);
    expect(await screen.findByRole('alert')).toHaveTextContent(refusal);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Chọn thư mục này' })).toBeEnabled();
  });

  it('saves only once and cannot be closed while saving', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/');
    answers['GET /api/folders/roots'] = ['~/'];
    let finish: () => void = () => undefined;
    const saving = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const user = userEvent.setup();
    const { onChoose, onClose } = renderPicker({ onChoose: () => saving });
    const choose = await screen.findByRole('button', { name: 'Chọn thư mục này' });
    await waitFor(() => expect(choose).toBeEnabled());

    await user.click(choose);
    const busy = await screen.findByRole('button', { name: 'Đang lưu…' });
    expect(busy).toBeDisabled();
    await user.click(busy);
    expect(onChoose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('Esc closes only the picker', async () => {
    answers['GET /api/folders?path=~%2Fdev-cockpit%2F'] = listing('~/dev-cockpit/', '~/');
    answers['GET /api/folders/roots'] = ['~/'];
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    try {
      const user = userEvent.setup();
      const { onClose } = renderPicker();
      await user.keyboard('{Escape}');
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(outer).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', outer);
    }
  });
});

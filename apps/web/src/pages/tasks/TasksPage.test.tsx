import { act, render, waitFor } from '@testing-library/react';
import type * as Realtime from '../../lib/realtime';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../../test/api-stub';
import { TasksPage } from './TasksPage';

const hook = vi.hoisted(() => ({ reconnect: (): void => undefined }));
vi.mock('../../lib/realtime', async (original) => ({
  ...(await original<typeof Realtime>()),
  useReconnect: (handler: () => void) => {
    hook.reconnect = handler;
  },
}));

const reads = (): number =>
  vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => url === '/api/tasks').length;

beforeEach(() => stubApi({ '/api/tasks': { rev: 1, groups: [] } }));

describe('TasksPage', () => {
  it('reads the board again when the realtime connection comes back (KAN-33)', async () => {
    render(
      <MemoryRouter>
        <TasksPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(reads()).toBe(1));
    // No reload by itself.
    await act(async () => undefined);
    expect(reads()).toBe(1);

    // An event was lost while the connection was down: the board is read once more.
    act(() => hook.reconnect());
    await waitFor(() => expect(reads()).toBe(2));
  });
});

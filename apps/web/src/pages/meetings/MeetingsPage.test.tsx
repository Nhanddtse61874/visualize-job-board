import { act, render, waitFor } from '@testing-library/react';
import type * as Realtime from '../../lib/realtime';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stubApi } from '../../test/api-stub';
import { MeetingsPage } from './MeetingsPage';

const hook = vi.hoisted(() => ({ reconnects: [] as (() => void)[] }));
vi.mock('../../lib/realtime', async (original) => ({
  ...(await original<typeof Realtime>()),
  useReconnect: (handler: () => void) => {
    hook.reconnects.push(handler);
  },
}));

const reads = (prefix: string): number =>
  vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).startsWith(prefix)).length;

beforeEach(() => {
  hook.reconnects.length = 0;
  stubApi();
});

describe('MeetingsPage', () => {
  it('reads the meetings again when the realtime connection comes back (KAN-33)', async () => {
    render(
      <MemoryRouter>
        <MeetingsPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(reads('/api/meetings?')).toBeGreaterThan(0));
    await act(async () => undefined);
    const before = reads('/api/meetings?');

    // Every loader of the screen registers its own reconnect handler: all of them read again.
    act(() => {
      for (const handler of [...hook.reconnects]) handler();
    });
    await waitFor(() => expect(reads('/api/meetings?')).toBeGreaterThan(before));
  });
});

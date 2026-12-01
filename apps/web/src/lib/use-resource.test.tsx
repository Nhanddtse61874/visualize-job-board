import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { useResource } from './use-resource';

const realtimeHolder = vi.hoisted(() => ({
  emit: ((): void => undefined) as (payload: unknown) => void,
  reconnect: ((): void => undefined) as () => void,
}));

vi.mock('./api', () => ({ api: { get: vi.fn() } }));
vi.mock('./realtime', () => ({
  useEvent: (_type: string, handler: (payload: unknown) => void) => {
    realtimeHolder.emit = handler;
  },
  useReconnect: (handler: () => void) => {
    realtimeHolder.reconnect = handler;
  },
}));

interface Pending {
  url: string;
  signal: AbortSignal | undefined;
  resolve: (value: unknown) => void;
}

const pending: Pending[] = [];

/** A server that does not care about abort: every request resolves when the test says so. */
beforeEach(() => {
  pending.length = 0;
  vi.mocked(api.get).mockImplementation(
    (url: string, signal?: AbortSignal) =>
      new Promise((resolve) => {
        pending.push({ url, signal, resolve: resolve as (value: unknown) => void });
      }),
  );
});

describe('useResource', () => {
  it('aborts the request of the old URL, and a late answer of it is never shown', async () => {
    const { result, rerender } = renderHook(({ url }) => useResource<string>(url), {
      initialProps: { url: '/a' },
    });
    rerender({ url: '/b' });

    expect(pending.map((entry) => entry.url)).toEqual(['/a', '/b']);
    expect(pending[0]?.signal?.aborted).toBe(true);
    expect(pending[1]?.signal?.aborted).toBe(false);

    await act(async () => {
      pending[1]?.resolve('new');
    });
    expect(result.current.data).toBe('new');
    // The old response arrives after the new one: it must not overwrite it.
    await act(async () => {
      pending[0]?.resolve('old');
    });
    expect(result.current.data).toBe('new');
  });

  it('shows nothing from a request that was aborted before it answered', async () => {
    const { result, rerender } = renderHook(({ url }) => useResource<string>(url), {
      initialProps: { url: '/a' },
    });
    rerender({ url: '/b' });
    await act(async () => {
      pending[0]?.resolve('old');
    });
    expect(result.current.data).toBeNull();
    await act(async () => {
      pending[1]?.resolve('new');
    });
    expect(result.current.data).toBe('new');
  });

  it('aborts the request in flight when reload starts another, and on unmount', async () => {
    const { result, unmount } = renderHook(() => useResource<string>('/a'));
    act(() => result.current.reload());
    expect(pending).toHaveLength(2);
    expect(pending[0]?.signal?.aborted).toBe(true);
    expect(pending[1]?.signal?.aborted).toBe(false);

    unmount();
    expect(pending[1]?.signal?.aborted).toBe(true);
  });

  it('keeps the payload of a realtime event when an older fetch answers afterwards', async () => {
    const { result } = renderHook(() => useResource('/a', 'settings.changed'));
    expect(pending).toHaveLength(1);

    act(() => realtimeHolder.emit('from the event'));
    expect(result.current.data).toBe('from the event' as never);
    expect(pending[0]?.signal?.aborted).toBe(true);

    await act(async () => {
      pending[0]?.resolve('older fetch');
    });
    expect(result.current.data).toBe('from the event' as never);
  });

  it('starts a fresh fetch when data is applied while one is in flight, and shows its answer', async () => {
    const { result } = renderHook(() => useResource<string>('/a'));
    act(() => result.current.setData('written'));
    // The fetch in flight may predate or follow the write: it is dropped and read again.
    expect(pending).toHaveLength(2);
    expect(pending[0]?.signal?.aborted).toBe(true);
    expect(pending[1]?.signal?.aborted).toBe(false);
    expect(result.current.data).toBe('written');

    await act(async () => {
      pending[0]?.resolve('older fetch');
    });
    expect(result.current.data).toBe('written');
    await act(async () => {
      pending[1]?.resolve('latest on the server');
    });
    expect(result.current.data).toBe('latest on the server');
  });

  it('makes no extra request when data is applied and nothing is in flight', async () => {
    const { result } = renderHook(() => useResource<string>('/a'));
    await act(async () => {
      pending[0]?.resolve('first');
    });
    act(() => result.current.setData('written'));
    expect(pending).toHaveLength(1);
    expect(result.current.data).toBe('written');
  });

  it('reads the resource again when the connection comes back, and shows the fresh data (KAN-33)', async () => {
    const { result } = renderHook(() => useResource<string>('/a'));
    await act(async () => {
      pending[0]?.resolve('before the drop');
    });
    expect(pending).toHaveLength(1);

    // An event was missed while the connection was down; the reconnect brings the data up to date.
    act(() => realtimeHolder.reconnect());
    expect(pending).toHaveLength(2);
    await act(async () => {
      pending[1]?.resolve('after the reconnect');
    });
    expect(result.current.data).toBe('after the reconnect');
  });

  it('drops the answer of a fetch that a reconnect replaced', async () => {
    const { result } = renderHook(() => useResource<string>('/a'));
    act(() => realtimeHolder.reconnect());
    expect(pending[0]?.signal?.aborted).toBe(true);
    await act(async () => {
      pending[0]?.resolve('stale');
      pending[1]?.resolve('fresh');
    });
    expect(result.current.data).toBe('fresh');
  });
});

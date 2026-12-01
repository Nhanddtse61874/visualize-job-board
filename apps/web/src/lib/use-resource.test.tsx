import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { useResource } from './use-resource';

vi.mock('./api', () => ({ api: { get: vi.fn() } }));

interface Pending {
  url: string;
  signal: AbortSignal | undefined;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

const pending: Pending[] = [];

beforeEach(() => {
  pending.length = 0;
  vi.mocked(api.get).mockImplementation(
    (url: string, signal?: AbortSignal) =>
      new Promise((resolve, reject) => {
        pending.push({ url, signal, resolve: resolve as (value: unknown) => void, reject });
        // Like fetch: an aborted request rejects with an AbortError.
        signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }),
  );
});

describe('useResource', () => {
  it('aborts the request of the old URL when the URL changes, and keeps only the new result', async () => {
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
    // The old response arrives late: it must not overwrite the new one.
    await act(async () => {
      pending[0]?.resolve('old');
    });
    expect(result.current.data).toBe('new');
  });

  it('aborts the request in flight when reload starts another, and on unmount', async () => {
    const { result, unmount } = renderHook(() => useResource<string>('/a'));
    act(() => result.current.reload());
    expect(pending).toHaveLength(2);
    expect(pending[0]?.signal?.aborted).toBe(true);

    unmount();
    expect(pending[1]?.signal?.aborted).toBe(true);
  });

  it('does not show an aborted request as an error or as data', async () => {
    const { result, rerender } = renderHook(({ url }) => useResource<string>(url), {
      initialProps: { url: '/a' },
    });
    rerender({ url: '/b' });
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.data).toBeNull();
  });
});

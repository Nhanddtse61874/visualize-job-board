import type { ServerEventPayloads, ServerEventType } from '@dev-cockpit/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useEvent, useReconnect } from './realtime';

export interface Resource<T> {
  /** null until the first response arrives. */
  data: T | null;
  /** Replaces the data locally, e.g. with the response of a write. */
  setData: (next: T) => void;
  reload: () => void;
}

/** Loads `url` once and keeps it current from the realtime event that carries the same payload. */
export function useResource<E extends ServerEventType>(
  url: string,
  event: E,
): Resource<ServerEventPayloads[E]>;
export function useResource<T>(url: string): Resource<T>;
export function useResource<T>(url: string, event?: ServerEventType): Resource<T> {
  const [data, setState] = useState<T | null>(null);
  const [version, setVersion] = useState(0);
  const loading = useRef<AbortController | null>(null);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  // Data that arrives from elsewhere (an event, a write) shows at once. A fetch still in flight started
  // before it or after it, and nobody can tell which: it is dropped and a fresh one starts, whose answer
  // is newer than both. With nothing in flight there is no extra request.
  const setData = useCallback(
    (next: T) => {
      setState(next);
      if (loading.current) {
        loading.current.abort();
        loading.current = null;
        reload();
      }
    },
    [reload],
  );

  useEffect(() => {
    // A new load, another URL or unmount aborts the request in flight; its result is never used.
    const controller = new AbortController();
    loading.current = controller;
    api
      .get<T>(url, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setState(next);
      })
      .catch(() => undefined) // an AbortError is expected here; other errors keep the data as it was
      .finally(() => {
        if (loading.current === controller) loading.current = null;
      });
    return () => controller.abort();
  }, [url, version]);

  // Events sent while the connection was down are lost: read the resource again once it is back.
  useReconnect(reload);

  // An event type that never fires keeps the hook order stable when no event is given.
  useEvent(event ?? 'settings.changed', (payload) => {
    if (event) setData(payload as T);
  });

  return { data, setData, reload };
}

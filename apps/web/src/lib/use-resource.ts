import type { ServerEventPayloads, ServerEventType } from '@dev-cockpit/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useEvent } from './realtime';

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
  const [data, setData] = useState<T | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get<T>(url)
      .then((next) => {
        if (active) setData(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [url, version]);

  // An event type that never fires keeps the hook order stable when no event is given.
  useEvent(event ?? 'settings.changed', (payload) => {
    if (event) setData(payload as T);
  });

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { data, setData, reload };
}

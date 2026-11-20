import type { ServerEvent, ServerEventPayloads, ServerEventType } from '@dev-cockpit/shared';
import { useEffect, useRef } from 'react';

type Handler = (event: ServerEvent) => void;

const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 5000;

export interface SocketLike {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  close(): void;
}

/** One WebSocket to the local server; reconnects on its own with a growing delay. */
export class RealtimeClient {
  private socket: SocketLike | null = null;
  private retryMs = RETRY_MIN_MS;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;
  private readonly handlers = new Set<Handler>();

  constructor(private readonly createSocket: () => SocketLike) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.open();
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.socket?.close();
    this.socket = null;
  }

  subscribe(handler: Handler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  private open(): void {
    const socket = this.createSocket();
    this.socket = socket;
    socket.onopen = () => {
      this.retryMs = RETRY_MIN_MS;
    };
    socket.onmessage = (message) => {
      let event: ServerEvent;
      try {
        event = JSON.parse(String(message.data)) as ServerEvent;
      } catch {
        return;
      }
      for (const handler of [...this.handlers]) handler(event);
    };
    socket.onclose = () => {
      if (this.stopped) return;
      this.retryTimer = setTimeout(() => this.open(), this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS);
    };
  }
}

export const realtime = new RealtimeClient(() => {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return new WebSocket(`${protocol}://${window.location.host}/ws`) as unknown as SocketLike;
});

/** Runs `handler` for every realtime event of the given type while the component is mounted. */
export function useEvent<T extends ServerEventType>(
  type: T,
  handler: (payload: ServerEventPayloads[T]) => void,
): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(
    () =>
      realtime.subscribe((event) => {
        if (event.type === type) latest.current(event.payload as ServerEventPayloads[T]);
      }),
    [type],
  );
}

import type { ServerEvent, ServerEventPayloads, ServerEventType } from '@dev-cockpit/shared';
import { useEffect, useRef } from 'react';

type Handler = (event: ServerEvent) => void;

const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 5000;
/** A connection must stay open this long before the retry delay goes back to the minimum. */
const STABLE_MS = 5000;
/** A reconnect is announced once the connection has been open this long; a burst of drops is one wait. */
const RECONNECT_DEBOUNCE_MS = 1000;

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
  private readonly reconnectHandlers = new Set<() => void>();
  private connectedBefore = false;
  private reconnectPending = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stableTimer: ReturnType<typeof setTimeout> | null = null;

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
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.stableTimer) clearTimeout(this.stableTimer);
    this.reconnectTimer = this.stableTimer = null;
    this.socket?.close();
    this.socket = null;
  }

  subscribe(handler: Handler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  /**
   * Runs `handler` each time the connection comes back after a drop, never on the first connect. Events
   * sent while it was down are gone, so whoever shows server data should read it again.
   */
  onReconnect(handler: () => void): () => void {
    this.reconnectHandlers.add(handler);
    return () => {
      this.reconnectHandlers.delete(handler);
    };
  }

  /** Tells the subscribers once for however many drops came before the connection settled. */
  private announceReconnect(): void {
    this.reconnectTimer = null;
    this.reconnectPending = false;
    for (const handler of [...this.reconnectHandlers]) handler();
  }

  private open(): void {
    const socket = this.createSocket();
    this.socket = socket;
    socket.onopen = () => {
      // A connection that drops again at once keeps the long delay: only a steady one earns the short one back.
      this.stableTimer = setTimeout(() => {
        this.retryMs = RETRY_MIN_MS;
      }, STABLE_MS);
      if (this.connectedBefore) this.reconnectPending = true;
      this.connectedBefore = true;
      if (this.reconnectPending) {
        if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.announceReconnect(), RECONNECT_DEBOUNCE_MS);
      }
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
      if (this.stableTimer) clearTimeout(this.stableTimer);
      this.stableTimer = null;
      if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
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

/** Runs `handler` when the connection comes back after a drop (not on the first connect), while mounted. */
export function useReconnect(handler: () => void): void {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => realtime.onReconnect(() => latest.current()), []);
}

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

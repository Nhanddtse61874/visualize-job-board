import type { ServerEvent, ServerEventPayloads, ServerEventType } from '@dev-cockpit/shared';

export type EventListener = (event: ServerEvent) => void;

/** In-process publish/subscribe. The WebSocket route forwards every event to connected clients. */
export class EventBus {
  private readonly listeners = new Set<EventListener>();

  publish<T extends ServerEventType>(type: T, payload: ServerEventPayloads[T]): void {
    const event = { type, payload, at: new Date().toISOString() } as ServerEvent;
    for (const listener of [...this.listeners]) listener(event);
  }

  /** Returns a function that removes the listener. */
  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

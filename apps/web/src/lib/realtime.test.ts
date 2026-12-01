import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RealtimeClient, type SocketLike } from './realtime';

function fakeSockets() {
  const sockets: SocketLike[] = [];
  const create = (): SocketLike => {
    const socket: SocketLike = { onopen: null, onmessage: null, onclose: null, close: vi.fn() };
    sockets.push(socket);
    return socket;
  };
  return { sockets, create };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('RealtimeClient', () => {
  it('tells subscribers when the connection comes back, but not on the first connect (KAN-33)', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    const back = vi.fn();
    client.onReconnect(back);
    client.start();
    sockets[0]?.onopen?.();
    expect(back).not.toHaveBeenCalled();

    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(500);
    // Still trying: nothing yet.
    expect(back).not.toHaveBeenCalled();
    sockets[1]?.onopen?.();
    expect(back).toHaveBeenCalledTimes(1);

    sockets[1]?.onclose?.();
    vi.advanceTimersByTime(500);
    sockets[2]?.onopen?.();
    expect(back).toHaveBeenCalledTimes(2);
  });

  it('stops telling an unsubscribed handler about reconnects', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    const back = vi.fn();
    const off = client.onReconnect(back);
    client.start();
    sockets[0]?.onopen?.();
    off();
    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(500);
    sockets[1]?.onopen?.();
    expect(back).not.toHaveBeenCalled();
  });

  it('delivers parsed events to subscribers and ignores malformed messages', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    const handler = vi.fn();
    client.subscribe(handler);
    client.start();

    sockets[0]?.onmessage?.({ data: 'not json' });
    sockets[0]?.onmessage?.({ data: JSON.stringify({ type: 'sync.changed', payload: [], at: 'now' }) });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ type: 'sync.changed', payload: [], at: 'now' });
  });

  it('reconnects after the connection closes, backing off up to 5 seconds', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    client.start();

    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);

    sockets[1]?.onclose?.();
    vi.advanceTimersByTime(999);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(3);

    for (let i = 2; i < 8; i++) {
      sockets[i]?.onclose?.();
      vi.advanceTimersByTime(5000);
    }
    expect(sockets).toHaveLength(9);
  });

  it('resets the delay once a connection opens', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    client.start();
    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(500);
    sockets[1]?.onclose?.();
    vi.advanceTimersByTime(1000);
    sockets[2]?.onopen?.();
    sockets[2]?.onclose?.();
    vi.advanceTimersByTime(500);
    expect(sockets).toHaveLength(4);
  });

  it('does not reconnect after stop', () => {
    const { sockets, create } = fakeSockets();
    const client = new RealtimeClient(create);
    client.start();
    client.stop();
    sockets[0]?.onclose?.();
    vi.advanceTimersByTime(10000);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.close).toHaveBeenCalled();
  });
});

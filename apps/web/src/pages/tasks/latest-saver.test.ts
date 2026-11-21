import { describe, expect, it, vi } from 'vitest';
import { LatestSaver } from './latest-saver';

/** A `send` whose requests finish only when the test says so. */
function manualSend() {
  const calls: { key: string; value: string; finish: (ok?: boolean) => void }[] = [];
  const send = (key: string, value: string) =>
    new Promise<void>((resolve, reject) => {
      calls.push({ key, value, finish: (ok = true) => (ok ? resolve() : reject(new Error('offline'))) });
    });
  return { calls, send };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LatestSaver', () => {
  it('sends one request at a time and only the newest waiting value', async () => {
    const { calls, send } = manualSend();
    const settled = vi.fn();
    const saver = new LatestSaver(send, settled);

    saver.push('t1', 'a');
    saver.push('t1', 'ab');
    saver.push('t1', 'abc');
    expect(calls.map((call) => call.value)).toEqual(['a']);

    calls[0]?.finish();
    await tick();
    expect(calls.map((call) => call.value)).toEqual(['a', 'abc']);
    expect(settled).not.toHaveBeenCalled();

    calls[1]?.finish();
    await tick();
    expect(settled).toHaveBeenCalledExactlyOnceWith('t1', 'abc');
  });

  it('keeps keys apart and carries on after a failed save', async () => {
    const { calls, send } = manualSend();
    const saver = new LatestSaver(send);
    saver.push('t1', 'one');
    saver.push('t2', 'two');
    expect(calls.map((call) => call.key)).toEqual(['t1', 't2']);

    calls[0]?.finish(false);
    await tick();
    saver.push('t1', 'again');
    expect(calls.map((call) => call.value)).toEqual(['one', 'two', 'again']);
  });

  it('drops a value that has not been sent yet', async () => {
    const { calls, send } = manualSend();
    const saver = new LatestSaver(send);
    saver.push('t1', 'a');
    saver.push('t1', 'b');
    saver.drop('t1');
    calls[0]?.finish();
    await tick();
    expect(calls).toHaveLength(1);
  });
});

/**
 * Saves the value being typed without a request per keystroke piling up: per key, one request is in
 * flight at a time and only the newest value waits behind it, so the last value always wins.
 */
export class LatestSaver<T> {
  private readonly waiting = new Map<string, T>();
  private readonly busy = new Set<string>();

  constructor(
    private readonly send: (key: string, value: T) => Promise<unknown>,
    /** Called after a save when nothing newer is waiting for the key. */
    private readonly settled?: (key: string, value: T) => void,
  ) {}

  push(key: string, value: T): void {
    this.waiting.set(key, value);
    if (!this.busy.has(key)) void this.drain(key);
  }

  /** Forgets a value that has not been sent yet, e.g. because what it belongs to is gone. */
  drop(key: string): void {
    this.waiting.delete(key);
  }

  private async drain(key: string): Promise<void> {
    this.busy.add(key);
    try {
      while (this.waiting.has(key)) {
        const value = this.waiting.get(key) as T;
        this.waiting.delete(key);
        try {
          await this.send(key, value);
        } catch {
          // A failed save is not retried; the next change sends the newest value again.
        }
        if (!this.waiting.has(key)) this.settled?.(key, value);
      }
    } finally {
      this.busy.delete(key);
    }
  }
}

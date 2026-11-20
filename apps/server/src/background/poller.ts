/**
 * Runs a task now and then every `intervalMs`, never overlapping with itself.
 * The task decides on its own whether its module is switched on.
 */
export class Poller {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(
    private readonly task: () => Promise<unknown>,
    private readonly intervalMs: number,
  ) {}

  start(): void {
    if (this.timer) return;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Runs the task once unless a run is still in progress. Failures are the task's own business. */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.task();
    } catch {
      // A failed poll is reported by the task through the integration registry; the next tick retries.
    } finally {
      this.running = false;
    }
  }
}

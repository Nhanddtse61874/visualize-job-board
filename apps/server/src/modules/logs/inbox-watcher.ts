import { mkdirSync, watch, type FSWatcher } from 'node:fs';

const DEBOUNCE_MS = 300;

/**
 * Watches the inbox folder so files the user drops in show up without a refresh.
 * `inboxDir` is read again on `restart()`, after the logs folder was relocated.
 */
export class InboxWatcher {
  private watcher: FSWatcher | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly inboxDir: () => string,
    private readonly onChange: () => void,
  ) {}

  start(): void {
    this.stop();
    const dir = this.inboxDir();
    try {
      mkdirSync(dir, { recursive: true });
      this.watcher = watch(dir, () => this.schedule());
      this.watcher.on('error', () => this.stop());
    } catch {
      // The folder is unavailable (e.g. a disconnected drive): the inbox simply is not live.
      this.watcher = null;
    }
  }

  restart(): void {
    this.start();
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.watcher?.close();
    this.watcher = null;
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.onChange();
    }, DEBOUNCE_MS);
  }
}

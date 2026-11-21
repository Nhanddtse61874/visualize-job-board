import { existsSync, watch, type FSWatcher } from 'node:fs';
import path from 'node:path';

const DEBOUNCE_MS = 400;

/**
 * Watches Claude's projects folder (`<claude home>/projects/**\/*.jsonl`) and reports each
 * transcript file once it has been quiet for a moment. Started by the background jobs only.
 */
export class TranscriptWatcher {
  private watcher: FSWatcher | null = null;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly projectsDir: string,
    private readonly onFile: (file: string) => void,
  ) {}

  get running(): boolean {
    return this.watcher !== null;
  }

  start(): void {
    if (this.watcher || !existsSync(this.projectsDir)) return;
    try {
      this.watcher = watch(this.projectsDir, { recursive: true }, (_event, name) => {
        if (typeof name === 'string' && name.endsWith('.jsonl'))
          this.schedule(path.join(this.projectsDir, name));
      });
      this.watcher.on('error', () => this.stop());
    } catch {
      // The folder cannot be watched: sessions are then only known through hooks.
      this.watcher = null;
    }
  }

  stop(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
    this.watcher?.close();
    this.watcher = null;
  }

  private schedule(file: string): void {
    const waiting = this.timers.get(file);
    if (waiting) clearTimeout(waiting);
    const timer = setTimeout(() => {
      this.timers.delete(file);
      try {
        this.onFile(file);
      } catch {
        // A transcript that cannot be read now is read on its next change.
      }
    }, DEBOUNCE_MS);
    timer.unref();
    this.timers.set(file, timer);
  }
}

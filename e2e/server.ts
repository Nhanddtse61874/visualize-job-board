import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ENTRY = path.resolve(import.meta.dirname, '../apps/server/dist/index.js');

export interface TestServer {
  url: string;
  port: number;
  home: string;
  stop(): Promise<void>;
  /** Starts the server again on the same port and data folder. */
  restart(): Promise<void>;
  /** Stops the server and deletes its data folder. */
  dispose(): Promise<void>;
}

async function waitForHealth(url: string): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start at ${url}`);
}

/**
 * Runs the built server against a temporary data folder, so e2e never touches ~/dev-cockpit.
 * The server runs offline: a browser test must never call Claude, GitHub, Atlassian or Outlook, show a
 * desktop notification or open a window. The repository's .env is not read either.
 */
export async function startTestServer(
  port: number,
  extraEnv: Record<string, string> = {},
): Promise<TestServer> {
  const home = mkdtempSync(path.join(os.tmpdir(), 'dev-cockpit-e2e-'));
  const url = `http://127.0.0.1:${port}`;
  let child: ChildProcess | null = null;

  async function start(): Promise<void> {
    child = spawn(process.execPath, [ENTRY], {
      env: {
        ...process.env,
        PORT: String(port),
        DEV_COCKPIT_HOME: home,
        DEV_COCKPIT_OFFLINE: '1',
        // Claude Code's folder also lives in the temp folder, so e2e never reads the real ~/.claude.
        CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
        ...extraEnv,
      },
      stdio: 'ignore',
    });
    await waitForHealth(url);
  }

  async function stop(): Promise<void> {
    const running = child;
    child = null;
    if (!running || running.exitCode !== null) return;
    await new Promise<void>((resolve) => {
      running.once('exit', () => resolve());
      running.kill();
    });
  }

  await start();
  return {
    url,
    port,
    home,
    stop,
    restart: start,
    async dispose() {
      await stop();
      rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

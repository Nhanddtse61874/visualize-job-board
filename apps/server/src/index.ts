import path from 'node:path';
import { createApp } from './app.js';
import { ConfigError, loadConfig, readEnvFile } from './config/env.js';
import { claudeHomeFromEnv } from './modules/sessions/claude-home.js';
import { removeHostClaudeSession } from './system/host-session-env.js';

/** Loopback only: the dashboard must never be reachable from the network. */
const HOST = '127.0.0.1';
const repoRoot = path.resolve(import.meta.dirname, '../../..');

async function main(): Promise<void> {
  // Every `claude` the server opens must be a session of its own, even when the server itself was
  // started from inside a Claude Code session; otherwise its conversation is not kept.
  removeHostClaudeSession(process.env);
  // Offline runs (browser tests) take everything from their own environment, never the user's .env.
  const fileEnv = process.env.DEV_COCKPIT_OFFLINE === '1' ? {} : readEnvFile(path.join(repoRoot, '.env'));
  // A variable already set in the environment wins over the same line in `.env`.
  const env = { ...fileEnv, ...process.env };
  const config = loadConfig(env);
  const app = await createApp({
    config,
    webDir: path.join(repoRoot, 'apps/web/dist'),
    logger: true,
    claudeHome: claudeHomeFromEnv(env),
  });

  const shutdown = (): void => {
    void app.server.close().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.server.listen({ host: HOST, port: config.port });
  app.startBackground();
}

main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
});

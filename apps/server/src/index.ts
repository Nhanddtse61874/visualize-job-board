import path from 'node:path';
import { createApp } from './app.js';
import { ConfigError, loadConfig, loadEnvFile } from './config/env.js';
import { claudeHomeFromEnv } from './modules/sessions/claude-home.js';

/** Loopback only: the dashboard must never be reachable from the network. */
const HOST = '127.0.0.1';
const repoRoot = path.resolve(import.meta.dirname, '../../..');

async function main(): Promise<void> {
  // Offline runs (browser tests) take everything from their own environment, never the user's .env.
  if (process.env.DEV_COCKPIT_OFFLINE !== '1') loadEnvFile(path.join(repoRoot, '.env'));
  const config = loadConfig();
  const app = await createApp({
    config,
    webDir: path.join(repoRoot, 'apps/web/dist'),
    logger: true,
    claudeHome: claudeHomeFromEnv(),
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

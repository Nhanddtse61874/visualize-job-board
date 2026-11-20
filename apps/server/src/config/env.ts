import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DEV_COCKPIT_HOME: z.string().trim().min(1).optional(),
  DEMO: z.enum(['0', '1']).default('0'),
});

export interface AppConfig {
  port: number;
  /** Root folder of local data: data.db, logs/, exports/. */
  home: string;
  demo: boolean;
}

export class ConfigError extends Error {}

/** Reads configuration from environment variables. Missing variables fall back to defaults. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const blankAsMissing = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const parsed = envSchema.safeParse(blankAsMissing);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    // Only variable names are reported: values may be secrets.
    throw new ConfigError(`Giá trị không hợp lệ trong .env: ${names}`);
  }
  return {
    port: parsed.data.PORT,
    home: path.resolve(parsed.data.DEV_COCKPIT_HOME ?? path.join(os.homedir(), 'dev-cockpit')),
    demo: parsed.data.DEMO === '1',
  };
}

/** Loads `.env` into process.env when the file exists. Returns whether a file was loaded. */
export function loadEnvFile(filePath: string): boolean {
  if (!existsSync(filePath)) return false;
  process.loadEnvFile(filePath);
  return true;
}

import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { z } from 'zod';

export const DEFAULT_ATLASSIAN_MCP_URL = 'https://mcp.atlassian.com/v2/mcp';

const optionalText = z.string().trim().min(1).optional();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DEV_COCKPIT_HOME: optionalText,
  DEMO: z.enum(['0', '1']).default('0'),
  DEV_COCKPIT_OFFLINE: z.enum(['0', '1']).default('0'),
  ATLASSIAN_MCP_URL: z.url().default(DEFAULT_ATLASSIAN_MCP_URL),
  ATLASSIAN_EMAIL: optionalText,
  ATLASSIAN_API_TOKEN: optionalText,
  ATLASSIAN_SITE: optionalText,
});

/** How to reach Jira through Atlassian's MCP server. */
export interface AtlassianConfig {
  mcpUrl: string;
  /** With `apiToken`: sign in with an API token instead of the browser. */
  email?: string;
  /** Secret. Never returned by the API, logged or sent over the realtime channel. */
  apiToken?: string;
  /** Part of the Jira site URL to use when the account can see several sites. */
  site?: string;
}

export interface AppConfig {
  port: number;
  /** Root folder of local data: data.db, logs/, exports/. */
  home: string;
  demo: boolean;
  /**
   * Real storage and logic, but nothing leaves the process: no Claude, GitHub CLI, Atlassian,
   * desktop notification, terminal or native dialog. Browser tests run this way.
   */
  offline?: boolean;
  atlassian?: AtlassianConfig;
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
    offline: parsed.data.DEV_COCKPIT_OFFLINE === '1',
    atlassian: {
      mcpUrl: parsed.data.ATLASSIAN_MCP_URL,
      email: parsed.data.ATLASSIAN_EMAIL,
      apiToken: parsed.data.ATLASSIAN_API_TOKEN,
      site: parsed.data.ATLASSIAN_SITE,
    },
  };
}

/**
 * Reads `.env` when the file exists. The values are returned and never put into `process.env`:
 * every terminal, Claude session and tool the server starts inherits that, and the file may hold
 * `ATLASSIAN_API_TOKEN`.
 */
export function readEnvFile(filePath: string): NodeJS.ProcessEnv {
  if (!existsSync(filePath)) return {};
  return parseEnv(readFileSync(filePath, 'utf8'));
}

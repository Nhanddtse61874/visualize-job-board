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
  DEV_COCKPIT_DEV_ORIGIN: z.url().optional(),
  ATLASSIAN_MCP_URL: z.url().default(DEFAULT_ATLASSIAN_MCP_URL),
  ATLASSIAN_EMAIL: optionalText,
  ATLASSIAN_API_TOKEN: optionalText,
  ATLASSIAN_SITE: optionalText,
  JIRA_PROJECT_URLS: optionalText,
});

/** `/projects/KAN/…` in a board or list link, or `/browse/KAN-12` in a ticket link. */
const PROJECT_IN_URL = /\/(?:projects\/([A-Z][A-Z0-9_]*)(?:\/|$)|browse\/([A-Z][A-Z0-9_]*)-\d+)/;

/** The project keys of "Cả project", or null when one of the links names no project. */
function projectKeys(urls: string | undefined): string[] | null {
  const keys: string[] = [];
  for (const entry of (urls ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean)) {
    let pathname: string;
    try {
      pathname = new URL(entry).pathname;
    } catch {
      return null;
    }
    const match = PROJECT_IN_URL.exec(pathname);
    const key = match?.[1] ?? match?.[2];
    if (!key) return null;
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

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
  /**
   * Origin of the Vite dev server (`npm run dev` sets it). The only page other than the server's own that
   * may call the API; unset under `npm start` and in tests, where no other origin is trusted.
   */
  devOrigin?: string;
  atlassian?: AtlassianConfig;
  /** Projects of the "Cả project" scope on the Jira screen; empty when not configured. */
  jira?: { projects: string[] };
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
  const projects = projectKeys(parsed.data.JIRA_PROJECT_URLS);
  if (!projects) throw new ConfigError('Giá trị không hợp lệ trong .env: JIRA_PROJECT_URLS');
  return {
    port: parsed.data.PORT,
    home: path.resolve(parsed.data.DEV_COCKPIT_HOME ?? path.join(os.homedir(), 'dev-cockpit')),
    demo: parsed.data.DEMO === '1',
    offline: parsed.data.DEV_COCKPIT_OFFLINE === '1',
    devOrigin: parsed.data.DEV_COCKPIT_DEV_ORIGIN,
    atlassian: {
      mcpUrl: parsed.data.ATLASSIAN_MCP_URL,
      email: parsed.data.ATLASSIAN_EMAIL,
      apiToken: parsed.data.ATLASSIAN_API_TOKEN,
      site: parsed.data.ATLASSIAN_SITE,
    },
    jira: { projects },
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

import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTempHome } from '../test/temp-home.js';
import { ConfigError, loadConfig, readEnvFile } from './env.js';

describe('loadConfig', () => {
  it('uses defaults when nothing is set', () => {
    expect(loadConfig({})).toMatchObject({
      port: 4000,
      home: path.join(os.homedir(), 'dev-cockpit'),
      demo: false,
    });
  });

  it('reads PORT, DEV_COCKPIT_HOME and DEMO', () => {
    const config = loadConfig({ PORT: '4100', DEV_COCKPIT_HOME: path.join(os.tmpdir(), 'dc'), DEMO: '1' });
    expect(config).toMatchObject({ port: 4100, home: path.join(os.tmpdir(), 'dc'), demo: true });
  });

  it('reads the Atlassian settings and defaults to the v2 MCP endpoint', () => {
    expect(loadConfig({}).atlassian).toEqual({
      mcpUrl: 'https://mcp.atlassian.com/v2/mcp',
      email: undefined,
      apiToken: undefined,
      site: undefined,
    });
    const config = loadConfig({
      ATLASSIAN_EMAIL: ' me@example.com ',
      ATLASSIAN_API_TOKEN: 'tok',
      ATLASSIAN_SITE: 'acme',
      ATLASSIAN_MCP_URL: 'https://mcp.example.com/v2/mcp',
    });
    expect(config.atlassian).toEqual({
      mcpUrl: 'https://mcp.example.com/v2/mcp',
      email: 'me@example.com',
      apiToken: 'tok',
      site: 'acme',
    });
    expect(() => loadConfig({ ATLASSIAN_MCP_URL: 'not a url' })).toThrow('ATLASSIAN_MCP_URL');
  });

  it('takes the project keys of "Cả project" from the project links', () => {
    expect(loadConfig({}).jira).toEqual({ projects: [] });
    const config = loadConfig({
      JIRA_PROJECT_URLS:
        'https://acme.atlassian.net/jira/software/projects/KAN/boards/1, https://acme.atlassian.net/browse/GAME-12 ,https://acme.atlassian.net/jira/software/c/projects/KAN/list',
    });
    expect(config.jira).toEqual({ projects: ['KAN', 'GAME'] });
  });

  it('rejects a project link it cannot read a project key from', () => {
    expect(() => loadConfig({ JIRA_PROJECT_URLS: 'https://acme.atlassian.net/jira/your-work' })).toThrow(
      'JIRA_PROJECT_URLS',
    );
    expect(() => loadConfig({ JIRA_PROJECT_URLS: 'KAN) OR project = SECRET' })).toThrow('JIRA_PROJECT_URLS');
  });

  it('reads the offline switch used by browser tests', () => {
    expect(loadConfig({}).offline).toBe(false);
    expect(loadConfig({ DEV_COCKPIT_OFFLINE: '1' }).offline).toBe(true);
  });

  it('trusts a dev origin only when one is named', () => {
    expect(loadConfig({}).devOrigin).toBeUndefined();
    expect(loadConfig({ DEV_COCKPIT_DEV_ORIGIN: 'http://127.0.0.1:5173' }).devOrigin).toBe(
      'http://127.0.0.1:5173',
    );
    expect(() => loadConfig({ DEV_COCKPIT_DEV_ORIGIN: 'not a url' })).toThrow('DEV_COCKPIT_DEV_ORIGIN');
  });

  it('treats blank values as missing', () => {
    expect(loadConfig({ PORT: '', DEV_COCKPIT_HOME: '', DEMO: '' }).port).toBe(4000);
  });

  it('names the invalid variable without echoing its value', () => {
    expect(() => loadConfig({ PORT: 'secret-value' })).toThrow(ConfigError);
    try {
      loadConfig({ PORT: 'secret-value' });
    } catch (error) {
      expect((error as Error).message).toContain('PORT');
      expect((error as Error).message).not.toContain('secret-value');
    }
  });
});

describe('readEnvFile', () => {
  const homes = makeTempHome();
  afterEach(() => homes.cleanup());

  it('returns nothing when the file does not exist', () => {
    expect(readEnvFile(path.join(os.tmpdir(), 'dev-cockpit-missing.env'))).toEqual({});
  });

  it('returns the values without putting them into process.env', () => {
    const file = path.join(homes.create(), '.env');
    writeFileSync(
      file,
      ['# comment', 'PORT=4100', 'ATLASSIAN_API_TOKEN=tok-from-file', 'DEV_COCKPIT_HOME=D:\\data\\new'].join(
        '\n',
      ),
    );

    expect(readEnvFile(file)).toEqual({
      PORT: '4100',
      ATLASSIAN_API_TOKEN: 'tok-from-file',
      DEV_COCKPIT_HOME: 'D:\\data\\new',
    });
    // Every terminal, Claude session and tool the server starts inherits process.env.
    expect(process.env.ATLASSIAN_API_TOKEN).toBeUndefined();
  });
});

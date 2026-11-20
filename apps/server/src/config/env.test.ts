import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, loadEnvFile } from './env.js';

describe('loadConfig', () => {
  it('uses defaults when nothing is set', () => {
    expect(loadConfig({})).toEqual({ port: 4000, home: path.join(os.homedir(), 'dev-cockpit'), demo: false });
  });

  it('reads PORT, DEV_COCKPIT_HOME and DEMO', () => {
    const config = loadConfig({ PORT: '4100', DEV_COCKPIT_HOME: path.join(os.tmpdir(), 'dc'), DEMO: '1' });
    expect(config).toEqual({ port: 4100, home: path.join(os.tmpdir(), 'dc'), demo: true });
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

describe('loadEnvFile', () => {
  it('returns false when the file does not exist', () => {
    expect(loadEnvFile(path.join(os.tmpdir(), 'dev-cockpit-missing.env'))).toBe(false);
  });
});

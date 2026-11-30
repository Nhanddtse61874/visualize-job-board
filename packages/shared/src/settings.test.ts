import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  MODULE_IDS,
  applySettingsPatch,
  isToggleLive,
  settingsPatchSchema,
  settingsSchema,
} from './settings.js';

describe('settings schema', () => {
  it('accepts the design defaults', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it('has no Claude app channel', () => {
    expect(Object.keys(DEFAULT_SETTINGS.on)).not.toContain('chApp');
    expect(settingsPatchSchema.safeParse({ on: { chApp: true } }).success).toBe(false);
  });

  it('switches every module on by default', () => {
    expect(Object.keys(DEFAULT_SETTINGS.modules)).toEqual([...MODULE_IDS]);
    expect(Object.values(DEFAULT_SETTINGS.modules).every(Boolean)).toBe(true);
  });

  it('uses the default theme until Chibi is chosen', () => {
    expect(DEFAULT_SETTINGS.appearance).toEqual({ theme: 'default' });
    expect(applySettingsPatch(DEFAULT_SETTINGS, { appearance: { theme: 'chibi' } }).appearance.theme).toBe(
      'chibi',
    );
    expect(settingsPatchSchema.safeParse({ appearance: { theme: 'neon' } }).success).toBe(false);
  });

  it('accepts a module patch and rejects unknown modules', () => {
    expect(settingsPatchSchema.safeParse({ modules: { grade: false } }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ modules: { overview: false } }).success).toBe(false);
  });

  it('rejects unknown groups and invalid values', () => {
    expect(settingsPatchSchema.safeParse({ nope: {} }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ models: { scribe: 'GPT' } }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ logs: { note: { keep: '3 năm' } } }).success).toBe(false);
  });
});

describe('isToggleLive', () => {
  it('needs both the toggle and its module', () => {
    const gitOff = applySettingsPatch(DEFAULT_SETTINGS, { modules: { git: false } });
    expect(isToggleLive(DEFAULT_SETTINGS, 'nPR')).toBe(true);
    expect(isToggleLive(gitOff, 'nPR')).toBe(false);
    expect(isToggleLive(gitOff, 'git')).toBe(false);
    expect(isToggleLive(DEFAULT_SETTINGS, 'nDue')).toBe(false);
  });

  it('keeps shared toggles independent of modules', () => {
    const allOff = applySettingsPatch(DEFAULT_SETTINGS, {
      modules: { agents: false, tasks: false, grade: false, jira: false, git: false, meetings: false },
    });
    expect(isToggleLive(allOff, 'mcp')).toBe(true);
    expect(isToggleLive(allOff, 'chPush')).toBe(true);
  });
});

describe('applySettingsPatch', () => {
  it('changes only the patched keys', () => {
    const next = applySettingsPatch(DEFAULT_SETTINGS, {
      on: { jira: false },
      logs: { note: { keep: '1 năm' } },
    });
    expect(next.on.jira).toBe(false);
    expect(next.on.git).toBe(true);
    expect(next.logs.note).toEqual({ auto: true, summary: false, keep: '1 năm' });
    expect(next.logs.meeting).toEqual(DEFAULT_SETTINGS.logs.meeting);
    expect(next.models).toEqual(DEFAULT_SETTINGS.models);
  });

  it('switches a single module', () => {
    const next = applySettingsPatch(DEFAULT_SETTINGS, { modules: { grade: false } });
    expect(next.modules.grade).toBe(false);
    expect(next.modules.meetings).toBe(true);
  });

  it('does not mutate the input', () => {
    const before = structuredClone(DEFAULT_SETTINGS);
    applySettingsPatch(DEFAULT_SETTINGS, { on: { jira: false } });
    expect(DEFAULT_SETTINGS).toEqual(before);
  });
});

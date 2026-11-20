import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, applySettingsPatch, settingsPatchSchema, settingsSchema } from './settings.js';

describe('settings schema', () => {
  it('accepts the design defaults', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });

  it('has no Claude app channel', () => {
    expect(Object.keys(DEFAULT_SETTINGS.on)).not.toContain('chApp');
    expect(settingsPatchSchema.safeParse({ on: { chApp: true } }).success).toBe(false);
  });

  it('rejects unknown groups and invalid values', () => {
    expect(settingsPatchSchema.safeParse({ nope: {} }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ models: { scribe: 'GPT' } }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ logs: { note: { keep: '3 năm' } } }).success).toBe(false);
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

  it('does not mutate the input', () => {
    const before = structuredClone(DEFAULT_SETTINGS);
    applySettingsPatch(DEFAULT_SETTINGS, { on: { jira: false } });
    expect(DEFAULT_SETTINGS).toEqual(before);
  });
});

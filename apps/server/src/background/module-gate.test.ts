import { DEFAULT_SETTINGS, applySettingsPatch, type Settings } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../realtime/event-bus.js';
import { onModuleSwitchedOn, whenModuleOn } from './module-gate.js';

function settingsOf(initial: Settings = DEFAULT_SETTINGS) {
  let current = initial;
  return {
    getAll: () => current,
    set: (next: Settings) => {
      current = next;
    },
  };
}

describe('whenModuleOn', () => {
  it('runs the task while the module is on and skips it while it is off', async () => {
    const settings = settingsOf();
    const task = vi.fn(async () => 'ran');
    const gated = whenModuleOn(settings, 'jira', task);

    expect(await gated()).toBe('ran');
    settings.set(applySettingsPatch(DEFAULT_SETTINGS, { modules: { jira: false } }));
    expect(await gated()).toBeUndefined();
    expect(task).toHaveBeenCalledTimes(1);
  });
});

describe('onModuleSwitchedOn', () => {
  it('reports a module only when it goes from off to on', () => {
    const bus = new EventBus();
    const off = applySettingsPatch(DEFAULT_SETTINGS, { modules: { git: false } });
    const seen: string[] = [];
    onModuleSwitchedOn(bus, off, (id) => seen.push(id));

    bus.publish('settings.changed', off);
    bus.publish('settings.changed', applySettingsPatch(off, { on: { jira: false } }));
    expect(seen).toEqual([]);

    bus.publish('settings.changed', DEFAULT_SETTINGS);
    expect(seen).toEqual(['git']);

    bus.publish('settings.changed', DEFAULT_SETTINGS);
    expect(seen).toEqual(['git']);
  });

  it('stops listening once unsubscribed', () => {
    const bus = new EventBus();
    const seen: string[] = [];
    const stop = onModuleSwitchedOn(
      bus,
      applySettingsPatch(DEFAULT_SETTINGS, { modules: { grade: false } }),
      (id) => seen.push(id),
    );
    stop();
    bus.publish('settings.changed', DEFAULT_SETTINGS);
    expect(seen).toEqual([]);
  });
});

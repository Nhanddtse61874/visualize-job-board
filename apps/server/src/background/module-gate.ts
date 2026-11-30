import { MODULE_IDS, type ModuleId, type Settings } from '@dev-cockpit/shared';
import type { EventBus } from '../realtime/event-bus.js';

interface SettingsReader {
  getAll(): Settings;
}

/**
 * Wraps a background task so it does nothing while its module is switched off
 * (spec/SPEC-modules.md). The setting is read on every run, so switching takes effect at once.
 */
export function whenModuleOn<T>(
  settings: SettingsReader,
  id: ModuleId,
  task: () => Promise<T>,
): () => Promise<T | undefined> {
  return async () => (settings.getAll().modules[id] ? task() : undefined);
}

/**
 * Calls `onOn` for each module that goes from off to on, so its background work can run right away
 * instead of waiting for the next interval. Returns a function that stops listening.
 */
export function onModuleSwitchedOn(
  bus: EventBus,
  initial: Settings,
  onOn: (id: ModuleId) => void,
): () => void {
  let previous = initial.modules;
  return bus.subscribe((event) => {
    if (event.type !== 'settings.changed') return;
    const next = event.payload.modules;
    const before = previous;
    previous = next;
    for (const id of MODULE_IDS) if (next[id] && !before[id]) onOn(id);
  });
}

import {
  DEFAULT_SETTINGS,
  applySettingsPatch,
  settingsSchema,
  type Settings,
  type SettingsGroup,
  type SettingsPatch,
} from '@dev-cockpit/shared';
import type { EventBus } from '../../realtime/event-bus.js';
import type { SettingsRepo } from './settings.repo.js';

const GROUPS = Object.keys(DEFAULT_SETTINGS) as SettingsGroup[];

export class SettingsService {
  constructor(
    private readonly repo: SettingsRepo,
    private readonly bus: EventBus,
  ) {}

  /** Stored values on top of the design defaults. Stored data that no longer fits the schema is ignored. */
  getAll(): Settings {
    const stored = this.repo.readAll();
    const merged = { ...DEFAULT_SETTINGS } as Record<SettingsGroup, unknown>;
    for (const group of GROUPS) {
      const candidate = { ...DEFAULT_SETTINGS[group], ...(stored[group] as object | undefined) };
      const parsed = settingsSchema.shape[group].safeParse(candidate);
      if (parsed.success) merged[group] = parsed.data;
    }
    return merged as Settings;
  }

  update(patch: SettingsPatch): Settings {
    const next = applySettingsPatch(this.getAll(), patch);
    const changed = Object.fromEntries(
      GROUPS.filter((group) => patch[group]).map((group) => [group, next[group]]),
    );
    this.repo.writeMany(changed);
    this.bus.publish('settings.changed', next);
    return next;
  }
}

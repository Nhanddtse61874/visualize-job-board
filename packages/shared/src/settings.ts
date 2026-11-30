import { z } from 'zod';

/** Data sources and outputs that can be switched on/off on the Settings screen. */
export const MODULE_TOGGLE_IDS = [
  'jira',
  'git',
  'cal',
  'transcript',
  'hooks',
  'sessions',
  'aidd',
  'logs',
  'mcp',
] as const;

/**
 * The big screens that can be switched off on Module & cài đặt (spec/SPEC-modules.md). A module
 * that is off disappears from the menu and the Overview and its background work stops; its data stays.
 */
export const MODULE_IDS = ['agents', 'tasks', 'grade', 'jira', 'git', 'meetings'] as const;

/** Looks of the whole dashboard (spec/SPEC-chibi-theme.md). */
export const THEME_IDS = ['default', 'chibi'] as const;

/** Agents owned by the dashboard (not part of AIDD). */
export const OWN_AGENT_IDS = ['supervisor', 'scribe', 'planner', 'assistant'] as const;

/** Notification rules (n*) and channels (ch*). */
export const NOTIFICATION_TOGGLE_IDS = [
  'nDone',
  'nConfirm',
  'nFail',
  'nMeet',
  'nTranscript',
  'nPR',
  'nDue',
  'chPush',
  'chSound',
] as const;

export const TOGGLE_IDS = [...MODULE_TOGGLE_IDS, ...OWN_AGENT_IDS, ...NOTIFICATION_TOGGLE_IDS] as const;

export const MODEL_NAMES = ['Fable 5.2', 'Opus 5.5', 'Sonnet 5.5', 'Haiku 5.5'] as const;
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh'] as const;

export const LOG_CATEGORY_IDS = [
  'meeting',
  'sharing',
  'oneonone',
  'plan',
  'note',
  'agent',
  'tool',
  'grade',
] as const;
export const LOG_KEEP_OPTIONS = ['Vĩnh viễn', '2 kỳ', '1 năm', '6 tháng'] as const;

export type ModuleId = (typeof MODULE_IDS)[number];
export type ThemeId = (typeof THEME_IDS)[number];
export type ToggleId = (typeof TOGGLE_IDS)[number];
export type OwnAgentId = (typeof OWN_AGENT_IDS)[number];
export type ModelName = (typeof MODEL_NAMES)[number];
export type EffortLevel = (typeof EFFORT_LEVELS)[number];
export type LogCategoryId = (typeof LOG_CATEGORY_IDS)[number];
export type LogKeep = (typeof LOG_KEEP_OPTIONS)[number];

function shapeOf<K extends string, S extends z.ZodType>(keys: readonly K[], schema: S): Record<K, S> {
  return Object.fromEntries(keys.map((key) => [key, schema])) as Record<K, S>;
}

const logCategorySchema = z.strictObject({
  auto: z.boolean(),
  summary: z.boolean(),
  keep: z.enum(LOG_KEEP_OPTIONS),
});

export const settingsSchema = z.strictObject({
  on: z.strictObject(shapeOf(TOGGLE_IDS, z.boolean())),
  models: z.strictObject(shapeOf(OWN_AGENT_IDS, z.enum(MODEL_NAMES))),
  efforts: z.strictObject(shapeOf(OWN_AGENT_IDS, z.enum(EFFORT_LEVELS))),
  logs: z.strictObject(shapeOf(LOG_CATEGORY_IDS, logCategorySchema)),
  modules: z.strictObject(shapeOf(MODULE_IDS, z.boolean())),
  appearance: z.strictObject({ theme: z.enum(THEME_IDS) }),
});

export const settingsPatchSchema = z.strictObject({
  on: settingsSchema.shape.on.partial().optional(),
  modules: settingsSchema.shape.modules.partial().optional(),
  appearance: settingsSchema.shape.appearance.partial().optional(),
  models: settingsSchema.shape.models.partial().optional(),
  efforts: settingsSchema.shape.efforts.partial().optional(),
  logs: z.strictObject(shapeOf(LOG_CATEGORY_IDS, logCategorySchema.partial())).partial().optional(),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
export type SettingsGroup = keyof Settings;

/** Defaults taken from design/prototype/Settings.dc.html (the Claude app channel is removed). */
export const DEFAULT_SETTINGS: Settings = {
  on: {
    jira: true,
    git: true,
    cal: true,
    transcript: true,
    hooks: true,
    sessions: true,
    aidd: true,
    logs: true,
    mcp: true,
    supervisor: true,
    scribe: true,
    planner: true,
    assistant: true,
    nDone: true,
    nConfirm: true,
    nFail: true,
    nMeet: true,
    nTranscript: true,
    nPR: true,
    nDue: false,
    chPush: true,
    chSound: false,
  },
  models: { supervisor: 'Opus 5.5', scribe: 'Haiku 5.5', planner: 'Sonnet 5.5', assistant: 'Haiku 5.5' },
  efforts: { supervisor: 'high', scribe: 'low', planner: 'medium', assistant: 'low' },
  logs: {
    meeting: { auto: true, summary: true, keep: 'Vĩnh viễn' },
    sharing: { auto: true, summary: true, keep: 'Vĩnh viễn' },
    oneonone: { auto: true, summary: true, keep: 'Vĩnh viễn' },
    plan: { auto: true, summary: false, keep: 'Vĩnh viễn' },
    note: { auto: true, summary: false, keep: '2 kỳ' },
    agent: { auto: true, summary: true, keep: '1 năm' },
    tool: { auto: true, summary: false, keep: '2 kỳ' },
    grade: { auto: true, summary: false, keep: 'Vĩnh viễn' },
  },
  modules: { agents: true, tasks: true, grade: true, jira: true, git: true, meetings: true },
  appearance: { theme: 'default' },
};

/**
 * The module that owns a data source or a notification rule. Switching the module off silences
 * them as well; toggles without an owner (inbox, MCP, channels, the dashboard's agents) are shared.
 */
export const TOGGLE_MODULE: Partial<Record<ToggleId, ModuleId>> = {
  jira: 'jira',
  nDue: 'jira',
  git: 'git',
  nPR: 'git',
  cal: 'meetings',
  transcript: 'meetings',
  nMeet: 'meetings',
  nTranscript: 'meetings',
  hooks: 'agents',
  sessions: 'agents',
  aidd: 'agents',
  nDone: 'agents',
  nConfirm: 'agents',
  nFail: 'agents',
};

/** A toggle is live when it is on and its module, if it has one, is on too. */
export function isToggleLive(settings: Settings, id: ToggleId): boolean {
  const module = TOGGLE_MODULE[id];
  return settings.on[id] && (module === undefined || settings.modules[module]);
}

/** Applies a patch on top of settings: one level deep for flat groups, two levels for `logs`. */
export function applySettingsPatch(current: Settings, patch: SettingsPatch): Settings {
  const logs = { ...current.logs };
  for (const id of LOG_CATEGORY_IDS) {
    const change = patch.logs?.[id];
    if (change) logs[id] = { ...logs[id], ...change };
  }
  return {
    on: { ...current.on, ...patch.on },
    models: { ...current.models, ...patch.models },
    efforts: { ...current.efforts, ...patch.efforts },
    logs,
    modules: { ...current.modules, ...patch.modules },
    appearance: { ...current.appearance, ...patch.appearance },
  };
}

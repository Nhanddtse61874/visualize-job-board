import {
  DEFAULT_SETTINGS,
  MODULE_IDS,
  type ModuleId,
  type Settings,
  type ThemeId,
} from '@dev-cockpit/shared';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { api } from '../lib/api';
import { useResource } from '../lib/use-resource';

/** Name of each module as Module & cài đặt shows it (spec/SPEC-modules.md). */
export const MODULE_LABELS: Record<ModuleId, string> = {
  agents: 'Agent & phase',
  tasks: 'Việc cá nhân',
  grade: 'Grade roles',
  jira: 'Jira',
  git: 'PR & CI',
  meetings: 'Lịch họp',
};

export interface ModulesState {
  /** False until the settings have arrived; nothing is hidden or redirected before that. */
  loaded: boolean;
  on: Record<ModuleId, boolean>;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const ModulesContext = createContext<ModulesState>({
  loaded: false,
  on: DEFAULT_SETTINGS.modules,
  theme: DEFAULT_SETTINGS.appearance.theme,
  setTheme: () => undefined,
});

/**
 * Keeps which modules are on and which theme is chosen, from the settings and their realtime updates.
 * The theme is applied as `data-theme` on <html>, where the theme's style sheet looks for it.
 */
export function ModulesProvider({ children }: { children: ReactNode }) {
  const { data, setData } = useResource('/api/settings', 'settings.changed');
  // A server older than these groups (e.g. while a dev server is being updated) leaves them out.
  const partial = data as Partial<Settings> | null;
  const modules = partial?.modules;
  const theme = partial?.appearance?.theme ?? DEFAULT_SETTINGS.appearance.theme;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const setTheme = useCallback(
    (next: ThemeId) => {
      api
        .patch<Settings>('/api/settings', { appearance: { theme: next } })
        .then(setData)
        .catch(() => undefined);
    },
    [setData],
  );

  const state = useMemo<ModulesState>(
    () => ({
      loaded: modules !== undefined,
      on: modules ?? DEFAULT_SETTINGS.modules,
      theme,
      setTheme,
    }),
    [modules, theme, setTheme],
  );
  return <ModulesContext.Provider value={state}>{children}</ModulesContext.Provider>;
}

export function useModules(): ModulesState {
  return useContext(ModulesContext);
}

/** Names of the modules that are off, in the order of Module & cài đặt. */
export function offModuleNames(on: Record<ModuleId, boolean>): string[] {
  return MODULE_IDS.filter((id) => !on[id]).map((id) => MODULE_LABELS[id]);
}

/** The page of a module; sends the address to Overview while the module is off. */
export function ModuleRoute({ module, children }: { module: ModuleId; children: ReactNode }) {
  const { loaded, on } = useModules();
  if (loaded && !on[module]) return <Navigate to="/" replace />;
  return children;
}

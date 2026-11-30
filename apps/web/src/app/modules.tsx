import { DEFAULT_SETTINGS, MODULE_IDS, type ModuleId } from '@dev-cockpit/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Navigate } from 'react-router';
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
}

const ModulesContext = createContext<ModulesState>({ loaded: false, on: DEFAULT_SETTINGS.modules });

/** Keeps which modules are on, from the settings and their realtime updates. */
export function ModulesProvider({ children }: { children: ReactNode }) {
  const { data } = useResource('/api/settings', 'settings.changed');
  const modules = data?.modules;
  const state = useMemo<ModulesState>(
    () => (modules ? { loaded: true, on: modules } : { loaded: false, on: DEFAULT_SETTINGS.modules }),
    [modules],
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

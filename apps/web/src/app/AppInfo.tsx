import type { HealthResponse } from '@dev-cockpit/shared';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useResource } from '../lib/use-resource';

export interface AppInfo {
  /** Address of the local server, e.g. `127.0.0.1:4000`. */
  address: string;
  demo: boolean;
  /** Current time; frozen at the moment the design depicts when in demo mode. */
  now: () => Date;
}

const DEFAULT_INFO: AppInfo = { address: '127.0.0.1:4000', demo: false, now: () => new Date() };
const AppInfoContext = createContext<AppInfo>(DEFAULT_INFO);

export function AppInfoProvider({ children }: { children: ReactNode }) {
  const { data } = useResource<HealthResponse>('/api/health');
  const info = useMemo<AppInfo>(() => {
    if (!data) return DEFAULT_INFO;
    const frozen = data.now;
    return {
      address: data.address,
      demo: data.demo,
      now: frozen ? () => new Date(frozen) : () => new Date(),
    };
  }, [data]);
  return <AppInfoContext.Provider value={info}>{children}</AppInfoContext.Provider>;
}

export function useAppInfo(): AppInfo {
  return useContext(AppInfoContext);
}

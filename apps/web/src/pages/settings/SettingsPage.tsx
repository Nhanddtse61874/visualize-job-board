import type { Settings, SettingsPatch, StorageInfo, Team } from '@dev-cockpit/shared';
import { useMemo } from 'react';
import { useAppInfo } from '../../app/AppInfo';
import { api } from '../../lib/api';
import { useResource } from '../../lib/use-resource';
import { SettingsContent } from './SettingsContent';
import { buildSettingsView, type SettingsActions } from './settings.view';

/** "Module & cài đặt": loads the data, turns user actions into API calls, and renders the design. */
export function SettingsPage() {
  const { address } = useAppInfo();
  const settings = useResource('/api/settings', 'settings.changed');
  const storage = useResource('/api/storage', 'storage.changed');
  const teams = useResource('/api/teams', 'teams.changed');
  const integrations = useResource('/api/integrations', 'integrations.changed');

  const setSettings = settings.setData;
  const setStorage = storage.setData;
  const setTeams = teams.setData;

  const actions = useMemo<SettingsActions>(() => {
    const patch = (change: SettingsPatch): void => {
      api
        .patch<Settings>('/api/settings', change)
        .then(setSettings)
        .catch(() => undefined);
    };
    const teamAction = (url: string): void => {
      api
        .post<Team[]>(url)
        .then(setTeams)
        .catch(() => undefined);
    };
    return {
      toggle: (id) => {
        const current = settings.data?.on[id];
        if (current !== undefined) patch({ on: { [id]: !current } });
      },
      setModel: (id, model) => patch({ models: { [id]: model } }),
      setEffort: (id, effort) => patch({ efforts: { [id]: effort } }),
      setLog: (id, change) => patch({ logs: { [id]: change } }),
      changeFolder: (target) => {
        api
          .post<StorageInfo>('/api/storage/change-folder', { target })
          .then(setStorage)
          .catch(() => undefined);
      },
      addTeam: () => teamAction('/api/teams'),
      rescanTeam: (id) => teamAction(`/api/teams/${encodeURIComponent(id)}/rescan`),
      openTeamSession: (id) => {
        api.post(`/api/teams/${encodeURIComponent(id)}/open-session`).catch(() => undefined);
      },
    };
  }, [settings.data, setSettings, setStorage, setTeams]);

  if (!settings.data || !storage.data || !teams.data || !integrations.data) return null;
  const view = buildSettingsView(
    {
      settings: settings.data,
      storage: storage.data,
      teams: teams.data,
      integrations: integrations.data,
      address,
    },
    actions,
  );
  return <SettingsContent v={view} />;
}

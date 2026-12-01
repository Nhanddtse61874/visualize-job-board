import type {
  GradeCriteriaFile,
  ModuleId,
  Settings,
  SettingsPatch,
  StorageInfo,
  Team,
} from '@dev-cockpit/shared';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useAppInfo } from '../../app/AppInfo';
import { useModules } from '../../app/modules';
import { api } from '../../lib/api';
import { useResource } from '../../lib/use-resource';
import { FolderPickerDialog } from './FolderPickerDialog';
import { folderPickOf, type FolderPickTarget } from './folder-picker.view';
import { ModuleSettingsDialog } from './ModuleSettingsDialog';
import { SettingsContent } from './SettingsContent';
import { buildSettingsView, type SettingsActions } from './settings.view';

/** "Module & cài đặt": loads the data, turns user actions into API calls, and renders the design. */
export function SettingsPage() {
  const { address } = useAppInfo();
  const { theme } = useModules();
  const settings = useResource('/api/settings', 'settings.changed');
  const storage = useResource('/api/storage', 'storage.changed');
  const teams = useResource('/api/teams', 'teams.changed');
  const integrations = useResource('/api/integrations', 'integrations.changed');
  const criteria = useResource<GradeCriteriaFile>('/api/grade/criteria-file');

  // The open module popup, and the button that opened it so focus can go back there.
  const [open, setOpen] = useState<ModuleId | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const openModule = useCallback((id: ModuleId) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOpen(id);
  }, []);
  const closeModule = useCallback(() => {
    setOpen(null);
    opener.current?.focus();
  }, []);

  // The open folder picker ("Đổi thư mục", "+ Thêm team"), and the button that opened it.
  const [picking, setPicking] = useState<FolderPickTarget | null>(null);
  const pickOpener = useRef<HTMLElement | null>(null);
  const openPicker = useCallback((target: FolderPickTarget) => {
    pickOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPicking(target);
  }, []);
  const closePicker = useCallback(() => {
    setPicking(null);
    pickOpener.current?.focus();
  }, []);

  const setSettings = settings.setData;
  const setStorage = storage.setData;
  const setTeams = teams.setData;

  const chooseFolder = useCallback(
    (folder: string): Promise<unknown> => {
      if (picking === null) return Promise.resolve();
      if (picking === 'team') return api.post<Team[]>('/api/teams', { folder }).then(setTeams);
      return api
        .post<StorageInfo>('/api/storage/change-folder', { target: picking, folder })
        .then(setStorage);
    },
    [picking, setStorage, setTeams],
  );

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
      toggleModule: (id) => {
        const current = settings.data?.modules[id];
        if (current !== undefined) patch({ modules: { [id]: !current } });
      },
      setModel: (id, model) => patch({ models: { [id]: model } }),
      setEffort: (id, effort) => patch({ efforts: { [id]: effort } }),
      setLog: (id, change) => patch({ logs: { [id]: change } }),
      changeFolder: (target) => openPicker(target),
      addTeam: () => openPicker('team'),
      rescanTeam: (id) => teamAction(`/api/teams/${encodeURIComponent(id)}/rescan`),
      openTeamSession: (id) => {
        api.post(`/api/teams/${encodeURIComponent(id)}/open-session`).catch(() => undefined);
      },
      setTheme: (next) => patch({ appearance: { theme: next } }),
      openCriteriaFile: () => {
        api.post('/api/grade/criteria-file/open').catch(() => undefined);
      },
    };
  }, [settings.data, setSettings, setTeams, openPicker]);

  if (!settings.data || !storage.data || !teams.data || !integrations.data) return null;
  const view = buildSettingsView(
    {
      settings: settings.data,
      storage: storage.data,
      teams: teams.data,
      integrations: integrations.data,
      address,
      criteria: criteria.data,
      chibi: theme === 'chibi',
    },
    actions,
  );
  return (
    <>
      <SettingsContent v={view} onOpenModule={openModule} />
      {open && (
        <ModuleSettingsDialog
          popup={view.popups[open]}
          teams={view.teams}
          addTeam={view.addTeam}
          onClose={closeModule}
        />
      )}
      {picking && (
        <FolderPickerDialog
          pick={folderPickOf(picking, storage.data)}
          onChoose={chooseFolder}
          onClose={closePicker}
        />
      )}
    </>
  );
}

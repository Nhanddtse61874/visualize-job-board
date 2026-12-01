import {
  GRADE_REPORT_SAMPLE,
  MODULE_IDS,
  type GradeState,
  type GradeTabId,
  type ModuleId,
  type Settings,
  type SettingsPatch,
  type StorageInfo,
  type Team,
} from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAppInfo } from '../../app/AppInfo';
import { useModules } from '../../app/modules';
import { ApiError, api } from '../../lib/api';
import { useResource } from '../../lib/use-resource';
import { FolderPickerDialog } from './FolderPickerDialog';
import { folderPickOf, type FolderPickTarget } from './folder-picker.view';
import {
  buildCriteriaEditorView,
  draftOf,
  inputOf,
  storedDataOf,
  type CriteriaDraft,
} from './grade-criteria.view';
import { buildReportTemplateView } from './grade-report.view';
import { ModuleSettingsDialog } from './ModuleSettingsDialog';
import { SettingsContent } from './SettingsContent';
import { buildSettingsView, type SettingsActions } from './settings.view';

/** The report template is saved this long after the last keystroke. */
const TEMPLATE_SAVE_MS = 400;

/** "Module & cài đặt": loads the data, turns user actions into API calls, and renders the design. */
export function SettingsPage() {
  const { address } = useAppInfo();
  const { theme } = useModules();
  const settings = useResource('/api/settings', 'settings.changed');
  const storage = useResource('/api/storage', 'storage.changed');
  const teams = useResource('/api/teams', 'teams.changed');
  const integrations = useResource('/api/integrations', 'integrations.changed');
  const grade = useResource('/api/grade', 'grade.changed');

  // The open module popup, and the button that opened it so focus can go back there.
  // `?open=grade` opens the popup of a module at once (the Grade screen links to the template there).
  const [params] = useSearchParams();
  const [open, setOpen] = useState<ModuleId | null>(() => {
    const wanted = params.get('open');
    return MODULE_IDS.find((id) => id === wanted) ?? null;
  });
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

  // Grade state: an answer older than what is already shown is dropped (an event can overtake a reply).
  const newestRev = useRef(0);
  const setGradeData = grade.setData;
  const setGrade = useCallback(
    (next: GradeState): void => {
      if (next.rev < newestRev.current) return;
      newestRev.current = next.rev;
      setGradeData(next);
    },
    [setGradeData],
  );
  useEffect(() => {
    if (grade.data) newestRev.current = Math.max(newestRev.current, grade.data.rev);
  }, [grade.data]);

  // The criteria draft and the report template being typed live here, so closing the popup loses neither.
  const [storedDraft, setStoredDraft] = useState<CriteriaDraft | null>(null);
  const [criteriaTab, setCriteriaTab] = useState<GradeTabId>('org');
  const [criteriaOpen, setCriteriaOpen] = useState<string | null>(null);
  const [criteriaError, setCriteriaError] = useState<string | null>(null);
  const [criteriaStale, setCriteriaStale] = useState(false);
  const [templateDraft, setTemplateDraft] = useState<string | null>(null);
  const pendingTemplate = useRef<{ text: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  const saveTemplate = useCallback(() => {
    const pending = pendingTemplate.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingTemplate.current = null;
    api
      .put<GradeState>('/api/grade/report-template', { text: pending.text })
      .then((state) => {
        setGrade(state);
        setTemplateDraft((current) => (current === pending.text ? null : current));
      })
      .catch(() => undefined);
  }, [setGrade]);
  const typeTemplate = useCallback(
    (text: string, now = false) => {
      setTemplateDraft(text);
      if (pendingTemplate.current) clearTimeout(pendingTemplate.current.timer);
      pendingTemplate.current = { text, timer: setTimeout(saveTemplate, now ? 0 : TEMPLATE_SAVE_MS) };
    },
    [saveTemplate],
  );
  // Leaving the screen saves what is still being typed.
  useEffect(() => saveTemplate, [saveTemplate]);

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
    };
  }, [settings.data, setSettings, setTeams, openPicker]);

  if (!settings.data || !storage.data || !teams.data || !integrations.data) return null;

  // A draft made from criteria that have changed since is dropped: its original keys would no longer fit.
  const saved = grade.data;
  const draft =
    saved &&
    storedDraft &&
    storedDraft.base === JSON.stringify(saved.criteria) &&
    storedDraft.revision === saved.criteriaRev
      ? storedDraft
      : saved
        ? draftOf(saved.criteria, saved.criteriaRev)
        : null;
  const criteriaView =
    saved && draft
      ? buildCriteriaEditorView(
          {
            criteria: saved.criteria,
            isSample: saved.criteriaIsSample,
            members: saved.members,
            draft,
            tab: criteriaTab,
            open: criteriaOpen,
            error: criteriaError,
            data: storedDataOf(saved),
            stale: criteriaStale,
          },
          {
            setDraft: (next) => {
              setStoredDraft(next);
              setCriteriaError(null);
              setCriteriaStale(false);
            },
            setTab: (tab) => {
              setCriteriaTab(tab);
              setCriteriaOpen(null);
            },
            setOpen: setCriteriaOpen,
            save: (accepted) => {
              api
                .put<GradeState>('/api/grade/criteria', { ...inputOf(draft), accepted })
                .then((state) => {
                  setGrade(state);
                  setStoredDraft(null);
                  setCriteriaError(null);
                  setCriteriaStale(false);
                  setCriteriaOpen(null);
                })
                .catch((error: unknown) => {
                  // Only the server's own Vietnamese reasons are shown as they are.
                  const known = error instanceof ApiError && (error.status === 400 || error.status === 409);
                  setCriteriaError(known ? error.message : 'Không lưu được bộ tiêu chí');
                  const conflict = error instanceof ApiError && error.status === 409;
                  // The data may have changed under the warning: read it again so the warning shows what is real.
                  if (conflict) grade.reload();
                  // Only criteria changed elsewhere need the draft dropped; a changed loss just asks again.
                  setCriteriaStale(conflict && error.message.includes('tải lại'));
                });
            },
            reset: () => {
              setStoredDraft(null);
              setCriteriaError(null);
              setCriteriaStale(false);
              setCriteriaOpen(null);
            },
            reload: () => {
              setStoredDraft(null);
              setCriteriaError(null);
              setCriteriaStale(false);
              setCriteriaOpen(null);
              grade.reload();
            },
          },
        )
      : null;
  const reportView = saved
    ? buildReportTemplateView(
        {
          text: templateDraft ?? saved.report.template ?? '',
          exportsPath: storage.data.rows.find((row) => row.id === 'exports')?.path,
        },
        { setText: (text) => typeTemplate(text), useSample: () => typeTemplate(GRADE_REPORT_SAMPLE, true) },
      )
    : null;
  const view = buildSettingsView(
    {
      settings: settings.data,
      storage: storage.data,
      teams: teams.data,
      integrations: integrations.data,
      address,
      grade: grade.data && {
        criteria: grade.data.criteria,
        isSample: grade.data.criteriaIsSample,
        template: grade.data.report.template,
      },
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
          criteria={criteriaView}
          report={reportView}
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

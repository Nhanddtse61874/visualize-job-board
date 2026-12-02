import type { BoardScope, JiraBoard, JiraDescription } from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAppInfo } from '../../app/AppInfo';
import { useModules } from '../../app/modules';
import { AssignDialog, type AssignTarget } from '../../components/assign/AssignDialog';
import { api } from '../../lib/api';
import { useEvent } from '../../lib/realtime';
import { useResource } from '../../lib/use-resource';
import { JiraContent } from './JiraContent';
import {
  buildJiraView,
  EMPTY_FILTERS,
  type DescriptionState,
  type JiraActions,
  type JiraFilters,
  type JiraUiState,
} from './jira.view';

const FILTER_NAMES = Object.keys(EMPTY_FILTERS) as (keyof JiraFilters)[];

/** "Jira": the board of the chosen scope; filters and the open ticket live in the URL. */
export function JiraPage() {
  const { now } = useAppInfo();
  const { theme } = useModules();
  const [params, setParams] = useSearchParams();
  const scope: BoardScope = params.get('scope') === 'project' ? 'project' : 'mine';
  const { data, reload } = useResource<JiraBoard>(`/api/jira-board?scope=${scope}`);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [description, setDescription] = useState<DescriptionState | null>(null);
  const [assigning, setAssigning] = useState<AssignTarget | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEvent('jira.changed', reload);
  useEvent('agent-runs.changed', reload);

  const ui: JiraUiState = useMemo(
    () =>
      ({
        ...Object.fromEntries(FILTER_NAMES.map((name) => [name, params.get(name) ?? ''])),
        sel: params.get('ticket') ?? '',
        collapsed,
        view: params.get('view') === 'board' ? 'board' : 'list',
      }) as JiraUiState,
    [params, collapsed],
  );

  const update = useCallback(
    (change: Record<string, string | null>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [name, value] of Object.entries(change)) {
            if (value) next.set(name, value);
            else next.delete(name);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  // The description is read when the panel opens on a ticket.
  useEffect(() => {
    const key = ui.sel;
    if (!key) {
      setDescription(null);
      return;
    }
    // Changing ticket (or closing the panel) aborts the description still being read.
    const controller = new AbortController();
    setDescription({ key, loading: true, text: null, error: null });
    api
      .get<JiraDescription>(`/api/jira/issues/${encodeURIComponent(key)}/description`, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted)
          setDescription({ key, loading: false, text: result.description, error: null });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof Error ? error.message : 'Không đọc được mô tả từ Jira';
        setDescription({ key, loading: false, text: null, error: message });
      });
    return () => controller.abort();
  }, [ui.sel]);

  const actions = useMemo<JiraActions>(
    () => ({
      setScope: (next) => update({ scope: next === 'project' ? 'project' : null, who: null }),
      setFilter: (name, value) => update({ [name]: value }),
      clearFilters: () => update(Object.fromEntries(FILTER_NAMES.map((name) => [name, null]))),
      select: (key) => {
        if (key && !ui.sel) opener.current = document.activeElement as HTMLElement | null;
        update({ ticket: key });
      },
      toggle: (key) => setCollapsed((current) => ({ ...current, [key]: !current[key] })),
      setView: (next) => update({ view: next === 'board' ? 'board' : null }),
      setFolded: (keys) => setCollapsed(Object.fromEntries(keys.map((key) => [key, true]))),
      assign: (key) => setAssigning({ source: 'jira', ref: key }),
      openSession: (sessionId) => {
        void api.post(`/api/sessions/${encodeURIComponent(sessionId)}/open`).catch(() => undefined);
      },
    }),
    [update, ui.sel],
  );

  // Focus moves into the panel once it is drawn, and back to what opened it when it closes.
  const panelOpen = Boolean(data && ui.sel && data.tickets.some((ticket) => ticket.key === ui.sel));
  useEffect(() => {
    if (panelOpen) {
      closeRef.current?.focus();
    } else if (opener.current) {
      // The opener may be gone when the view changed (list <-> board) while the panel was open.
      if (opener.current.isConnected) opener.current.focus();
      opener.current = null;
    }
  }, [panelOpen, ui.sel]);

  // Esc closes the panel, unless the "Giao cho agent" dialog is open on top of it.
  useEffect(() => {
    if (!ui.sel || assigning) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') actions.select(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ui.sel, assigning, actions]);

  const closeAssign = useCallback(() => {
    setAssigning(null);
    reload();
  }, [reload]);

  if (!data) return null;
  return (
    <>
      <JiraContent
        v={buildJiraView(data, ui, now(), actions, description, theme === 'chibi')}
        closeRef={closeRef}
      />
      {assigning && <AssignDialog target={assigning} onClose={closeAssign} />}
    </>
  );
}

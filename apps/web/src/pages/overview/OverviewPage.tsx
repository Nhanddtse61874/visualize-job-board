import type { Overview, OverviewAction } from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppInfo } from '../../app/AppInfo';
import { useModules } from '../../app/modules';
import { api } from '../../lib/api';
import { AssignDialog, type AssignTarget } from '../../components/assign/AssignDialog';
import { useJiraSync } from '../../lib/use-jira-sync';
import { useEvent } from '../../lib/realtime';
import { useResource } from '../../lib/use-resource';
import { OverviewContent } from './OverviewContent';
import { buildOverviewView, type OverviewActions, type OverviewUiState } from './overview.view';

const MINUTE_MS = 60_000;
const ASSISTANT_INPUT = 'assistant-input';

function focusAssistantInput(): void {
  const input = document.getElementById(ASSISTANT_INPUT);
  input?.scrollIntoView({ block: 'center' });
  input?.focus();
}

/** "Tổng quan": loads the composed data, keeps it current, and turns actions into API calls. */
export function OverviewPage() {
  const { now, demo } = useAppInfo();
  const modules = useModules();
  const navigate = useNavigate();
  const { data, setData, reload } = useResource<Overview>('/api/overview');
  const [ui, setUi] = useState<OverviewUiState>({ search: '', todoDraft: '', assistantDraft: '' });
  const [, setTick] = useState(0);
  const jiraSync = useJiraSync();
  const [assigning, setAssigning] = useState<AssignTarget | null>(null);
  const closeAssign = useCallback(() => setAssigning(null), []);

  useEvent('overview.changed', reload);

  // The header clock, the "BÂY GIỜ" marker and "sau N phút" follow the time.
  useEffect(() => {
    if (demo) return;
    const timer = setInterval(() => {
      setTick((value) => value + 1);
      reload();
    }, MINUTE_MS);
    return () => clearInterval(timer);
  }, [demo, reload]);

  const actions = useMemo<OverviewActions>(() => {
    const post = (url: string, body?: unknown): Promise<void> =>
      api
        .post(url, body)
        .then(reload)
        .catch(() => undefined);
    const ask = (text: string): void => {
      const question = text.trim();
      if (!question) return;
      void post('/api/assistant/ask', { text: question });
      focusAssistantInput();
    };
    const run = (action: OverviewAction): void => {
      if (action.ask) ask(action.ask);
      else if (action.show) {
        void post('/api/assistant/show', { text: action.show });
        focusAssistantInput();
      } else if (action.link?.startsWith('/')) void navigate(action.link);
      else if (action.link) window.open(action.link, '_blank', 'noopener,noreferrer');
    };
    return {
      setSearch: (search) => setUi((state) => ({ ...state, search })),
      submitSearch: () =>
        setUi((state) => {
          if (state.search.trim()) ask(`Tìm: ${state.search.trim()}`);
          return { ...state, search: '' };
        }),
      setTodoDraft: (todoDraft) => setUi((state) => ({ ...state, todoDraft })),
      addTodo: () =>
        setUi((state) => {
          const text = state.todoDraft.trim();
          if (!text) return state;
          api
            .post<Overview>('/api/overview/todos', { text })
            .then(setData)
            .catch(() => undefined);
          return { ...state, todoDraft: '' };
        }),
      setAssistantDraft: (assistantDraft) => setUi((state) => ({ ...state, assistantDraft })),
      sendToAssistant: () =>
        setUi((state) => {
          ask(state.assistantDraft);
          return { ...state, assistantDraft: '' };
        }),
      ask,
      run,
      markNotificationsRead: () => void post('/api/notifications/read-all'),
      focusAssistant: focusAssistantInput,
      confirmDispatch: (id) => void post(`/api/assistant/dispatch/${id}/confirm`),
      assign: setAssigning,
      // An item that is already gone (closed in another tab) just disappears on the reload.
      dismissAttention: (id) =>
        void api.post<Overview>('/api/overview/attention/dismiss', { id }).then(setData).catch(reload),
      editDispatch: (id) => {
        const ticket = data?.assistant.messages.find((message) => message.id === id)?.dispatch?.ticket;
        void post(`/api/assistant/dispatch/${id}/cancel`);
        setUi((state) => ({ ...state, assistantDraft: `Sửa kế hoạch cho ${ticket ?? 'ticket'}: ` }));
        focusAssistantInput();
      },
    };
  }, [data, navigate, reload, setData]);

  if (!data) return null;
  return (
    <>
      <OverviewContent
        v={buildOverviewView(
          data,
          ui,
          now(),
          actions,
          demo ? null : jiraSync,
          modules.on,
          modules.theme === 'chibi',
        )}
      />
      {assigning && <AssignDialog target={assigning} onClose={closeAssign} />}
    </>
  );
}

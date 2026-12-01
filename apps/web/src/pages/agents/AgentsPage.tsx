import type { SessionChatMessage } from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppInfo } from '../../app/AppInfo';
import { useModules } from '../../app/modules';
import { api } from '../../lib/api';
import { useEvent, useReconnect } from '../../lib/realtime';
import { AgentsContent } from './AgentsContent';
import {
  INITIAL_AGENTS_STATE,
  buildAgentsView,
  selectionOf,
  type AgentsActions,
  type AgentsState,
} from './agents.view';
import { useAgentRuns } from './use-agent-runs';

const phaseUrl = (runId: string, phase: number): string =>
  `/api/agent-runs/${encodeURIComponent(runId)}/phases/${phase}`;

const NO_MESSAGES: SessionChatMessage[] = [];

/** The conversation of one phase; read again whenever the server says sessions or runs changed. */
function usePhaseChat(url: string | null) {
  const [chat, setChat] = useState<{ url: string; messages: SessionChatMessage[] } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    let active = true;
    api
      .get<SessionChatMessage[]>(`${url}/chat`)
      .then((messages) => {
        if (active) setChat({ url, messages });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [url, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEvent('agent-runs.changed', reload);
  useEvent('sessions.changed', reload);
  useReconnect(reload);

  const show = useCallback((target: string, messages: SessionChatMessage[]) => {
    setChat({ url: target, messages });
  }, []);
  return { messages: chat && chat.url === url ? chat.messages : NO_MESSAGES, show, reload };
}

/** "Agent & phase": loads the runs, keeps the selection, turns the two actions into API calls. */
export function AgentsPage() {
  const { now } = useAppInfo();
  const { theme } = useModules();
  const overview = useAgentRuns();
  const [state, setState] = useState<AgentsState>(INITIAL_AGENTS_STATE);

  const selection = overview ? selectionOf(overview.runs, state) : null;
  const selectedPhase = selection?.run.phases[selection.phase];
  const hasSession =
    selectedPhase !== undefined && selectedPhase.st !== 'pending' && selectedPhase.st !== 'skipped';
  const chatUrl = selection && hasSession ? phaseUrl(selection.run.id, selection.phase) : null;
  const { messages, show, reload } = usePhaseChat(chatUrl);

  const actions = useMemo<AgentsActions>(
    () => ({
      setState: (patch) => setState((current) => ({ ...current, ...patch })),
      send: (runId, phase, text) => {
        const url = phaseUrl(runId, phase);
        api
          .post<SessionChatMessage[]>(`${url}/messages`, { text })
          .then((next) => show(url, next))
          .catch(reload);
      },
      openSession: (runId, phase) => {
        api.post(`${phaseUrl(runId, phase)}/open-session`).catch(() => undefined);
      },
      approve: (runId, phase) => {
        api.post(`${phaseUrl(runId, phase)}/approve`).catch(() => undefined);
      },
    }),
    [show, reload],
  );

  if (!overview) return null;
  const view = buildAgentsView(
    { overview, chat: messages, now: now(), chibi: theme === 'chibi' },
    state,
    actions,
  );
  return <AgentsContent v={view} />;
}

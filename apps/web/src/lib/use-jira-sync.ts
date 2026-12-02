import type { IntegrationStatus, SyncStatus } from '@dev-cockpit/shared';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useEvent, useReconnect } from './realtime';

export interface JiraSync {
  /** Time of the last successful read, or null when Jira never synced. */
  lastSyncAt: string | null;
  /** Why the last read failed; null while Jira works. */
  problem: string | null;
  syncing: boolean;
  /** "Đồng bộ ngay": reads the tickets now. */
  sync: () => void;
}

const PROBLEM_FALLBACK = 'Không đọc được ticket từ Jira';

/** State of the Jira sync and the "Đồng bộ ngay" action, shared by the Overview and the sync footer. */
export function useJiraSync(): JiraSync {
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const fromSync = useCallback((list: SyncStatus[]) => {
    setLastSyncAt(list.find((source) => source.id === 'jira')?.lastSyncAt ?? null);
  }, []);
  const fromIntegrations = useCallback((list: IntegrationStatus[]) => {
    const jira = list.find((item) => item.id === 'jira');
    setProblem(jira && jira.state !== 'ok' ? (jira.detail ?? PROBLEM_FALLBACK) : null);
  }, []);

  const [version, setVersion] = useState(0);
  useReconnect(() => setVersion((value) => value + 1));

  useEffect(() => {
    let active = true;
    api
      .get<SyncStatus[]>('/api/sync-status')
      .then((list) => active && fromSync(list))
      .catch(() => undefined);
    api
      .get<IntegrationStatus[]>('/api/integrations')
      .then((list) => active && fromIntegrations(list))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [fromSync, fromIntegrations, version]);

  useEvent('sync.changed', fromSync);
  useEvent('integrations.changed', fromIntegrations);

  const sync = useCallback(() => {
    setSyncing(true);
    api
      .post('/api/jira/refresh', {})
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : PROBLEM_FALLBACK))
      .finally(() => setSyncing(false));
  }, []);

  return { lastSyncAt, problem, syncing, sync };
}

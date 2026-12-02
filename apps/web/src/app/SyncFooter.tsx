import type { ModuleId, SyncStatus } from '@dev-cockpit/shared';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { css } from '../lib/css';
import { useEvent, useReconnect } from '../lib/realtime';
import { formatRelative } from '../lib/relative-time';
import { useJiraSync } from '../lib/use-jira-sync';
import { useAppInfo } from './AppInfo';
import { useModules } from './modules';

/** The module of a data source; its line disappears while the module is off. */
const SOURCE_MODULE: Partial<Record<string, ModuleId>> = { jira: 'jira', cal: 'meetings', hooks: 'agents' };

const REFRESH_MS = 30_000;
const DOT = 'width:7px;height:7px;border-radius:50%;background:';
const SOURCE_BUTTON =
  'display:flex;align-items:center;gap:8px;width:100%;padding:0;background:none;border:0;color:inherit;font:inherit;font-size:12px;text-align:left;cursor:pointer';

function describe(source: SyncStatus, now: Date): string {
  if (source.realtime) return `${source.label} · realtime`;
  return `${source.label} · ${source.lastSyncAt ? formatRelative(source.lastSyncAt, now) : 'chưa đồng bộ'}`;
}

/** Last sync of each data source, at the bottom of the navigation on Overview. */
export function SyncFooter() {
  const [sources, setSources] = useState<SyncStatus[]>([]);
  // Demo mode freezes the clock at the moment the design depicts.
  const { now: clockNow, demo } = useAppInfo();
  const now = clockNow();
  const jira = useJiraSync();
  const modules = useModules();
  // Re-rendering is enough to move "N phút trước" forward.
  const [, setTick] = useState(0);
  const [version, setVersion] = useState(0);
  useReconnect(() => setVersion((value) => value + 1));

  useEffect(() => {
    let active = true;
    api
      .get<SyncStatus[]>('/api/sync-status')
      .then((list) => {
        if (!active) return;
        setSources(list);
      })
      .catch(() => undefined);
    const timer = setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [version]);

  useEvent('sync.changed', setSources);

  if (sources.length === 0) return null;
  return (
    <div
      style={css(
        'margin-top:auto;padding:16px 12px 4px;display:flex;flex-direction:column;gap:9px;font-size:12px;color:#8A93A2',
      )}
    >
      {sources
        .filter((source) => {
          const module = SOURCE_MODULE[source.id];
          return module === undefined || modules.on[module];
        })
        .map((source) => {
          const synced = source.realtime || source.lastSyncAt !== null;
          const pulse = source.realtime ? ';animation:dcpulseg 1.6s ease-out infinite' : '';
          const dot = <span style={css(DOT + (synced ? '#5FD49C' : '#6B7385') + pulse)} />;
          // Jira can be read again from here ("Đồng bộ ngay"); not in demo mode, which never reads Jira.
          if (source.id === 'jira' && !demo) {
            return (
              <button
                key={source.id}
                type="button"
                onClick={jira.sync}
                disabled={jira.syncing}
                title={jira.problem ?? 'Đồng bộ ngay'}
                aria-label={`${describe(source, now)} · Đồng bộ ngay`}
                style={css(SOURCE_BUTTON + (jira.problem ? ';color:#F2B33D' : ''))}
              >
                {dot}
                {jira.syncing ? `${source.label} · đang đồng bộ…` : describe(source, now)}
                {!jira.syncing && <span style={css('margin-left:auto;color:#7FB2FF')}>↻</span>}
              </button>
            );
          }
          return (
            <div key={source.id} style={css('display:flex;align-items:center;gap:8px')}>
              {dot}
              {describe(source, now)}
            </div>
          );
        })}
    </div>
  );
}

import type { SyncStatus } from '@dev-cockpit/shared';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { css } from '../lib/css';
import { useEvent } from '../lib/realtime';
import { formatRelative } from '../lib/relative-time';
import { useAppInfo } from './AppInfo';

const REFRESH_MS = 30_000;
const DOT = 'width:7px;height:7px;border-radius:50%;background:';

function describe(source: SyncStatus, now: Date): string {
  if (source.realtime) return `${source.label} · realtime`;
  return `${source.label} · ${source.lastSyncAt ? formatRelative(source.lastSyncAt, now) : 'chưa đồng bộ'}`;
}

/** Last sync of each data source, at the bottom of the navigation on Overview. */
export function SyncFooter() {
  const [sources, setSources] = useState<SyncStatus[]>([]);
  // Demo mode freezes the clock at the moment the design depicts.
  const now = useAppInfo().now();
  // Re-rendering is enough to move "N phút trước" forward.
  const [, setTick] = useState(0);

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
  }, []);

  useEvent('sync.changed', setSources);

  if (sources.length === 0) return null;
  return (
    <div
      style={css(
        'margin-top:auto;padding:16px 12px 4px;display:flex;flex-direction:column;gap:9px;font-size:12px;color:#8A93A2',
      )}
    >
      {sources.map((source) => {
        const synced = source.realtime || source.lastSyncAt !== null;
        const pulse = source.realtime ? ';animation:dcpulseg 1.6s ease-out infinite' : '';
        return (
          <div key={source.id} style={css('display:flex;align-items:center;gap:8px')}>
            <span style={css(DOT + (synced ? '#5FD49C' : '#6B7385') + pulse)} />
            {describe(source, now)}
          </div>
        );
      })}
    </div>
  );
}

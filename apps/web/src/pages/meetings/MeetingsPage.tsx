import {
  DEFAULT_MEETING_SORT,
  type Meeting,
  type MeetingDetail,
  type MeetingsPage as MeetingsListPage,
} from '@dev-cockpit/shared';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppInfo } from '../../app/AppInfo';
import { PAGE_TITLE_STYLE, PageMain } from '../../components/PageMain';
import { api } from '../../lib/api';
import { css } from '../../lib/css';
import { useEvent } from '../../lib/realtime';
import { useResource } from '../../lib/use-resource';
import { MeetingsContent } from './MeetingsContent';
import {
  MAX_UPLOAD_BYTES,
  PAGE_SIZE,
  buildMeetingsView,
  currentWeekStart,
  type MeetingsActions,
  type MeetingsUi,
} from './meetings.view';

const MINUTE_MS = 60_000;

/**
 * Loads `url` and reads it again whenever the meetings change: `meetings.changed` carries the
 * overview, and everything else the screen shows is a query that depends on what the user picked.
 * The previous answer stays on screen while the next one loads.
 */
function useMeetingsQuery<T>(url: string | null, onMissing?: () => void): T | null {
  const [data, setData] = useState<T | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    let active = true;
    api
      .get<T>(url)
      .then((next) => {
        if (active) setData(next);
      })
      .catch(() => {
        if (active) onMissing?.();
      });
    return () => {
      active = false;
    };
    // `onMissing` is only called, never a reason to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, version]);

  useEvent('meetings.changed', () => setVersion((value) => value + 1));
  return url ? data : null;
}

/** The file as base64, the form the upload endpoint takes. */
async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary);
}

/**
 * The number of meetings waiting for a log, next to "Lịch họp" in the main navigation. The design
 * shows it on this screen only, so the page adds it to the navigation link while it is mounted.
 */
function NavPendingBadge({ count }: { count: string }) {
  const [link, setLink] = useState<Element | null>(null);
  useEffect(() => {
    setLink(document.querySelector('nav.dc-nav a[href="/meetings"]'));
  }, []);
  if (!link) return null;
  return createPortal(
    <span
      style={css(
        'margin-left: auto; font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: rgba(242,179,61,0.16); color: #F2B33D',
      )}
    >
      {count}
    </span>,
    link,
  );
}

/** "Lịch họp": loads the data, turns user actions into API calls, and renders the design. */
export function MeetingsPage() {
  const { now } = useAppInfo();
  const [ui, setUiState] = useState<MeetingsUi>(() => ({
    weekStart: currentWeekStart(now()),
    selected: null,
    filter: 'all',
    logTab: 'full',
    asking: null,
    noting: null,
    noteText: '',
    sort: DEFAULT_MEETING_SORT,
    page: null,
    q: '',
    from: '',
    to: '',
    notice: null,
  }));
  // The app's clock (frozen in demo mode) arrives after the first render: the calendar follows the
  // current week until the user browses to another one.
  const [weekTouched, setWeekTouched] = useState(false);
  const weekStart = weekTouched ? ui.weekStart : currentWeekStart(now());

  // Keeps the "now" line and the current week moving while the screen stays open.
  const [, setMinute] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setMinute((value) => value + 1), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);

  const overview = useResource('/api/meetings/overview', 'meetings.changed');
  const selectedId = ui.selected ?? overview.data?.focusId ?? null;

  const listUrl = useMemo(() => {
    const query = new URLSearchParams({ filter: ui.filter, sort: ui.sort, size: String(PAGE_SIZE) });
    if (ui.page !== null) query.set('page', String(ui.page));
    if (ui.q.trim()) query.set('q', ui.q.trim());
    if (ui.from) query.set('from', ui.from);
    if (ui.to) query.set('to', ui.to);
    return `/api/meetings?${query.toString()}`;
  }, [ui.filter, ui.sort, ui.page, ui.q, ui.from, ui.to]);

  const week = useMeetingsQuery<Meeting[]>(`/api/meetings/week?start=${weekStart}`);
  const list = useMeetingsQuery<MeetingsListPage>(listUrl);
  const detail = useMeetingsQuery<MeetingDetail>(
    selectedId ? `/api/meetings/${encodeURIComponent(selectedId)}` : null,
    // The meeting left the calendar: fall back to the one the server suggests.
    () => setUiState((current) => (current.selected ? { ...current, selected: null } : current)),
  );

  const actions = useMemo<MeetingsActions>(() => {
    const setUi = (patch: Partial<MeetingsUi>): void => {
      if (patch.weekStart !== undefined) setWeekTouched(true);
      setUiState((current) => ({ ...current, ...patch }));
    };
    // The server answers with the meeting's new state and announces it to every open screen.
    // A refusal is stored on the meeting and shown in its message box, so nothing is done with it here.
    const post = (url: string, body?: unknown): void => {
      setUi({ notice: null });
      api.post(url, body).catch(() => undefined);
    };
    const of = (id: string, action: string): string => `/api/meetings/${encodeURIComponent(id)}/${action}`;
    return {
      setUi,
      fetchAll: () => post('/api/meetings/fetch-all'),
      fetchOne: (id) => post(of(id, 'fetch')),
      upload: (id, file) => {
        if (file.size > MAX_UPLOAD_BYTES) {
          setUi({ selected: id, notice: { id, text: 'File transcript lớn hơn 5 MB' } });
          return;
        }
        setUi({ notice: null });
        void toBase64(file)
          .then((content) => api.post(of(id, 'upload'), { name: file.name, content }))
          .catch(() => undefined);
      },
      skip: (id) => post(of(id, 'skip')),
      saveNote: (id, text) => {
        setUi({ notice: null });
        api
          .post(of(id, 'note'), { text })
          .then(() => setUi({ noting: null, logTab: 'summary' }))
          .catch(() => undefined);
      },
      reopen: (id) => post(of(id, 'reopen')),
    };
  }, []);

  // Until every answer is in (and is what it should be), only the title shows. That includes the first
  // meeting of the detail panel, so the panel never flashes its empty state.
  const ready =
    overview.data &&
    'counts' in overview.data &&
    Array.isArray(week) &&
    list &&
    Array.isArray(list.items) &&
    (!selectedId || (detail && 'meeting' in detail));
  if (!ready || !overview.data || !week || !list) {
    return (
      <PageMain>
        <header>
          <h1 style={css(PAGE_TITLE_STYLE)}>Lịch họp</h1>
        </header>
      </PageMain>
    );
  }
  const view = buildMeetingsView(
    { overview: overview.data, week, list, detail, now: now() },
    { ...ui, weekStart },
    actions,
  );
  return (
    <>
      <MeetingsContent v={view} />
      {view.hasPending && <NavPendingBadge count={view.pendingCount} />}
    </>
  );
}

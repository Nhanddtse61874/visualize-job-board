import { periodOf, type GradeSources, type GradeState } from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAppInfo } from '../../app/AppInfo';
import { ApiError, api } from '../../lib/api';
import { useEvent } from '../../lib/realtime';
import { useResource } from '../../lib/use-resource';
import { GradeContent } from './GradeContent';
import { INITIAL_GRADE_UI, buildGradeView, type GradeActions, type GradeUiState } from './grade.view';

const NO_SOURCES: GradeSources = { plan: [], log: [], note: [] };
/** A note is saved this long after the last keystroke (a topic note and a requirement note alike). */
const NOTE_SAVE_MS = 400;

/** "Grade roles": loads the state, keeps it current, and turns actions into API calls. */
export function GradePage() {
  const { now } = useAppInfo();
  const grade = useResource('/api/grade', 'grade.changed');
  const logs = useResource('/api/logs', 'logs.changed');
  const [ui, setUi] = useState<GradeUiState>(INITIAL_GRADE_UI);
  const navigate = useNavigate();

  const linkPeriod = ui.linkPeriod ?? grade.data?.period.id ?? periodOf(now()).id;
  const sources = useResource<GradeSources>(`/api/grade/sources?period=${linkPeriod}`);
  const reloadSources = sources.reload;
  // Used sources leave the list, and new files in the logs folder join it.
  useEvent('logs.changed', reloadSources);

  // An agent job can finish, and announce its result, before the answer to the request that started
  // it arrives; that older answer must not replace the newer state.
  const newestRev = useRef(0);
  useEvent('grade.changed', (state) => {
    newestRev.current = Math.max(newestRev.current, state.rev);
    reloadSources();
  });
  const setData = grade.setData;
  const setGrade = useCallback(
    (next: GradeState): void => {
      if (next.rev < newestRev.current) return;
      newestRev.current = next.rev;
      setData(next);
    },
    [setData],
  );
  /** Notes typed but not saved yet, by `note:<topic id>` or `req:<requirement key>`. */
  const pendingSaves = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; flush: () => void }>());

  /** Saves `save` after the last keystroke; typing again in the same note starts the wait over. */
  const saveLater = useCallback((id: string, save: () => void): void => {
    const pending = pendingSaves.current;
    const previous = pending.get(id);
    if (previous) clearTimeout(previous.timer);
    const flush = (): void => {
      const entry = pending.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(id);
      save();
    };
    pending.set(id, { timer: setTimeout(flush, NOTE_SAVE_MS), flush });
  }, []);

  // Leaving the screen saves what is still being typed.
  useEffect(() => {
    const pending = pendingSaves.current;
    return () => {
      for (const entry of [...pending.values()]) entry.flush();
    };
  }, []);

  const actions = useMemo<GradeActions>(() => {
    const change = (change: Partial<GradeUiState>): void => setUi((state) => ({ ...state, ...change }));
    const send = (request: Promise<GradeState>, after?: (state: GradeState) => void): void => {
      request
        .then((state) => {
          setGrade(state);
          after?.(state);
        })
        .catch(() => undefined);
    };
    const member = (id: string): string => `/api/grade/members/${encodeURIComponent(id)}`;
    return {
      setUi: change,
      addMember: (name, track, level) =>
        send(api.post<GradeState>('/api/grade/members', { name, track, level }), (state) => {
          const added = state.members.at(-1);
          if (added) change({ member: added.id });
        }),
      setWindow: (memberId, levels) => send(api.put<GradeState>(`${member(memberId)}/window`, { levels })),
      setScore: (memberId, topicId, score) =>
        send(api.put<GradeState>(`${member(memberId)}/scores/${encodeURIComponent(topicId)}`, score)),
      setNote: (topicId, text) => {
        setUi((state) => ({ ...state, noteDrafts: { ...state.noteDrafts, [topicId]: text } }));
        saveLater(`note:${topicId}`, () => {
          api
            .put<GradeState>(`/api/grade/notes/${encodeURIComponent(topicId)}`, { text })
            .then(setGrade)
            .catch(() => undefined);
        });
      },
      setReqNote: (key, text) => {
        setUi((state) => ({ ...state, reqNoteDrafts: { ...state.reqNoteDrafts, [key]: text } }));
        saveLater(`req:${key}`, () => {
          api
            .put<GradeState>('/api/grade/req-notes', { key, text })
            .then((state) => {
              setGrade(state);
              // The saved note shows from now on, so a note the agent maps later is not hidden by this draft.
              setUi((current) => {
                if (current.reqNoteDrafts[key] !== text) return current;
                const rest = { ...current.reqNoteDrafts };
                delete rest[key];
                return { ...current, reqNoteDrafts: rest };
              });
            })
            .catch(() => undefined);
        });
      },
      setMember: (memberId, change) => send(api.patch<GradeState>(member(memberId), change)),
      exportReport: () => {
        change({ reportNote: null });
        api
          .post<{ path: string }>('/api/grade/report')
          .then(({ path }) => change({ reportNote: { ok: true, text: 'Đã xuất ' + path } }))
          .catch((error: unknown) =>
            change({
              reportNote: {
                ok: false,
                text: error instanceof ApiError ? error.message : 'Không xuất được báo cáo',
              },
            }),
          );
      },
      openReportSettings: () => {
        void navigate('/settings?open=grade');
      },
      runEval: () => send(api.post<GradeState>('/api/grade/evaluate')),
      acceptProposal: (topicId) =>
        send(api.post<GradeState>(`/api/grade/proposals/${encodeURIComponent(topicId)}/accept`)),
      dismissProposal: (topicId) =>
        send(api.post<GradeState>(`/api/grade/proposals/${encodeURIComponent(topicId)}/dismiss`)),
      acceptAll: () => send(api.post<GradeState>('/api/grade/proposals/accept-all')),
      sendThread: (key, text) => send(api.post<GradeState>('/api/grade/threads', { key, text })),
      requestMap: (key) => send(api.post<GradeState>('/api/grade/threads/map', { key })),
      extract: (memberId) => send(api.post<GradeState>(`${member(memberId)}/extract`)),
      saveExtract: (memberId, items) =>
        send(api.post<GradeState>(`${member(memberId)}/extract/save`, { items })),
      dismissExtract: (memberId) => send(api.delete<GradeState>(`${member(memberId)}/extract`)),
      classify: () => send(api.post<GradeState>('/api/grade/classify-inbox')),
      addAction: (period, type, src) =>
        send(api.post<GradeState>('/api/grade/actions', { period, type, src }), (state) => {
          const added = state.links[period]?.at(-1);
          if (added) change({ selAct: added.id });
          reloadSources();
        }),
      removeAction: (id) =>
        send(api.delete<GradeState>(`/api/grade/actions/${encodeURIComponent(id)}`), reloadSources),
      setStepTopic: (stepId, topic) =>
        send(api.put<GradeState>(`/api/grade/steps/${encodeURIComponent(stepId)}/topic`, { topic })),
    };
  }, [navigate, reloadSources, saveLater, setGrade]);

  if (!grade.data || !logs.data) return null;
  return (
    <GradeContent v={buildGradeView(grade.data, logs.data, sources.data ?? NO_SOURCES, ui, now(), actions)} />
  );
}

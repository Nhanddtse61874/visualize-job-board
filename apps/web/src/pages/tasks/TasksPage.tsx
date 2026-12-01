import {
  PLAN_IMPORT_MAX_CHARS,
  PLAN_IMPORT_TOO_LARGE,
  type ProposalDraft,
  type TasksBoard,
  type TasksCreated,
} from '@dev-cockpit/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppInfo } from '../../app/AppInfo';
import { ApiError, api } from '../../lib/api';
import { useEvent, useReconnect } from '../../lib/realtime';
import { pageShowingNewest } from '../../lib/sort';
import { useResource } from '../../lib/use-resource';
import { TasksContent } from './TasksContent';
import { createItemSaver } from './item-saver';
import { LatestSaver } from './latest-saver';
import { INITIAL_TASKS_UI, buildTasksView, type TasksActions, type TasksUi } from './tasks.view';

const taskUrl = (taskId: string, rest = ''): string => `/api/tasks/${encodeURIComponent(taskId)}${rest}`;
const EMPTY_BOARD: TasksBoard = { rev: 0, groups: [] };

/** Offers `text` to the browser as a file download. */
function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** "Việc cá nhân & Plan": loads the board, turns user actions into API calls, and renders the design. */
export function TasksPage() {
  const { now } = useAppInfo();
  const settings = useResource('/api/settings', 'settings.changed');
  const [board, setBoard] = useState<TasksBoard | null>(null);
  const [ui, setUi] = useState<TasksUi>(INITIAL_TASKS_UI);

  // The answer to a request can arrive after a newer realtime event (the Planner finishing); keep the newest.
  const accept = useCallback((answer: TasksBoard): void => {
    // An answer without groups (nothing stored yet, or not a board at all) shows as the empty screen.
    const next = Array.isArray(answer?.groups) ? answer : EMPTY_BOARD;
    setBoard((current) => (current && current.rev > next.rev ? current : next));
  }, []);
  // Events sent while the connection was down are gone (a Planner run the server restarted on shows as running
  // for good): the board is read again once the connection is back.
  const [version, setVersion] = useState(0);
  useReconnect(() => setVersion((value) => value + 1));
  useEffect(() => {
    let active = true;
    api
      .get<TasksBoard>('/api/tasks')
      .then((next) => {
        if (active) accept(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [accept, version]);
  useEvent('tasks.changed', accept);

  const actions = useMemo<TasksActions>(() => {
    const set = (change: Partial<TasksUi>): void => setUi((current) => ({ ...current, ...change }));
    const run = (request: Promise<TasksBoard>, after?: () => void): void => {
      request
        .then((next) => {
          accept(next);
          after?.();
        })
        .catch(() => undefined);
    };
    const saveItem = createItemSaver({
      accept,
      update: (change) => setUi(change),
    });
    const itemMessage = (error: unknown): string =>
      error instanceof ApiError ? error.message : 'Không lưu được mục';
    const create = (request: Promise<TasksCreated>, after: (id: string) => void): void => {
      request
        .then((created) => {
          accept(created.board);
          after(created.id);
        })
        .catch(() => undefined);
    };

    const notes = new LatestSaver<string>(
      (taskId, note) => api.patch<TasksBoard>(taskUrl(taskId), { note }).then(accept),
      // Once the server holds what was typed, the screen reads the note from the board again.
      (taskId, note) =>
        setUi((current) =>
          current.note?.taskId === taskId && current.note.text === note
            ? { ...current, note: null }
            : current,
        ),
    );
    const proposals = new LatestSaver<{ id: string } & ProposalDraft>((taskId, draft) =>
      api.put<TasksBoard>(taskUrl(taskId, '/proposal'), draft).then(accept),
    );

    return {
      set,
      createGroup: (name, kind) =>
        create(api.post<TasksCreated>('/api/task-groups', { name, kind }), (id) =>
          set({ newGroup: '', showNewGroup: false, addingTo: id, newTask: '' }),
        ),
      addTask: (groupId, title) =>
        create(
          api.post<TasksCreated>(`/api/task-groups/${encodeURIComponent(groupId)}/tasks`, { title }),
          (id) =>
            set({ addingTo: null, newTask: '', selected: id, showMd: false, editing: null, adding: null }),
        ),
      setStatus: (taskId, status) => run(api.patch<TasksBoard>(taskUrl(taskId), { status })),
      setNote: (taskId, text) => {
        set({ note: { taskId, text } });
        notes.push(taskId, text);
      },
      addCheck: (taskId, text) => run(api.post<TasksBoard>(taskUrl(taskId, '/checks'), { text })),
      setCheck: (taskId, checkId, done) =>
        run(api.patch<TasksBoard>(taskUrl(taskId, `/checks/${encodeURIComponent(checkId)}`), { done })),
      createPlan: (taskId, template) => run(api.post<TasksBoard>(taskUrl(taskId, '/plan'), { template })),
      importPlan: (taskId, file) => {
        if (file.size > PLAN_IMPORT_MAX_CHARS) {
          set({ importNote: { taskId, text: PLAN_IMPORT_TOO_LARGE } });
          return;
        }
        set({ importNote: null });
        file
          .text()
          .then((content) =>
            api.post<TasksBoard>(taskUrl(taskId, '/plan/import'), { name: file.name, content }),
          )
          .then((next) => {
            // The file replaced the plan: a draft of the proposal that was waiting for it no longer applies.
            proposals.drop(taskId);
            accept(next);
            setUi((current) => ({
              ...current,
              editing: null,
              adding: null,
              histPage: pageShowingNewest(current.histSort),
            }));
          })
          .catch((error: unknown) =>
            set({
              importNote: { taskId, text: error instanceof ApiError ? error.message : 'Không đọc được file' },
            }),
          );
      },
      addItem: (taskId, phase, text) =>
        saveItem(
          () => api.post<TasksBoard>(taskUrl(taskId, '/plan/items'), { phase, text }),
          taskId,
          (current) => (current.adding === phase ? { adding: null, addText: '' } : {}),
          itemMessage,
        ),
      editItem: (taskId, itemId, text) =>
        saveItem(
          () => api.patch<TasksBoard>(taskUrl(taskId, `/plan/items/${encodeURIComponent(itemId)}`), { text }),
          taskId,
          (current) => (current.editing === itemId ? { editing: null, editText: '' } : {}),
          itemMessage,
        ),
      cycleItem: (taskId, itemId) =>
        run(api.post<TasksBoard>(taskUrl(taskId, `/plan/items/${encodeURIComponent(itemId)}/cycle`))),
      removeItem: (taskId, itemId) =>
        run(api.delete<TasksBoard>(taskUrl(taskId, `/plan/items/${encodeURIComponent(itemId)}`))),
      undo: (taskId) => run(api.post<TasksBoard>(taskUrl(taskId, '/plan/undo'))),
      proposeCycle: (taskId) => run(api.post<TasksBoard>(taskUrl(taskId, '/plan/cycle-proposal'))),
      submitLog: (taskId, text) =>
        run(api.post<TasksBoard>(taskUrl(taskId, '/logs'), { text }), () => set({ log: '' })),
      saveProposal: (taskId, proposalId, draft) => {
        set({ draft: { proposalId, ...draft } });
        proposals.push(taskId, { id: proposalId, ...draft });
      },
      refreshProposal: (taskId) => {
        proposals.drop(taskId);
        run(api.post<TasksBoard>(taskUrl(taskId, '/proposal/refresh')));
      },
      dismissProposal: (taskId) => {
        proposals.drop(taskId);
        run(api.delete<TasksBoard>(taskUrl(taskId, '/proposal')));
      },
      applyProposal: (taskId, proposalId, draft) => {
        proposals.drop(taskId);
        run(api.post<TasksBoard>(taskUrl(taskId, '/proposal/apply'), { id: proposalId, ...draft }));
      },
      copyMarkdown: (text) => {
        navigator.clipboard?.writeText(text).catch(() => undefined);
      },
      downloadMarkdown: (name, text) => {
        // Saved into the exports folder on this machine, and handed to the browser as a download.
        api.post('/api/exports', { name, content: text }).catch(() => undefined);
        downloadFile(name, text);
      },
    };
  }, [accept]);

  if (!board || !settings.data) return null;
  const view = buildTasksView({ board, plannerModel: settings.data.models.planner, now: now() }, ui, actions);
  return <TasksContent v={view} />;
}

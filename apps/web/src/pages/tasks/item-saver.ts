import type { TasksBoard } from '@dev-cockpit/shared';
import type { TasksUi } from './tasks.view';

/**
 * Saves a PDCA item (a new one or an edit) one at a time: while a save is pending another click or Enter
 * sends nothing. A refusal keeps the editor open with the reason; a success closes the editor that was
 * saved, and only that one, so an editor opened in the meantime keeps its text.
 */
export function createItemSaver(deps: {
  accept(board: TasksBoard): void;
  update(change: (current: TasksUi) => TasksUi): void;
}) {
  let pending = false;
  return function save(
    send: () => Promise<TasksBoard>,
    taskId: string,
    /** What closes the editor of this item, given what the screen shows when the server has answered. */
    closed: (current: TasksUi) => Partial<TasksUi>,
    message: (error: unknown) => string,
  ): void {
    if (pending) return;
    pending = true;
    send()
      .then((next) => {
        deps.accept(next);
        deps.update((current) => ({ ...current, ...closed(current), itemError: null }));
      })
      .catch((error: unknown) => {
        deps.update((current) => ({ ...current, itemError: { taskId, text: message(error) } }));
      })
      .finally(() => {
        pending = false;
      });
  };
}

import type { TasksBoard } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { createItemSaver } from './item-saver';
import { INITIAL_TASKS_UI, type TasksUi } from './tasks.view';

const BOARD: TasksBoard = { rev: 1, groups: [] };

function harness(start: Partial<TasksUi> = {}) {
  let ui: TasksUi = { ...INITIAL_TASKS_UI, adding: 'P', addText: 'Mục mới', ...start };
  const accept = vi.fn();
  const save = createItemSaver({
    accept,
    update: (change) => {
      ui = change(ui);
    },
  });
  const closeAdd = (current: TasksUi) => (current.adding === 'P' ? { adding: null, addText: '' } : {});
  const message = (error: unknown) => (error instanceof Error ? error.message : 'lỗi');
  return {
    save,
    accept,
    closeAdd,
    message,
    ui: () => ui,
    set: (change: Partial<TasksUi>) => (ui = { ...ui, ...change }),
  };
}

const later = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
};

describe('saving a PDCA item', () => {
  it('sends nothing for a second click or Enter while the first save is pending', async () => {
    const h = harness();
    const first = later<TasksBoard>();
    const send = vi.fn(() => first.promise);
    h.save(send, 't1', h.closeAdd, h.message);
    h.save(send, 't1', h.closeAdd, h.message);
    h.save(send, 't1', h.closeAdd, h.message);
    expect(send).toHaveBeenCalledTimes(1);

    first.resolve(BOARD);
    await vi.waitFor(() => expect(h.ui().adding).toBeNull());
    // Once it has answered the next save goes out.
    h.save(send, 't1', h.closeAdd, h.message);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('closes the saved editor only, not one opened while it was pending', async () => {
    const h = harness();
    const pending = later<TasksBoard>();
    h.save(() => pending.promise, 't1', h.closeAdd, h.message);
    h.set({ adding: 'C', addText: 'Chưa gửi' });
    pending.resolve(BOARD);
    await vi.waitFor(() => expect(h.accept).toHaveBeenCalledWith(BOARD));
    expect(h.ui()).toMatchObject({ adding: 'C', addText: 'Chưa gửi', itemError: null });
  });

  it('keeps the editor open with the reason on a refusal, and lets the user try again', async () => {
    const h = harness();
    h.save(() => Promise.reject(new Error('Mục dài tối đa 3.000 ký tự')), 't1', h.closeAdd, h.message);
    await vi.waitFor(() =>
      expect(h.ui().itemError).toEqual({ taskId: 't1', text: 'Mục dài tối đa 3.000 ký tự' }),
    );
    expect(h.ui()).toMatchObject({ adding: 'P', addText: 'Mục mới' });

    const send = vi.fn(() => Promise.resolve(BOARD));
    h.save(send, 't1', h.closeAdd, h.message);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(h.ui()).toMatchObject({ adding: null, itemError: null }));
  });
});

/** One choice of a "Sắp xếp" select. */
export interface SortOption<T extends string> {
  value: T;
  label: string;
}

/** Lists of past entries (runs, 1on1, daily logs, versions) are shown newest first; the user can flip them. */
export type DateOrder = 'desc' | 'asc';

export const DATE_ORDER_OPTIONS: readonly SortOption<DateOrder>[] = [
  { value: 'desc', label: 'Mới nhất trước' },
  { value: 'asc', label: 'Cũ nhất trước' },
];

/** `items`, which the caller already holds newest first, in the chosen order. */
export function inDateOrder<T>(items: readonly T[], order: DateOrder): T[] {
  return order === 'asc' ? [...items].reverse() : [...items];
}

/** Page that shows the newest entry. The pagers clamp the page into range, so "last" is any large number. */
export function pageShowingNewest(order: DateOrder): number {
  return order === 'asc' ? Number.MAX_SAFE_INTEGER : 0;
}

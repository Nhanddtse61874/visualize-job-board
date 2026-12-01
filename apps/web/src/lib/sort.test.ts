import { describe, expect, it } from 'vitest';
import { inDateOrder, pageShowingNewest } from './sort';

describe('sort helpers', () => {
  it('puts a newest-first list in the chosen order without touching the original', () => {
    const items = [3, 2, 1];
    expect(inDateOrder(items, 'asc')).toEqual([1, 2, 3]);
    expect(inDateOrder(items, 'desc')).toEqual([3, 2, 1]);
    expect(items).toEqual([3, 2, 1]);
  });

  it('shows the page of the newest entry: the first one, or the last one when oldest comes first', () => {
    expect(pageShowingNewest('desc')).toBe(0);
    expect(pageShowingNewest('asc')).toBe(Number.MAX_SAFE_INTEGER);
  });
});

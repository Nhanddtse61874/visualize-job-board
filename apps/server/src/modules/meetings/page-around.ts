export interface PageWindow {
  /** Page returned, 0-based, clamped into range. */
  page: number;
  pages: number;
  /** Index of the first item on the page. */
  start: number;
  /** Index after the last item on the page. */
  end: number;
}

/**
 * Pages of `size` items whose boundaries fall on `anchor`, so that the page opened by default starts at
 * the anchor; when fewer than `size` items follow it, that page is the last `size` items instead.
 * Items before the first boundary form a shorter first page. `page` picks another page (clamped);
 * undefined opens the anchored one.
 */
export function pageAround(total: number, size: number, anchor: number, page?: number): PageWindow {
  if (total <= size) return { page: 0, pages: 1, start: 0, end: total };
  const opensAt = Math.min(Math.max(anchor, 0), total - size);
  const lead = opensAt % size;
  const head = lead > 0 ? 1 : 0;
  const pages = head + Math.ceil((total - lead) / size);
  const opening = head + (opensAt - lead) / size;
  const current = page === undefined ? opening : Math.min(Math.max(page, 0), pages - 1);
  const start = current < head ? 0 : lead + (current - head) * size;
  const end = current < head ? lead : Math.min(total, start + size);
  return { page: current, pages, start, end };
}

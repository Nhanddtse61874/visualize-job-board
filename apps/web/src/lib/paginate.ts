export interface PageInfo {
  /** Current page, clamped into range (0-based). */
  page: number;
  pages: number;
  /** Index of the first item on the page. */
  start: number;
  /** Index after the last item on the page. */
  end: number;
  /** Whether the pager is needed at all. */
  show: boolean;
  /** "Hiển thị 1–5 / 12", as written in the design. */
  info: string;
}

/** PageInfo of a page whose bounds are already known, e.g. computed by the server. */
export function pageInfo(
  page: { page: number; pages: number; start: number; end: number },
  total: number,
): PageInfo {
  return {
    ...page,
    show: page.pages > 1,
    info: `Hiển thị ${total ? page.start + 1 : 0}–${page.end} / ${total}`,
  };
}

export function paginate(total: number, page: number, size: number): PageInfo {
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(page, 0), pages - 1);
  const start = current * size;
  return pageInfo({ page: current, pages, start, end: Math.min(total, start + size) }, total);
}

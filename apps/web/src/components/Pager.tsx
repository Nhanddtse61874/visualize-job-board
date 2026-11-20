import { css } from '../lib/css';
import type { PageInfo } from '../lib/paginate';

const BASE =
  'min-width:32px;height:32px;padding:0 8px;border-radius:8px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;';
const ENABLED = 'background:#161920;color:#C9CED8;border:1px solid #2A2F3A';
const DISABLED = 'background:transparent;color:#4A5160;border:1px solid #232731;cursor:default';
const CURRENT = 'background:#5B9BFF;color:#0B0D11;border:0';

interface PagerButtonsProps {
  info: PageInfo;
  onPage: (page: number) => void;
}

/** "‹ 1 2 3 ›" buttons. The surrounding row differs per screen, so each screen lays it out itself. */
export function PagerButtons({ info, onPage }: PagerButtonsProps) {
  const canPrev = info.page > 0;
  const canNext = info.page < info.pages - 1;
  return (
    <div style={css('display:flex;gap:4px')}>
      <button
        type="button"
        aria-label="Trang trước"
        onClick={() => canPrev && onPage(info.page - 1)}
        style={css(BASE + (canPrev ? ENABLED : DISABLED))}
      >
        ‹
      </button>
      {Array.from({ length: info.pages }, (_, index) => (
        <button
          key={index}
          type="button"
          aria-label={`Trang ${index + 1}`}
          aria-current={index === info.page ? 'page' : 'false'}
          onClick={() => onPage(index)}
          style={css(BASE + (index === info.page ? CURRENT : ENABLED))}
        >
          {index + 1}
        </button>
      ))}
      <button
        type="button"
        aria-label="Trang sau"
        onClick={() => canNext && onPage(info.page + 1)}
        style={css(BASE + (canNext ? ENABLED : DISABLED))}
      >
        ›
      </button>
    </div>
  );
}

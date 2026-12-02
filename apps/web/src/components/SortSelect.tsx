import { css } from '../lib/css';
import type { SortOption } from '../lib/sort';

interface SortSelectProps<T extends string> {
  value: T;
  options: readonly SortOption<T>[];
  onChange: (value: T) => void;
  /** `compact` sits next to DateRangeFilter (32px rows); `regular` in the 36px rows of Lịch họp and "Group & task". */
  size?: 'compact' | 'regular';
  /** Accessible name when a screen shows several of these; it must contain the visible "Sắp xếp". */
  ariaLabel?: string;
}

const LABEL = {
  compact: 'display:flex;flex-direction:column;gap:4px;font-size:10px;color:#8A93A2',
  regular: 'display:flex;flex-direction:column;gap:5px;font-size:11px;color:#8A93A2',
};
const SELECT = {
  compact:
    'height:32px;padding:0 6px;border-radius:8px;background:#0D0F13;border:1px solid #2A2F3A;color:#E7E9EE;font:inherit;font-size:12px;box-sizing:border-box',
  regular:
    'height:36px;padding:0 8px;border-radius:9px;background:#0D0F13;border:1px solid #2A2F3A;color:#E7E9EE;font:inherit;font-size:13px;box-sizing:border-box',
};

/** "Sắp xếp" of a paged list. Renders one inline item for the parent's flex row. */
export function SortSelect<T extends string>({
  value,
  options,
  onChange,
  size = 'compact',
  ariaLabel,
}: SortSelectProps<T>) {
  return (
    <label style={css(LABEL[size])}>
      Sắp xếp
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(event) => {
          const picked = options.find((option) => option.value === event.target.value);
          if (picked) onChange(picked.value);
        }}
        style={css(SELECT[size])}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

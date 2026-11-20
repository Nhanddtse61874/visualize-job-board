import { css } from '../lib/css';

export interface QuickRange {
  label: string;
  from: string;
  to: string;
}

interface DateRangeFilterProps {
  /** ISO dates (yyyy-mm-dd); empty string means no bound. */
  from: string;
  to: string;
  quick: readonly QuickRange[];
  onChange: (from: string, to: string) => void;
  min?: string;
  max?: string;
}

const LABEL = 'display:flex;flex-direction:column;gap:4px;font-size:10px;color:#8A93A2';
const INPUT =
  'height:32px;padding:0 6px;border-radius:8px;background:#0D0F13;border:1px solid #2A2F3A;color:#E7E9EE;font:inherit;font-size:12px;color-scheme:dark;box-sizing:border-box';
const QUICK =
  'height:32px;padding:0 9px;border-radius:8px;font:inherit;font-size:11px;font-weight:600;cursor:pointer;';
const QUICK_ON = 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)';
const QUICK_OFF = 'background:#12141A;color:#C9CED8;border:1px solid #2A2F3A';

/** "Từ ngày / Đến ngày" inputs with quick-pick buttons. Renders inline items for the parent's flex row. */
export function DateRangeFilter({ from, to, quick, onChange, min, max }: DateRangeFilterProps) {
  return (
    <>
      <label style={css(LABEL)}>
        Từ ngày
        <input
          type="date"
          value={from}
          min={min}
          max={max}
          onChange={(event) => onChange(event.target.value, to)}
          style={css(INPUT)}
        />
      </label>
      <label style={css(LABEL)}>
        Đến ngày
        <input
          type="date"
          value={to}
          min={min}
          max={max}
          onChange={(event) => onChange(from, event.target.value)}
          style={css(INPUT)}
        />
      </label>
      {quick.map((range) => {
        const selected = from === range.from && to === range.to;
        return (
          <button
            key={range.label}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(range.from, range.to)}
            style={css(QUICK + (selected ? QUICK_ON : QUICK_OFF))}
          >
            {range.label}
          </button>
        );
      })}
    </>
  );
}

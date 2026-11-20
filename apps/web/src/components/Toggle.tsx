import { css } from '../lib/css';

interface ToggleProps {
  on: boolean;
  /** Name of what is switched; the accessible label becomes "Tắt <label>" or "Bật <label>". */
  label: string;
  onToggle: () => void;
}

const TRACK =
  'position:relative;width:52px;height:30px;border-radius:999px;border:0;padding:0;cursor:pointer;flex-shrink:0;';
const KNOB =
  'position:absolute;top:3px;width:24px;height:24px;border-radius:50%;background:#FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);left:';

export function Toggle({ on, label, onToggle }: ToggleProps) {
  const track =
    TRACK + (on ? 'background:#5B9BFF;box-shadow:0 0 0 3px rgba(91,155,255,0.18)' : 'background:#343A47');
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? 'Tắt' : 'Bật'} ${label}`}
      onClick={onToggle}
      style={css(track)}
    >
      <span style={css(KNOB + (on ? '25px' : '3px'))} />
    </button>
  );
}

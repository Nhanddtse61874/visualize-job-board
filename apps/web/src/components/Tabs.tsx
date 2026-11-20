import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { css } from '../lib/css';

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
}

interface TabsProps<T extends string> {
  label: string;
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Style of the tab list container; differs per screen. */
  listStyle: string;
  /** Style of one tab, given whether it is selected. */
  tabStyle: (selected: boolean) => string;
}

/** Tab list with arrow-key navigation. Each screen passes its own styles from the design. */
export function Tabs<T extends string>({ label, items, value, onChange, listStyle, tabStyle }: TabsProps<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent, index: number): void {
    const last = items.length - 1;
    const target =
      event.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    const item = target === null ? undefined : items[target];
    if (target === null || !item) return;
    event.preventDefault();
    onChange(item.id);
    buttons.current[target]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} style={css(listStyle)}>
      {items.map((item, index) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            style={css(tabStyle(selected))}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

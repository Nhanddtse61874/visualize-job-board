import type { ReactNode } from 'react';

interface IconProps {
  /** One or more SVG subpaths in a single `d` string, as the design stores its icons. */
  d?: string;
  /** Raw SVG shapes, for icons the design draws with <rect> and friends. */
  children?: ReactNode;
  size?: number;
  strokeWidth?: number;
}

/** 24×24 stroked icon. Always decorative: the label next to it carries the meaning. */
export function Icon({ d, children, size = 18, strokeWidth = 2 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d ? <path d={d} /> : children}
    </svg>
  );
}

import type { ReactNode } from 'react';
import { css } from '../lib/css';
import { STATUS, dotStyle, pillStyle, tileStyle, type RunStatus } from '../lib/design';

export function StatusDot({ status, size }: { status: RunStatus; size?: number }) {
  return <span style={css(dotStyle(status, size))} />;
}

/** Status label with its dot. The text defaults to the status name from the design. */
export function StatusPill({ status, children }: { status: RunStatus; children?: ReactNode }) {
  return (
    <span style={css(pillStyle(status))}>
      <StatusDot status={status} size={6} />
      {children ?? STATUS[status].label}
    </span>
  );
}

interface IconTileProps {
  color: string;
  size: number;
  radius: string;
  children: ReactNode;
}

export function IconTile({ color, size, radius, children }: IconTileProps) {
  return <span style={css(tileStyle(color, size, radius))}>{children}</span>;
}

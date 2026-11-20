/** Colour helpers and status palette shared by every screen (from design/prototype/Main.dc.html). */

export type RunStatus = 'running' | 'waiting' | 'done' | 'failed' | 'idle' | 'you';

export const STATUS: Record<RunStatus, { label: string; c: string; bar: string }> = {
  running: { label: 'Đang chạy', c: '#7FB2FF', bar: '#5B9BFF' },
  waiting: { label: 'Chờ bạn', c: '#F2B33D', bar: '#F2B33D' },
  done: { label: 'Hoàn thành', c: '#5FD49C', bar: '#4CC38A' },
  failed: { label: 'Lỗi', c: '#FF8F8F', bar: '#FF7F7F' },
  idle: { label: 'Chưa chạy', c: '#A0A8B6', bar: '#6B7280' },
  you: { label: 'Bạn làm', c: '#B3A6FF', bar: '#9B8CFF' },
};

/** `#RRGGBB` + alpha → `rgba(r,g,b,a)`. */
export function hexA(hex: string, alpha: number): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
}

export function pillStyle(status: RunStatus): string {
  return `display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;color:${STATUS[status].c};background:${hexA(STATUS[status].bar, 0.15)}`;
}

export function dotStyle(status: RunStatus, size = 7): string {
  const animation = status === 'running' ? ';animation:dcpulse 1.6s ease-out infinite' : '';
  return `display:inline-block;width:${size}px;height:${size}px;border-radius:50%;flex-shrink:0;background:${STATUS[status].c}${animation}`;
}

/** Rounded, tinted tile that holds an icon. */
export function tileStyle(color: string, size: number, radius: string): string {
  return `width:${size}px;height:${size}px;border-radius:${radius};flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`;
}

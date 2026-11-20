import type { ReactNode } from 'react';
import { css } from '../lib/css';

export const PAGE_TITLE_STYLE = 'margin:0;font-size:26px;font-weight:700;letter-spacing:-0.02em';
export const PAGE_SUBTITLE_STYLE = 'margin:6px 0 0;font-size:14px;color:#A0A8B6';

/** The content column to the right of the navigation. */
export function PageMain({ children }: { children: ReactNode }) {
  return (
    <main
      style={css(
        'flex:999 1 560px;min-width:0;padding:28px 32px 40px;box-sizing:border-box;display:flex;flex-direction:column;gap:22px',
      )}
    >
      {children}
    </main>
  );
}

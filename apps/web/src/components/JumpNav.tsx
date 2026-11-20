import { useState } from 'react';
import { css } from '../lib/css';
import { Icon } from './Icon';

export interface JumpTarget {
  /** Id of the section to scroll to. */
  id: string;
  label: string;
  color: string;
}

const LIST_ICON = 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01';

/** Floating "Đi tới mục" button with the list of sections of the current screen. */
export function JumpNav({ targets }: { targets: readonly JumpTarget[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      style={css(
        'position:fixed;right:24px;bottom:24px;z-index:50;display:flex;flex-direction:column;align-items:flex-end;gap:10px',
      )}
    >
      {open && (
        <nav
          aria-label="Đi tới mục"
          style={css(
            'width:250px;padding:8px;border-radius:14px;background:#161920;border:1px solid #343A47;box-shadow:0 20px 50px -12px rgba(0,0,0,0.85);display:flex;flex-direction:column;gap:2px',
          )}
        >
          <div
            style={css(
              'padding:6px 10px 8px;font-size:11px;font-weight:700;letter-spacing:0.06em;color:#8A93A2',
            )}
          >
            ĐI TỚI MỤC
          </div>
          {targets.map((target) => (
            <a
              key={target.id}
              href={`#${target.id}`}
              onClick={() => setOpen(false)}
              style={css(
                'display:flex;align-items:center;gap:10px;min-height:40px;padding:0 10px;border-radius:9px;color:#E7E9EE;text-decoration:none;font-size:13px',
              )}
            >
              <span
                style={css(`width:8px;height:8px;border-radius:50%;flex-shrink:0;background:${target.color}`)}
              />
              {target.label}
            </a>
          ))}
        </nav>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Đi tới mục trên trang"
        aria-expanded={open}
        style={css(
          'width:52px;height:52px;border-radius:16px;background:#5B9BFF;border:0;color:#0B0D11;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 14px 30px -10px rgba(91,155,255,0.85)',
        )}
      >
        <Icon d={LIST_ICON} size={22} strokeWidth={2.2} />
      </button>
    </div>
  );
}

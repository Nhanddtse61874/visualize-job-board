import { useEffect, useRef } from 'react';
import { css } from '../../lib/css';
import { ItemRows, LogBoxes, OwnAgentRows, TeamsBlock } from './SettingsBlocks';
import type { SettingsView } from './settings.view';

type Popup = SettingsView['popups'][keyof SettingsView['popups']];

const SECTION_LABEL =
  'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #8A93A2';

/**
 * The settings popup of a module (popup of design/prototype/Settings.dc.html). Changes are saved at
 * once like everywhere else; "Xong", the close button and Esc close it.
 */
export function ModuleSettingsDialog({
  popup,
  teams,
  addTeam,
  onClose,
}: {
  popup: Popup;
  teams: SettingsView['teams'];
  addTeam: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      style={css(
        'position: fixed; inset: 0; z-index: 60; overflow-y: auto; background: rgba(6,7,10,0.72); display: flex; justify-content: center; align-items: flex-start; padding: 84px 16px 40px; box-sizing: border-box',
      )}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pop-title"
        style={css(
          'width: 100%; max-width: 760px; background: #12141A; border: 1px solid #262A33; border-radius: 16px; box-shadow: 0 24px 80px rgba(0,0,0,0.55); display: flex; flex-direction: column; overflow: hidden; outline: none',
        )}
      >
        <div
          style={css(
            'display: flex; align-items: flex-start; gap: 14px; padding: 20px 22px; border-bottom: 1px solid #232731',
          )}
        >
          <span style={css(popup.avatarStyle)}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={popup.icon}></path>
            </svg>
          </span>
          <div style={css('flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px')}>
            <span
              style={css(
                'font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #8A93A2',
              )}
            >
              Cài đặt module
            </span>
            <h2 id="pop-title" style={css('margin: 0; font-size: 20px; font-weight: 700')}>
              {popup.name}
            </h2>
            <p style={css('margin: 0; font-size: 13px; line-height: 1.5; color: #A0A8B6')}>{popup.desc}</p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            style={css(
              'display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex-shrink: 0; border-radius: 8px; border: 1px solid #262A33; background: #0D0F13; color: #A0A8B6; cursor: pointer',
            )}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6L6 18M6 6l12 12"></path>
            </svg>
          </button>
        </div>

        <div style={css('display: flex; flex-direction: column; gap: 22px; padding: 18px 22px 22px')}>
          <div
            style={css(
              'display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 6px 14px; border-radius: 8px; background: #0D0F13; border: 1px solid #262A33',
            )}
          >
            <button
              type="button"
              role="switch"
              aria-checked={popup.checked}
              aria-label={popup.switchLabel}
              onClick={popup.toggle}
              style={css(
                'display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 4px; background: none; border: none; color: inherit; font: inherit; cursor: pointer',
              )}
            >
              <span style={css(popup.trackStyle)}>
                <span style={css(popup.knobStyle)}></span>
              </span>
              <span style={css('font-size: 13px; font-weight: 600; color: #A0A8B6')}>{popup.switchText}</span>
            </button>
            <span style={css('font-size: 12px; line-height: 1.5; color: #A0A8B6')}>{popup.moduleNote}</span>
          </div>

          {popup.own.length > 0 && (
            <div style={css('border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}>
              <div style={css('padding: 12px 18px 8px; ' + SECTION_LABEL)}>Agent của module</div>
              <OwnAgentRows rows={popup.own} />
            </div>
          )}

          {popup.criteria && (
            <div
              style={css(
                'display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 8px; background: #0D0F13; border: 1px solid #262A33',
              )}
            >
              <span style={css(SECTION_LABEL)}>Bộ tiêu chí</span>
              <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 10px')}>
                <span
                  style={css(
                    "font-family: 'JetBrains Mono', monospace; font-size: 12.5px; font-weight: 500; color: #E7E9EE; overflow-wrap: anywhere",
                  )}
                >
                  {popup.criteria.path}
                </span>
                {popup.criteria.isSample && (
                  <span
                    style={css(
                      'font-size: 11px; font-weight: 700; padding: 2px 9px; border-radius: 999px; white-space: nowrap; color: #F2B33D; background: rgba(242,179,61,0.14)',
                    )}
                  >
                    Đang dùng nội dung mẫu
                  </span>
                )}
              </div>
              <div
                style={css('display: flex; flex-wrap: wrap; gap: 6px')}
                aria-label="Các bậc trong bộ tiêu chí"
              >
                {popup.criteria.levels.map((level) => (
                  <span
                    key={level}
                    style={css(
                      "font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 8px; background: rgba(232,155,216,0.12); color: #E89BD8; border: 1px solid rgba(232,155,216,0.35)",
                    )}
                  >
                    {level}
                  </span>
                ))}
              </div>
              <p style={css('margin: 0; font-size: 12px; line-height: 1.5; color: #A0A8B6')}>
                Sửa file này để thay nội dung mẫu bằng tiêu chí thật của công ty. Supervisor đọc lại file mỗi
                lần đánh giá.
              </p>
              <div>
                <button
                  type="button"
                  onClick={popup.criteria.open}
                  style={css(
                    'display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #262A33; background: #12141A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
                  )}
                >
                  Mở file tiêu chí
                </button>
              </div>
            </div>
          )}

          {popup.hasTeams && <TeamsBlock teams={teams} addTeam={addTeam} />}

          {popup.groups.map((g) => (
            <div key={g.title} style={css('display: flex; flex-direction: column; gap: 10px')}>
              <div style={css(SECTION_LABEL)}>{g.title}</div>
              <div style={css('border: 1px solid #262A33; border-radius: 14px; overflow: hidden')}>
                <ItemRows items={g.items} />
              </div>
            </div>
          ))}

          {popup.logs.length > 0 && (
            <div style={css('display: flex; flex-direction: column; gap: 10px')}>
              <div style={css(SECTION_LABEL)}>Log của module</div>
              <LogBoxes logs={popup.logs} />
            </div>
          )}
        </div>

        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 22px; border-top: 1px solid #232731; background: #0D0F13',
          )}
        >
          <span style={css('font-size: 12px; color: #A0A8B6')}>Thay đổi được lưu ngay.</span>
          <button
            type="button"
            onClick={onClose}
            style={css(
              'display: inline-flex; align-items: center; min-height: 40px; padding: 0 20px; border-radius: 8px; border: none; background: #5B9BFF; color: #0E1014; font: inherit; font-size: 13px; font-weight: 800; cursor: pointer',
            )}
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}

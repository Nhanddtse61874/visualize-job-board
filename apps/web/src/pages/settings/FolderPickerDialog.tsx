import type { FolderListing } from '@dev-cockpit/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../../lib/api';
import { css } from '../../lib/css';
import { ICONS } from '../../lib/icons';
import { buildFolderPickerView, type FolderPick, type FolderPickerState } from './folder-picker.view';

const listUrl = (path?: string): string =>
  path ? `/api/folders?path=${encodeURIComponent(path)}` : '/api/folders';
const messageOf = (error: unknown, fallback: string): string =>
  error instanceof ApiError && error.message ? error.message : fallback;

const CLOSE_ICON = 'M18 6L6 18M6 6l12 12';

/**
 * "Chọn thư mục" (picker popup of design/prototype/Settings.dc.html): browses this machine's folders
 * through the server and hands the chosen one to `onChoose`. It replaces the Windows folder dialog,
 * which opened behind the browser and held its request until it was closed (KAN-19).
 */
export function FolderPickerDialog({
  pick,
  onChoose,
  onClose,
}: {
  pick: FolderPick;
  /** Saves the chosen folder; a rejection keeps the picker open with the server's message. */
  onChoose: (folder: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const latest = useRef(0);
  const submitting = useRef(false);
  // The picker opens where the data was when it was opened, even if it moves meanwhile.
  const start = useRef(pick.start);
  const [state, setState] = useState<FolderPickerState>({
    listing: null,
    roots: [],
    loading: true,
    submitting: false,
    error: null,
    draft: pick.start ?? '',
    newName: '',
  });

  /** Shows the folder `request` answers with; only the newest request counts. */
  const show = useCallback((request: Promise<FolderListing>, after?: () => void) => {
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    request.then(
      (listing) => {
        if (!alive.current || id !== latest.current) return;
        setState((s) => ({ ...s, listing, draft: listing.path, loading: false }));
        after?.();
      },
      (error: unknown) => {
        if (!alive.current || id !== latest.current) return;
        setState((s) => ({ ...s, loading: false, error: messageOf(error, 'Không mở được thư mục này') }));
      },
    );
  }, []);

  useEffect(() => {
    alive.current = true;
    const first = start.current;
    // A start folder that is gone (moved, deleted) falls back to the home folder.
    show(
      first
        ? api.get<FolderListing>(listUrl(first)).catch(() => api.get<FolderListing>(listUrl()))
        : api.get<FolderListing>(listUrl()),
    );
    api.get<string[]>('/api/folders/roots').then(
      (roots) => {
        if (alive.current) setState((s) => ({ ...s, roots }));
      },
      () => undefined,
    );
    return () => {
      alive.current = false;
    };
  }, [show]);

  useEffect(() => {
    dialogRef.current?.focus();
    // On window, in the capture phase: Esc closes this picker only, not the module popup underneath.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (!submitting.current) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const { listing } = state;
  const v = buildFolderPickerView(pick, state, {
    open: (path) => show(api.get<FolderListing>(listUrl(path))),
    setDraft: (draft) => setState((s) => ({ ...s, draft })),
    openDraft: () => {
      const draft = state.draft.trim();
      if (draft && !state.loading && !state.submitting) show(api.get<FolderListing>(listUrl(draft)));
    },
    up: () => {
      if (listing?.parent) show(api.get<FolderListing>(listUrl(listing.parent)));
    },
    setNewName: (newName) => setState((s) => ({ ...s, newName })),
    create: () => {
      const name = state.newName.trim();
      // Enter in the name box does not go through the disabled button, so the busy state is checked here.
      if (!listing || !name || state.loading || state.submitting) return;
      show(api.post<FolderListing>('/api/folders', { parent: listing.path, name }), () =>
        setState((s) => ({ ...s, newName: '' })),
      );
    },
    choose: () => {
      if (!listing || submitting.current) return;
      submitting.current = true;
      setState((s) => ({ ...s, submitting: true, error: null }));
      onChoose(listing.path).then(
        () => {
          submitting.current = false;
          if (alive.current) onClose();
        },
        (error: unknown) => {
          submitting.current = false;
          if (alive.current) {
            setState((s) => ({
              ...s,
              submitting: false,
              error: messageOf(error, 'Không lưu được thư mục này'),
            }));
          }
        },
      );
    },
    close: () => {
      if (!submitting.current) onClose();
    },
  });

  return (
    <div
      style={css(
        'position: fixed; inset: 0; z-index: 70; overflow-y: auto; background: rgba(6,7,10,0.72); display: flex; justify-content: center; align-items: flex-start; padding: 84px 16px 40px; box-sizing: border-box',
      )}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-title"
        style={css(
          'width: 100%; max-width: 640px; background: #12141A; border: 1px solid #262A33; border-radius: 16px; box-shadow: 0 24px 80px rgba(0,0,0,0.55); display: flex; flex-direction: column; overflow: hidden; outline: none',
        )}
      >
        <div
          style={css(
            'display: flex; align-items: flex-start; gap: 14px; padding: 20px 22px; border-bottom: 1px solid #232731',
          )}
        >
          <span style={css(v.avatarStyle)}>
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
              <path d={v.icon}></path>
            </svg>
          </span>
          <div style={css('flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px')}>
            <span
              style={css(
                'font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #8A93A2',
              )}
            >
              Chọn thư mục
            </span>
            <h2 id="pick-title" style={css('margin: 0; font-size: 20px; font-weight: 700')}>
              {v.name}
            </h2>
            <p style={css('margin: 0; font-size: 13px; line-height: 1.5; color: #A0A8B6')}>{v.note}</p>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={v.close}
            disabled={v.submitting}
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
              <path d={CLOSE_ICON}></path>
            </svg>
          </button>
        </div>

        <div style={css('display: flex; flex-direction: column; gap: 12px; padding: 18px 22px 22px')}>
          <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
            <button
              type="button"
              aria-label="Lên thư mục cha"
              onClick={v.up}
              disabled={!v.canUp}
              style={css(v.upStyle)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5 M5 12l7-7 7 7"></path>
              </svg>
            </button>
            <input
              type="text"
              value={v.draft}
              onChange={(event) => v.setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') v.openDraft();
              }}
              aria-label="Đường dẫn thư mục"
              spellCheck={false}
              style={css(
                "flex: 1 1 260px; min-width: 0; height: 40px; padding: 0 12px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font-family: 'JetBrains Mono', monospace; font-size: 12px; box-sizing: border-box",
              )}
            />
            <button
              type="button"
              onClick={v.openDraft}
              disabled={v.busy}
              style={css(
                'height: 40px; padding: 0 14px; border-radius: 8px; background: #262B36; border: 1px solid #343A47; color: #E7E9EE; font: inherit; font-size: 12px; cursor: pointer',
              )}
            >
              Mở
            </button>
          </div>

          <div role="group" aria-label="Ổ đĩa" style={css('display: flex; flex-wrap: wrap; gap: 6px')}>
            {v.roots.map((root) => (
              <button
                key={root.label}
                type="button"
                aria-pressed={root.pressed}
                onClick={root.open}
                disabled={v.busy}
                style={css(root.style)}
              >
                {root.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Thư mục con"
            style={css(
              'max-height: 320px; overflow-y: auto; border: 1px solid #262A33; border-radius: 12px; background: #0D0F13',
            )}
          >
            {v.loading && (
              <div role="status" style={css('padding: 14px; font-size: 12px; color: #8A93A2')}>
                Đang đọc thư mục…
              </div>
            )}
            {v.empty && (
              <div style={css('padding: 14px; font-size: 12px; color: #8A93A2')}>Không có thư mục con</div>
            )}
            {v.folders.map((folder) => (
              <button
                key={folder.name}
                type="button"
                onClick={folder.open}
                disabled={v.busy}
                style={css(
                  'display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 0 14px; background: none; border: 0; border-bottom: 1px solid #232731; color: #E7E9EE; font: inherit; font-size: 13px; text-align: left; cursor: pointer',
                )}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={css('flex-shrink: 0; color: #F2B33D')}
                >
                  <path d={ICONS.folder}></path>
                </svg>
                <span
                  style={css(
                    'flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap',
                  )}
                >
                  {folder.name}
                </span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={css('flex-shrink: 0; color: #6B7385')}
                >
                  <path d="M9 18l6-6-6-6"></path>
                </svg>
              </button>
            ))}
          </div>

          <div style={css('display: flex; flex-wrap: wrap; align-items: center; gap: 8px')}>
            <input
              type="text"
              value={v.newName}
              onChange={(event) => v.setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') v.create();
              }}
              aria-label="Tên thư mục mới"
              placeholder="Tên thư mục mới"
              style={css(
                'flex: 1 1 200px; min-width: 0; height: 40px; padding: 0 12px; border-radius: 8px; background: #0D0F13; border: 1px solid #2A2F3A; color: #E7E9EE; font: inherit; font-size: 13px; box-sizing: border-box',
              )}
            />
            <button type="button" onClick={v.create} disabled={!v.canCreate} style={css(v.createStyle)}>
              + Tạo thư mục
            </button>
          </div>

          {v.hasError && (
            <p role="alert" style={css('margin: 0; font-size: 12px; line-height: 1.5; color: #FF8F8F')}>
              {v.error}
            </p>
          )}
        </div>

        <div
          style={css(
            'display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 22px; border-top: 1px solid #232731; background: #0D0F13',
          )}
        >
          <span
            style={css(
              'flex: 1 1 220px; min-width: 0; font-size: 12px; color: #A0A8B6; overflow-wrap: anywhere',
            )}
          >
            Chọn:{' '}
            <span style={css("font-family: 'JetBrains Mono', monospace; color: #9CC2FF")}>{v.path}</span>
          </span>
          <div style={css('display: flex; flex-wrap: wrap; gap: 8px')}>
            <button
              type="button"
              onClick={v.close}
              disabled={v.submitting}
              style={css(
                'display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #262A33; background: #12141A; color: #E7E9EE; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer',
              )}
            >
              Huỷ
            </button>
            <button type="button" onClick={v.choose} disabled={!v.canChoose} style={css(v.chooseStyle)}>
              {v.chooseLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

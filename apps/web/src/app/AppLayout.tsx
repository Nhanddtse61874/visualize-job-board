import type { ThemeId } from '@dev-cockpit/shared';
import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { Icon } from '../components/Icon';
import { css } from '../lib/css';
import { offModuleNames, useModules } from './modules';
import { NAV_ITEMS, type NavItem } from './nav-items';
import { SyncFooter } from './SyncFooter';

const LINK =
  'display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:500;';
const LINK_CURRENT = 'background:#1E2330;color:#E7E9EE';
const LINK_OTHER = 'color:#A0A8B6';

/** "Giao diện" at the bottom of the menu: switches the theme of the whole dashboard. */
export const THEME_OPTIONS: [ThemeId, string][] = [
  ['default', 'Mặc định'],
  ['chibi', 'Chibi'],
];
const THEME_SEGMENT =
  'flex:1;min-height:36px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;';
const THEME_SEGMENT_ON =
  'background:rgba(91,155,255,0.16);color:#7FB2FF;border:1px solid rgba(91,155,255,0.45)';
const THEME_SEGMENT_OFF = 'background:#12141A;color:#8A93A2;border:1px solid #2A2F3A';

const SCROLL_WAIT_MS = 3_000;

/**
 * Scrolls to the element named by the URL hash after every navigation, including a second click on
 * the same link. Coming from another page, the element appears only once the page has loaded its
 * data, so it is looked for on every frame for a few seconds.
 */
function useScrollToHash(): void {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const until = Date.now() + SCROLL_WAIT_MS;
    let frame = 0;
    const tryScroll = (): void => {
      const target = document.getElementById(id);
      if (target) target.scrollIntoView();
      else if (Date.now() < until) frame = requestAnimationFrame(tryScroll);
    };
    tryScroll();
    return () => cancelAnimationFrame(frame);
  }, [hash, key]);
}

interface AppLayoutProps {
  /** Number of running phases shown next to "Agent & phase"; hidden when null. */
  runningCount?: number | null;
}

export function AppLayout({ runningCount = null }: AppLayoutProps) {
  const { pathname, hash } = useLocation();
  useScrollToHash();
  const modules = useModules();
  const items = NAV_ITEMS.filter((item) => !item.module || modules.on[item.module]);
  const offNames = offModuleNames(modules.on);

  // An item with a hash (Jira) points to a section of Overview: it is the current entry while the
  // URL names that section, and Overview is then not.
  const sectionItem = NAV_ITEMS.find((item) => item.to === pathname + hash && hash !== '');
  const currentOf = (item: NavItem): 'page' | 'location' | undefined => {
    if (sectionItem) return item === sectionItem ? 'location' : undefined;
    return !item.to.includes('#') && item.to === pathname ? 'page' : undefined;
  };

  return (
    <div
      style={css(
        'min-height:100vh;background:#0E1014;color:#E7E9EE;font-family:Inter, system-ui, sans-serif;display:flex;flex-wrap:wrap',
      )}
    >
      <nav
        className="dc-nav"
        aria-label="Điều hướng chính"
        style={css(
          'flex:1 1 220px;background:#12141A;border-right:1px solid #232731;padding:20px 14px;box-sizing:border-box;display:flex;flex-direction:column;gap:4px',
        )}
      >
        <div style={css('display:flex;align-items:center;gap:10px;padding:6px 12px 18px')}>
          <div
            style={css(
              'width:30px;height:30px;border-radius:8px;background:#5B9BFF;display:flex;align-items:center;justify-content:center;color:#0E1014;font-weight:700;font-size:14px',
            )}
          >
            DC
          </div>
          <div style={css('font-weight:700;font-size:16px;letter-spacing:-0.01em')}>Dev Cockpit</div>
        </div>
        {items.map((item) => {
          const ariaCurrent = currentOf(item);
          const current = ariaCurrent !== undefined;
          const count = item.showsRunningCount ? runningCount : null;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={ariaCurrent}
              style={css(LINK + (current ? LINK_CURRENT : LINK_OTHER))}
            >
              <Icon>{item.icon}</Icon>
              {count === null ? (
                item.label
              ) : (
                <>
                  <span style={css('flex:1')}>{item.label}</span>
                  <span
                    style={css(
                      'font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;background:rgba(91,155,255,0.16);color:#7FB2FF',
                    )}
                  >
                    {count}
                  </span>
                </>
              )}
            </Link>
          );
        })}
        {pathname === '/' ? <SyncFooter /> : <div style={css('flex:1;min-height:28px')} />}
        {offNames.length > 0 && (
          <p
            style={css(
              'margin:0 0 8px;padding:10px 12px;font-size:12px;line-height:1.45;border-radius:8px;color:#A0A8B6;background:#0D0F13;border:1px dashed #262A33',
            )}
          >
            {`${offNames.length} module đang tắt: ${offNames.join(', ')}. Bật lại ở Module & cài đặt.`}
          </p>
        )}
        <div
          style={css(
            'display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-top:1px solid #232731',
          )}
        >
          <span
            id="nav-theme-label"
            style={css(
              'font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#8A93A2',
            )}
          >
            Giao diện
          </span>
          <div role="group" aria-labelledby="nav-theme-label" style={css('display:flex;gap:4px')}>
            {THEME_OPTIONS.map(([id, label]) => {
              const active = modules.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => modules.setTheme(id)}
                  style={css(THEME_SEGMENT + (active ? THEME_SEGMENT_ON : THEME_SEGMENT_OFF))}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </nav>
      <Outlet />
    </div>
  );
}

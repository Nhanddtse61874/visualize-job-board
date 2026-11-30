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
      </nav>
      <Outlet />
    </div>
  );
}

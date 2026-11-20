import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { Icon } from '../components/Icon';
import { css } from '../lib/css';
import { NAV_ITEMS, type NavItem } from './nav-items';
import { SyncFooter } from './SyncFooter';

const LINK =
  'display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:500;';
const LINK_CURRENT = 'background:#1E2330;color:#E7E9EE';
const LINK_OTHER = 'color:#A0A8B6';

/** Scrolls to the element named by the URL hash after every navigation. */
function useScrollToHash(): void {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [pathname, hash]);
}

interface AppLayoutProps {
  /** Number of running phases shown next to "Agent & phase"; hidden when null. */
  runningCount?: number | null;
}

export function AppLayout({ runningCount = null }: AppLayoutProps) {
  const { pathname } = useLocation();
  useScrollToHash();

  // An item with a hash (Jira) points into Overview and is never the current page.
  const isCurrent = (item: NavItem): boolean => !item.to.includes('#') && item.to === pathname;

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
        {NAV_ITEMS.map((item) => {
          const current = isCurrent(item);
          const count = item.showsRunningCount ? runningCount : null;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={current ? 'page' : undefined}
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
        {pathname === '/' && <SyncFooter />}
      </nav>
      <Outlet />
    </div>
  );
}

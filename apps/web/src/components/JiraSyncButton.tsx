import { css } from '../lib/css';
import type { JiraSync } from '../lib/use-jira-sync';

const BUTTON =
  'height:30px;padding:0 10px;border-radius:8px;background:#262B36;border:1px solid #343A47;color:#E7E9EE;font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap';

/** "Đồng bộ ngay" for Jira: reads the tickets now instead of waiting for the next poll. */
export function JiraSyncButton({ jira }: { jira: JiraSync }) {
  return (
    <button
      type="button"
      onClick={jira.sync}
      disabled={jira.syncing}
      aria-busy={jira.syncing}
      style={css(BUTTON + (jira.syncing ? ';opacity:0.6;cursor:default' : ''))}
    >
      {jira.syncing ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
    </button>
  );
}

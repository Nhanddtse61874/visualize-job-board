import type { ModuleId } from '@dev-cockpit/shared';
import type { ReactNode } from 'react';

export interface NavItem {
  label: string;
  /** Route path, optionally with a hash to scroll to. */
  to: string;
  icon: ReactNode;
  /** Shows the number of running phases next to the label. */
  showsRunningCount?: boolean;
  /** The module the entry belongs to; the entry is hidden while that module is off. */
  module?: ModuleId;
}

/** The seven entries of the main navigation, in the order and with the icons of the design. */
export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Tổng quan',
    to: '/',
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
      </>
    ),
  },
  {
    label: 'Agent & phase',
    to: '/agents',
    module: 'agents',
    showsRunningCount: true,
    icon: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" />
        <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
      </>
    ),
  },
  {
    label: 'Việc cá nhân',
    to: '/tasks',
    module: 'tasks',
    icon: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  },
  {
    label: 'Grade roles',
    to: '/grade',
    module: 'grade',
    icon: <path d="M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M8.21 13.89L7 23l5-3 5 3-1.21-9.12" />,
  },
  {
    label: 'Jira',
    to: '/#jira-title',
    module: 'jira',
    icon: (
      <>
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </>
    ),
  },
  {
    label: 'Lịch họp',
    to: '/meetings',
    module: 'meetings',
    icon: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
  },
  {
    label: 'Module & cài đặt',
    to: '/settings',
    icon: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  },
];

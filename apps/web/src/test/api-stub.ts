import {
  DEFAULT_SETTINGS,
  type GradeState,
  type JiraBoard,
  type LogsOverview,
  type Overview,
} from '@dev-cockpit/shared';
import { vi } from 'vitest';

export const EMPTY_OVERVIEW: Overview = {
  kpis: {
    jiraOpen: 0,
    jiraSubtasks: 0,
    jiraDueToday: 0,
    meetingsToday: 0,
    nextMeeting: null,
    runningPhases: 0,
    waitingConfirm: 0,
    personalTasks: 0,
    groups: 0,
    nearestDue: null,
    doneToday: 0,
    doneByAgent: 0,
    doneByYou: 0,
  },
  phases: [],
  timeline: [],
  jira: { columns: [], sprint: null },
  prs: [],
  attention: [],
  todos: [],
  assistant: { messages: [], chips: [] },
  unread: 0,
};

const EMPTY_PERIOD = { id: 'FY2026_2nd', from: '2026-10-01', to: '2027-03-31', label: '10/2026 – 03/2027' };
const EMPTY_TAB = { name: '', levels: ['PE2'], principle: '', topics: [] };

export const EMPTY_GRADE: GradeState = {
  rev: 0,
  period: EMPTY_PERIOD,
  previousPeriod: { id: 'FY2026_1st', from: '2026-04-01', to: '2026-09-30', label: '04/2026 – 09/2026' },
  criteria: { levels: ['PE2'], tracks: ['Dev'], tabs: { org: EMPTY_TAB, prod: EMPTY_TAB } },
  criteriaIsSample: true,
  criteriaRev: 0,
  criteriaUsage: { reqKeys: [], topicIds: [] },
  members: [],
  evaluation: {
    running: false,
    runNo: 0,
    ranAt: null,
    results: {},
    proposals: {},
    threads: {},
    notes: {},
    reqNotes: {},
  },
  report: { template: null },
  classifying: false,
  links: {},
};

export const EMPTY_LOGS: LogsOverview = {
  inbox: [],
  folders: { meeting: 0, sharing: 0, oneonone: 0, plan: 0, note: 0, agent: 0, tool: 0, grade: 0 },
};

export const EMPTY_JIRA_BOARD: JiraBoard = {
  scope: 'mine',
  projects: [],
  site: '',
  jql: 'assignee = currentUser() AND (statusCategory != Done OR resolved >= -14d)',
  searchUrl: null,
  today: '2026-11-20',
  syncedAt: null,
  tickets: [],
};

/** Well-formed empty answers of the API, by URL. Anything not listed answers with an empty list. */
const DEFAULTS: Record<string, unknown> = {
  '/api/settings': DEFAULT_SETTINGS,
  '/api/storage': { rows: [], workspaceFolders: [], logFolders: {}, inbox: '' },
  '/api/health': { status: 'ok', version: 'test', demo: false, address: '127.0.0.1:4000', now: null },
  '/api/overview': EMPTY_OVERVIEW,
  '/api/grade': EMPTY_GRADE,
  '/api/logs': EMPTY_LOGS,
  '/api/jira-board?scope=mine': EMPTY_JIRA_BOARD,
};

/** Replaces `fetch` so pages render in tests; `overrides` changes the answer of single URLs. */
export function stubApi(overrides: Record<string, unknown> = {}): void {
  const responses = { ...DEFAULTS, ...overrides };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(responses[url] ?? []), { status: 200 })),
  );
}

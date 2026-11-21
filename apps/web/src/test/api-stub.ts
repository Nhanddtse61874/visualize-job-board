import { DEFAULT_SETTINGS, type GradeState, type LogsOverview, type Overview } from '@dev-cockpit/shared';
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
  members: [],
  evaluation: { running: false, runNo: 0, ranAt: null, results: {}, proposals: {}, threads: {}, notes: {} },
  classifying: false,
  links: {},
};

export const EMPTY_LOGS: LogsOverview = {
  inbox: [],
  folders: { meeting: 0, sharing: 0, oneonone: 0, plan: 0, note: 0, agent: 0, tool: 0, grade: 0 },
};

/** Well-formed empty answers of the API, by URL. Anything not listed answers with an empty list. */
const DEFAULTS: Record<string, unknown> = {
  '/api/settings': DEFAULT_SETTINGS,
  '/api/storage': { rows: [], logFolders: {}, inbox: '' },
  '/api/health': { status: 'ok', version: 'test', demo: false, address: '127.0.0.1:4000', now: null },
  '/api/overview': EMPTY_OVERVIEW,
  '/api/grade': EMPTY_GRADE,
  '/api/logs': EMPTY_LOGS,
};

/** Replaces `fetch` so pages render in tests; `overrides` changes the answer of single URLs. */
export function stubApi(overrides: Record<string, unknown> = {}): void {
  const responses = { ...DEFAULTS, ...overrides };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(responses[url] ?? []), { status: 200 })),
  );
}

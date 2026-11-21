import { DEFAULT_SETTINGS, type Overview } from '@dev-cockpit/shared';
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

/** Well-formed empty answers of the API, by URL. Anything not listed answers with an empty list. */
const DEFAULTS: Record<string, unknown> = {
  '/api/settings': DEFAULT_SETTINGS,
  '/api/storage': { rows: [], logFolders: {}, inbox: '' },
  '/api/health': { status: 'ok', version: 'test', demo: false, address: '127.0.0.1:4000', now: null },
  '/api/overview': EMPTY_OVERVIEW,
};

/** Replaces `fetch` so pages render in tests; `overrides` changes the answer of single URLs. */
export function stubApi(overrides: Record<string, unknown> = {}): void {
  const responses = { ...DEFAULTS, ...overrides };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => new Response(JSON.stringify(responses[url] ?? []), { status: 200 })),
  );
}

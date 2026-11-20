import type { JiraIssue, JiraPriority, JiraStatusCategory } from '@dev-cockpit/shared';

/** Where Jira tickets come from. The real one is Atlassian's MCP server; tests pass a fake. */
export interface JiraSource {
  /**
   * The user's open tickets, the ones resolved today, and the sub-tasks of those tickets.
   * `interactive` allows opening the browser for sign-in when no credentials are stored.
   */
  listMyIssues(options: { interactive: boolean }): Promise<JiraIssue[]>;
}

export class JiraSourceError extends Error {
  constructor(
    readonly state: 'unconfigured' | 'error',
    message: string,
  ) {
    super(message);
  }
}

const PRIORITIES: [RegExp, JiraPriority][] = [
  [/highest|high|blocker|critical/i, 'Cao'],
  [/lowest|low|minor|trivial/i, 'Thấp'],
];

export function toPriority(name: string | undefined): JiraPriority {
  if (!name) return 'TB';
  return PRIORITIES.find(([pattern]) => pattern.test(name))?.[1] ?? 'TB';
}

export function toStatusCategory(key: string | undefined): JiraStatusCategory {
  if (key === 'done') return 'done';
  if (key === 'indeterminate') return 'doing';
  return 'todo';
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

/** Finds the array of issues in a search result, whatever envelope the server put around it. */
function findIssues(value: unknown, depth = 0): Json[] {
  if (depth > 4) return [];
  if (Array.isArray(value)) {
    const issues = value.filter((item): item is Json => isObject(item) && 'key' in item && 'fields' in item);
    if (issues.length) return issues;
    return value.flatMap((item) => findIssues(item, depth + 1));
  }
  if (!isObject(value)) return [];
  if (Array.isArray(value.issues)) return findIssues(value.issues, depth + 1);
  return Object.values(value).flatMap((item) => findIssues(item, depth + 1));
}

function activeSprint(fields: Json): string | null {
  for (const value of Object.values(fields)) {
    if (!Array.isArray(value)) continue;
    const sprint = value.find(
      (item) => isObject(item) && 'state' in item && 'name' in item && item.state === 'active',
    );
    if (isObject(sprint)) return text(sprint.name) ?? null;
  }
  return null;
}

/**
 * Turns the JSON of a Jira search into issues. Reads only the fields it knows and ignores the
 * rest, because the shape comes from an external service.
 */
export function parseIssues(raw: unknown, siteUrl: string, mine: boolean): JiraIssue[] {
  return findIssues(raw).flatMap((issue): JiraIssue[] => {
    const key = text(issue.key);
    const fields = isObject(issue.fields) ? issue.fields : null;
    if (!key || !/^[A-Z][A-Z0-9_]*-\d+$/.test(key) || !fields) return [];
    const status = isObject(fields.status) ? fields.status : {};
    const category = isObject(status.statusCategory) ? status.statusCategory : {};
    const issueType = isObject(fields.issuetype) ? fields.issuetype : {};
    const parent = isObject(fields.parent) ? fields.parent : {};
    const priority = isObject(fields.priority) ? fields.priority : {};
    const due = text(fields.duedate);
    return [
      {
        key,
        title: text(fields.summary) ?? key,
        type: issueType.subtask === true ? 'Sub-task' : (text(issueType.name) ?? 'Task'),
        priority: toPriority(text(priority.name)),
        status: text(status.name) ?? '',
        statusCategory: toStatusCategory(text(category.key)),
        due: due && /^\d{4}-\d{2}-\d{2}/.test(due) ? due.slice(0, 10) : null,
        parentKey: text(parent.key) ?? null,
        resolvedAt: text(fields.resolutiondate) ?? null,
        sprint: activeSprint(fields),
        url: `${siteUrl.replace(/\/+$/, '')}/browse/${key}`,
        mine,
      },
    ];
  });
}

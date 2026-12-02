import type { JiraIssue, JiraPriority, JiraStatusCategory } from '@dev-cockpit/shared';

/** Where Jira tickets come from. The real one is Atlassian's MCP server; tests pass a fake. */
export interface JiraSource {
  /**
   * The user's open tickets, the ones resolved today, and the sub-tasks of those tickets.
   * `interactive` allows opening the browser for sign-in when no credentials are stored.
   */
  listMyIssues(options: { interactive: boolean }): Promise<JiraIssue[]>;
  /** Every open or recently finished ticket of these projects ("Cả project" on the Jira screen). */
  listProjectIssues?(projects: string[], options: { interactive: boolean }): Promise<JiraIssue[]>;
  /** The description of one ticket as plain text, or null when it has none. */
  getIssueDescription?(key: string, options: { interactive: boolean }): Promise<string | null>;
}

/** A well-formed issue key; only such keys are ever placed into JQL or a tool call. */
export const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-\d+$/;

const MAX_DESCRIPTION = 4000;

/** Plain text of an Atlassian Document Format node. */
function adfText(node: unknown): string {
  if (!isObject(node)) return '';
  if (node.type === 'text') return text(node.text) ?? '';
  if (node.type === 'hardBreak') return '\n';
  const children = Array.isArray(node.content) ? node.content.map(adfText) : [];
  if (node.type === 'listItem') return `- ${children.join('').trim()}\n`;
  const inner = children.join('');
  return ['paragraph', 'heading', 'codeBlock', 'blockquote'].includes(String(node.type))
    ? `${inner}\n`
    : inner;
}

/**
 * A ticket description as plain text, cut at 4,000 characters. Jira sends either text (markdown)
 * or an Atlassian document, depending on the server version.
 */
export function descriptionText(raw: unknown): string | null {
  const value = typeof raw === 'string' ? raw : adfText(raw);
  const trimmed = value.replace(/\n{3,}/g, '\n\n').trim();
  return trimmed ? trimmed.slice(0, MAX_DESCRIPTION) : null;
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

/**
 * Maps a Jira status category to the dashboard's three groups. Accepts the category key
 * (`new`, `indeterminate`, `done`) or, when the server sends no key (Atlassian MCP v2), its name.
 */
export function toStatusCategory(key: string | undefined, name?: string): JiraStatusCategory {
  if (key === 'done') return 'done';
  if (key === 'indeterminate') return 'doing';
  if (key) return 'todo';
  if (name && /^done$/i.test(name)) return 'done';
  if (name && /^in progress$/i.test(name)) return 'doing';
  return 'todo';
}

const SUBTASK_TYPE = /^sub-?task$/i;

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

/** The active sprint, from a sprint field at the top level or nested (v2 puts custom fields under `customFields`). */
function activeSprint(fields: Json, depth = 0): string | null {
  for (const value of Object.values(fields)) {
    if (Array.isArray(value)) {
      const sprint = value.find(
        (item) => isObject(item) && 'state' in item && 'name' in item && item.state === 'active',
      );
      if (isObject(sprint)) return text(sprint.name) ?? null;
    } else if (isObject(value) && depth < 2) {
      const nested = activeSprint(value, depth + 1);
      if (nested) return nested;
    }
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
    if (!key || !ISSUE_KEY.test(key) || !fields) return [];
    const status = isObject(fields.status) ? fields.status : {};
    const category = isObject(status.statusCategory) ? status.statusCategory : {};
    const issueType = isObject(fields.issuetype) ? fields.issuetype : {};
    const parent = isObject(fields.parent) ? fields.parent : {};
    const parentFields = isObject(parent.fields) ? parent.fields : {};
    const priority = isObject(fields.priority) ? fields.priority : {};
    const subtask =
      issueType.subtask === true ||
      issueType.hierarchyLevel === -1 ||
      SUBTASK_TYPE.test(text(issueType.name) ?? '');
    // Only the parent of a sub-task is a "ticket cha"; the key is checked before it is used in a link.
    const rawParent = subtask ? text(parent.key) : undefined;
    const parentKey = rawParent && ISSUE_KEY.test(rawParent) ? rawParent : null;
    const due = text(fields.duedate);
    // Only the display name: the e-mail address and account id are never kept.
    const assignee = isObject(fields.assignee) ? (text(fields.assignee.displayName) ?? null) : null;
    return [
      {
        key,
        title: text(fields.summary) ?? key,
        type: subtask ? 'Sub-task' : (text(issueType.name) ?? 'Task'),
        priority: toPriority(text(priority.name)),
        status: text(status.name) ?? '',
        statusCategory: toStatusCategory(text(category.key), text(category.name)),
        due: due && /^\d{4}-\d{2}-\d{2}/.test(due) ? due.slice(0, 10) : null,
        parentKey,
        parentTitle: parentKey ? (text(parentFields.summary) ?? null) : null,
        resolvedAt: text(fields.resolutiondate) ?? null,
        sprint: activeSprint(fields),
        url: `${siteUrl.replace(/\/+$/, '')}/browse/${key}`,
        mine,
        assignee,
        created: text(fields.created) ?? null,
      },
    ];
  });
}

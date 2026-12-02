import type { JiraIssue } from '@dev-cockpit/shared';
import { ISSUE_KEY, JiraSourceError, descriptionText, parseIssues, type JiraSource } from './jira-source.js';

/** The part of an MCP connection this module needs. */
export interface McpSession {
  listTools(): Promise<{ name: string; inputSchema: { properties?: Record<string, unknown> } }[]>;
  /** Calls a tool and resolves to the text of its result. */
  callTool(name: string, args: Record<string, unknown>): Promise<string>;
  close(): Promise<void>;
}

export type McpConnect = (options: { interactive: boolean }) => Promise<McpSession>;

const SEARCH_TOOL = 'searchJiraIssuesUsingJql';
const ISSUE_TOOL = 'getJiraIssue';
const RESOURCES_TOOL = 'getAccessibleAtlassianResources';
const FIELDS = [
  'summary',
  'status',
  'priority',
  'issuetype',
  'parent',
  'duedate',
  'resolutiondate',
  'customfield_10020',
  'assignee',
  'created',
];
const MAX_RESULTS = 100;
const MAX_PROJECT_RESULTS = 200;
const MAX_PARENTS = 50;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]*$/;

/** Open tickets and the ones finished in the last 14 days; `JiraService.list()` keeps only today's. */
const MY_ISSUES =
  'assignee = currentUser() AND (statusCategory != Done OR resolved >= -14d) ORDER BY priority DESC, updated DESC';

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new JiraSourceError('error', 'Atlassian MCP trả dữ liệu không đọc được');
  }
}

/** The `fields` object of the first issue in a `getJiraIssue` result, whatever envelope surrounds it. */
function findFields(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 4 || typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.fields === 'object' && record.fields !== null)
    return record.fields as Record<string, unknown>;
  for (const child of Object.values(record)) {
    const found = findFields(child, depth + 1);
    if (found) return found;
  }
  return null;
}

interface Connected {
  session: McpSession;
  tools: Awaited<ReturnType<McpSession['listTools']>>;
  site: { cloudId: string; url: string };
}

/**
 * Reads Jira through Atlassian's MCP server. Tool arguments are built from the schema the server
 * advertises, so optional parameters that a server version does not know are simply not sent.
 */
export class AtlassianMcpJiraSource implements JiraSource {
  constructor(
    private readonly connect: McpConnect,
    /** Part of the site URL to pick when the account can see several Jira sites. */
    private readonly preferredSite?: string,
  ) {}

  async listMyIssues(options: { interactive: boolean }): Promise<JiraIssue[]> {
    return this.with(options, async (connected) => {
      const mine = await this.search(connected, MY_ISSUES, true, MAX_RESULTS);
      const parents = mine.filter((issue) => issue.type !== 'Sub-task').map((issue) => issue.key);
      if (parents.length === 0) return mine;

      // Keys were validated by parseIssues, so they are safe to place into JQL.
      const children = await this.search(
        connected,
        `parent in (${parents.slice(0, MAX_PARENTS).join(', ')}) AND issuetype in subTaskIssueTypes() ORDER BY key ASC`,
        false,
        MAX_RESULTS,
      );
      const known = new Set(mine.map((issue) => issue.key));
      return [...mine, ...children.filter((issue) => !known.has(issue.key))];
    });
  }

  async listProjectIssues(projects: string[], options: { interactive: boolean }): Promise<JiraIssue[]> {
    const keys = projects.filter((key) => PROJECT_KEY.test(key));
    if (keys.length === 0) return [];
    return this.with(options, (connected) =>
      this.search(
        connected,
        `project in (${keys.join(', ')}) AND (statusCategory != Done OR resolved >= -14d) ORDER BY updated DESC`,
        false,
        MAX_PROJECT_RESULTS,
      ),
    );
  }

  async getIssueDescription(key: string, options: { interactive: boolean }): Promise<string | null> {
    if (!ISSUE_KEY.test(key)) throw new JiraSourceError('error', 'Mã ticket không hợp lệ');
    return this.with(options, async ({ session, tools, site }) => {
      const tool = tools.find((entry) => entry.name === ISSUE_TOOL);
      if (!tool) throw new JiraSourceError('error', `Atlassian MCP không có công cụ ${ISSUE_TOOL}`);
      const accepts = new Set(Object.keys(tool.inputSchema.properties ?? {}));
      const args: Record<string, unknown> = { issueIdOrKey: key };
      if (accepts.has('cloudId') && site.cloudId) args.cloudId = site.cloudId;
      if (accepts.has('fields')) args.fields = ['description'];
      const fields = findFields(parseJson(await session.callTool(ISSUE_TOOL, args)));
      return descriptionText(fields?.description);
    });
  }

  private async with<T>(
    options: { interactive: boolean },
    work: (connected: Connected) => Promise<T>,
  ): Promise<T> {
    const session = await this.connect(options);
    try {
      const tools = await session.listTools();
      const site = await this.site(
        session,
        tools.some((tool) => tool.name === RESOURCES_TOOL),
      );
      return await work({ session, tools, site });
    } finally {
      await session.close().catch(() => undefined);
    }
  }

  private async search(
    { session, tools, site }: Connected,
    jql: string,
    mine: boolean,
    limit: number,
  ): Promise<JiraIssue[]> {
    const search = tools.find((tool) => tool.name === SEARCH_TOOL);
    if (!search) {
      throw new JiraSourceError(
        'error',
        `Atlassian MCP không có công cụ ${SEARCH_TOOL} (cần quyền search_jira)`,
      );
    }
    const accepts = new Set(Object.keys(search.inputSchema.properties ?? {}));
    const args: Record<string, unknown> = { jql };
    if (accepts.has('cloudId') && site.cloudId) args.cloudId = site.cloudId;
    if (accepts.has('fields')) args.fields = FIELDS;
    if (offersFullView(search.inputSchema.properties)) args.view = 'full';
    if (accepts.has('maxResults')) args.maxResults = limit;
    else if (accepts.has('limit')) args.limit = limit;
    return parseIssues(parseJson(await session.callTool(SEARCH_TOOL, args)), site.url, mine);
  }

  private async site(
    session: McpSession,
    hasResourcesTool: boolean,
  ): Promise<{ cloudId: string; url: string }> {
    if (!hasResourcesTool) return { cloudId: '', url: '' };
    const sites = findSites(parseJson(await session.callTool(RESOURCES_TOOL, {})));
    const wanted = this.preferredSite?.toLowerCase();
    const site = (wanted && sites.find((entry) => entry.url.toLowerCase().includes(wanted))) || sites[0];
    if (!site) throw new JiraSourceError('error', 'Tài khoản Atlassian không thấy site Jira nào');
    return site;
  }
}

/**
 * Whether the search tool offers the 'full' view. Atlassian MCP v2 trims results to 'compact' by
 * default, which drops `parent` (and the resolution date) even when they are asked for in `fields`
 * (observed 01/12/2026); 'full' returns exactly the fields asked for.
 */
function offersFullView(properties: Record<string, unknown> | undefined): boolean {
  const view = properties?.view;
  if (typeof view !== 'object' || view === null) return false;
  const values = (view as { enum?: unknown }).enum;
  return !Array.isArray(values) || values.includes('full');
}

/**
 * The sites in a `getAccessibleAtlassianResources` result. v1 returned a bare array of `{ id, url }`;
 * v2 returns `{ data: { resources: [{ cloudId, url }] } }`. Both are accepted.
 */
function findSites(raw: unknown): { cloudId: string; url: string }[] {
  const envelope = (value: unknown): unknown => {
    if (Array.isArray(value) || typeof value !== 'object' || value === null) return value;
    const record = value as Record<string, unknown>;
    return envelope(record.data ?? record.resources ?? []);
  };
  const list = envelope(raw);
  return (Array.isArray(list) ? list : []).flatMap((entry) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const record = entry as Record<string, unknown>;
    const cloudId = typeof record.cloudId === 'string' ? record.cloudId : record.id;
    return typeof cloudId === 'string' && typeof record.url === 'string'
      ? [{ cloudId, url: record.url }]
      : [];
  });
}

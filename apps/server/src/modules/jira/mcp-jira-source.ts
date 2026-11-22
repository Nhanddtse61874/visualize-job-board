import type { JiraIssue } from '@dev-cockpit/shared';
import { JiraSourceError, parseIssues, type JiraSource } from './jira-source.js';

/** The part of an MCP connection this module needs. */
export interface McpSession {
  listTools(): Promise<{ name: string; inputSchema: { properties?: Record<string, unknown> } }[]>;
  /** Calls a tool and resolves to the text of its result. */
  callTool(name: string, args: Record<string, unknown>): Promise<string>;
  close(): Promise<void>;
}

export type McpConnect = (options: { interactive: boolean }) => Promise<McpSession>;

const SEARCH_TOOL = 'searchJiraIssuesUsingJql';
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
];
const MAX_RESULTS = 100;
const MAX_PARENTS = 50;

const MY_ISSUES =
  'assignee = currentUser() AND (statusCategory != Done OR resolved >= startOfDay()) ORDER BY priority DESC, updated DESC';

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new JiraSourceError('error', 'Atlassian MCP trả dữ liệu không đọc được');
  }
}

/**
 * Reads the user's Jira tickets through Atlassian's MCP server (tool `searchJiraIssuesUsingJql`).
 * Tool arguments are built from the schema the server advertises, so optional parameters that a
 * server version does not know are simply not sent.
 */
export class AtlassianMcpJiraSource implements JiraSource {
  constructor(
    private readonly connect: McpConnect,
    /** Part of the site URL to pick when the account can see several Jira sites. */
    private readonly preferredSite?: string,
  ) {}

  async listMyIssues(options: { interactive: boolean }): Promise<JiraIssue[]> {
    const session = await this.connect(options);
    try {
      const tools = await session.listTools();
      const search = tools.find((tool) => tool.name === SEARCH_TOOL);
      if (!search) {
        throw new JiraSourceError(
          'error',
          `Atlassian MCP không có công cụ ${SEARCH_TOOL} (cần quyền search_jira)`,
        );
      }
      const accepts = new Set(Object.keys(search.inputSchema.properties ?? {}));
      const site = await this.site(
        session,
        tools.some((tool) => tool.name === RESOURCES_TOOL),
      );

      const run = async (jql: string, mine: boolean): Promise<JiraIssue[]> => {
        const args: Record<string, unknown> = { jql };
        if (accepts.has('cloudId') && site.cloudId) args.cloudId = site.cloudId;
        if (accepts.has('fields')) args.fields = FIELDS;
        if (accepts.has('maxResults')) args.maxResults = MAX_RESULTS;
        else if (accepts.has('limit')) args.limit = MAX_RESULTS;
        return parseIssues(parseJson(await session.callTool(SEARCH_TOOL, args)), site.url, mine);
      };

      const mine = await run(MY_ISSUES, true);
      const parents = mine.filter((issue) => issue.type !== 'Sub-task').map((issue) => issue.key);
      if (parents.length === 0) return mine;

      // Keys were validated by parseIssues, so they are safe to place into JQL.
      const children = await run(
        `parent in (${parents.slice(0, MAX_PARENTS).join(', ')}) ORDER BY key ASC`,
        false,
      );
      const known = new Set(mine.map((issue) => issue.key));
      return [...mine, ...children.filter((issue) => !known.has(issue.key))];
    } finally {
      await session.close().catch(() => undefined);
    }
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

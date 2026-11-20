import { randomBytes } from 'node:crypto';
import { UnauthorizedError, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from '@modelcontextprotocol/sdk/shared/auth.js';
import type { AtlassianConfig } from '../../config/env.js';
import type { KvRepo } from '../../db/kv.repo.js';
import { APP_VERSION } from '../../version.js';
import { JiraSourceError } from './jira-source.js';
import type { McpConnect, McpSession } from './mcp-jira-source.js';

const KV_KEY = 'atlassian.oauth';

interface StoredOAuth {
  client?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  verifier?: string;
  state?: string;
}

/** Opens a URL in the user's browser. */
export type UrlOpener = (url: string) => Promise<void>;

/**
 * OAuth state for the Atlassian MCP server, kept in the local database. Tokens never leave the
 * server process: no API route or realtime event returns them.
 */
class KvOAuthProvider implements OAuthClientProvider {
  redirected = false;

  constructor(
    private readonly kv: KvRepo,
    readonly redirectUrl: string,
    private readonly openUrl: UrlOpener,
  ) {}

  private read(): StoredOAuth {
    return (this.kv.read(KV_KEY) as StoredOAuth | undefined) ?? {};
  }

  private save(change: Partial<StoredOAuth>): void {
    this.kv.write(KV_KEY, { ...this.read(), ...change });
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Dev Cockpit',
      redirect_uris: [this.redirectUrl],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }

  state(): string {
    const state = randomBytes(24).toString('base64url');
    this.save({ state });
    return state;
  }

  expectedState(): string | undefined {
    return this.read().state;
  }

  clientInformation(): OAuthClientInformationMixed | undefined {
    return this.read().client;
  }

  saveClientInformation(client: OAuthClientInformationMixed): void {
    this.save({ client });
  }

  tokens(): OAuthTokens | undefined {
    return this.read().tokens;
  }

  saveTokens(tokens: OAuthTokens): void {
    this.save({ tokens });
  }

  async redirectToAuthorization(authorizationUrl: URL): Promise<void> {
    this.redirected = true;
    await this.openUrl(authorizationUrl.toString());
  }

  saveCodeVerifier(verifier: string): void {
    this.save({ verifier });
  }

  codeVerifier(): string {
    const verifier = this.read().verifier;
    if (!verifier) throw new Error('No PKCE verifier stored');
    return verifier;
  }

  invalidateCredentials(scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery'): void {
    if (scope === 'all') this.kv.write(KV_KEY, {});
    else if (scope === 'client') this.save({ client: undefined });
    else if (scope === 'tokens') this.save({ tokens: undefined });
    else if (scope === 'verifier') this.save({ verifier: undefined });
  }
}

function toSession(client: Client): McpSession {
  return {
    async listTools() {
      const { tools } = await client.listTools();
      return tools.map((tool) => ({ name: tool.name, inputSchema: tool.inputSchema }));
    },
    async callTool(name, args) {
      const result = await client.callTool({ name, arguments: args });
      const blocks = Array.isArray(result.content)
        ? (result.content as { type: string; text?: string }[])
        : [];
      const text = blocks
        .filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('\n');
      if (result.isError)
        throw new JiraSourceError('error', text.slice(0, 200) || `Atlassian MCP báo lỗi ở ${name}`);
      return text;
    },
    close: () => client.close(),
  };
}

/**
 * Connects to Atlassian's remote MCP server.
 * - With `ATLASSIAN_EMAIL` + `ATLASSIAN_API_TOKEN` in `.env`: HTTP Basic, no browser involved.
 * - Otherwise: OAuth 2.1 in the browser, once; the tokens are then stored and refreshed.
 */
export class AtlassianMcpConnector {
  private pending: { transport: StreamableHTTPClientTransport; provider: KvOAuthProvider } | null = null;

  constructor(
    private readonly config: AtlassianConfig,
    private readonly kv: KvRepo,
    private readonly redirectUrl: string,
    private readonly openUrl: UrlOpener,
  ) {}

  /** True when a sign-in exists or an API token is configured, so connecting needs no browser. */
  hasCredentials(): boolean {
    if (this.config.apiToken) return true;
    return Boolean(((this.kv.read(KV_KEY) as StoredOAuth | undefined) ?? {}).tokens);
  }

  readonly connect: McpConnect = async ({ interactive }) => {
    const client = new Client({ name: 'dev-cockpit', version: APP_VERSION });
    const url = new URL(this.config.mcpUrl);

    if (this.config.apiToken) {
      if (!this.config.email) {
        throw new JiraSourceError('unconfigured', 'Thiếu ATLASSIAN_EMAIL trong .env');
      }
      const basic = Buffer.from(`${this.config.email}:${this.config.apiToken}`).toString('base64');
      const transport = new StreamableHTTPClientTransport(url, {
        requestInit: { headers: { Authorization: `Basic ${basic}` } },
      });
      try {
        await client.connect(transport);
      } catch (error) {
        throw toSourceError(
          error,
          'Atlassian từ chối API token · kiểm tra .env và việc admin bật API token cho MCP',
        );
      }
      return toSession(client);
    }

    if (!interactive && !this.hasCredentials()) {
      throw new JiraSourceError(
        'unconfigured',
        'Chưa đăng nhập Atlassian · tắt rồi bật lại Jira để mở trang đăng nhập',
      );
    }

    const provider = new KvOAuthProvider(
      this.kv,
      this.redirectUrl,
      interactive ? this.openUrl : async () => undefined,
    );
    const transport = new StreamableHTTPClientTransport(url, { authProvider: provider });
    try {
      await client.connect(transport);
    } catch (error) {
      if (error instanceof UnauthorizedError && provider.redirected && interactive) {
        this.pending = { transport, provider };
        throw new JiraSourceError('unconfigured', 'Đang chờ bạn đăng nhập Atlassian trên trình duyệt');
      }
      throw toSourceError(error, 'Chưa đăng nhập Atlassian · tắt rồi bật lại Jira để mở trang đăng nhập');
    }
    return toSession(client);
  };

  /** Completes the browser sign-in with the code Atlassian sent to the redirect URL. */
  async finishAuth(code: string, state: string): Promise<void> {
    const pending = this.pending;
    const expected = pending?.provider.expectedState();
    if (!pending || !expected || state !== expected) {
      throw Object.assign(new Error('Yêu cầu đăng nhập không hợp lệ hoặc đã hết hạn'), { statusCode: 400 });
    }
    this.pending = null;
    await pending.transport.finishAuth(code);
  }
}

function toSourceError(error: unknown, unauthorizedMessage: string): JiraSourceError {
  if (error instanceof JiraSourceError) return error;
  if (error instanceof UnauthorizedError || /\b401\b|unauthorized/i.test(String((error as Error)?.message))) {
    return new JiraSourceError('unconfigured', unauthorizedMessage);
  }
  return new JiraSourceError('error', 'Không kết nối được Atlassian MCP');
}

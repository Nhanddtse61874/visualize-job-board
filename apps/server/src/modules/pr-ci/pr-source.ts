import { execFile } from 'node:child_process';
import type { PrCiState, PullRequest } from '@dev-cockpit/shared';

/** Where pull requests come from. The real one is the GitHub CLI; tests pass a fake. */
export interface PrSource {
  list(now: Date): Promise<PullRequest[]>;
}

export class PrSourceError extends Error {
  constructor(
    readonly state: 'unconfigured' | 'error',
    message: string,
  ) {
    super(message);
  }
}

/** Runs `gh` with the given arguments and resolves to its stdout. */
export type GhExec = (args: readonly string[]) => Promise<string>;

const GH_TIMEOUT_MS = 30_000;
const SEARCH_FIELDS = 'number,title,repository,author,isDraft,url,state,closedAt';
const MAX_OPEN = 20;
const MERGED_WINDOW_DAYS = 7;
const TICKET = /\b[A-Z][A-Z0-9]+-\d+\b/;

const defaultExec: GhExec = (args) =>
  new Promise((resolve, reject) => {
    // execFile passes arguments as an array: nothing is interpreted by a shell.
    execFile(
      'gh',
      [...args],
      { timeout: GH_TIMEOUT_MS, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (!error) return resolve(stdout);
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return reject(new PrSourceError('unconfigured', 'Chưa cài GitHub CLI (gh)'));
        }
        if (/gh auth login|not logged in|authentication/i.test(stderr)) {
          return reject(new PrSourceError('unconfigured', 'Chưa đăng nhập GitHub CLI · chạy gh auth login'));
        }
        const firstLine = stderr.trim().split(/\r?\n/)[0];
        reject(new PrSourceError('error', firstLine || 'GitHub CLI báo lỗi'));
      },
    );
  });

interface SearchItem {
  number: number;
  title: string;
  repository: { nameWithOwner: string };
  author: { login: string };
  isDraft: boolean;
  url: string;
  state: string;
  closedAt: string | null;
}

interface CheckItem {
  status?: string;
  conclusion?: string;
  state?: string;
}

/** Collapses the checks of a pull request into one state. */
export function ciStateOf(checks: readonly CheckItem[]): PrCiState {
  if (checks.length === 0) return 'none';
  const results = checks.map((check) =>
    (check.conclusion || check.state || check.status || '').toUpperCase(),
  );
  const failed = ['FAILURE', 'ERROR', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE'];
  if (results.some((result) => failed.includes(result))) return 'fail';
  const running = ['PENDING', 'IN_PROGRESS', 'QUEUED', 'EXPECTED', 'WAITING', 'REQUESTED', ''];
  if (results.some((result) => running.includes(result))) return 'run';
  return 'pass';
}

export function ticketOf(...texts: string[]): string | null {
  for (const text of texts) {
    const match = text.match(TICKET);
    if (match) return match[0];
  }
  return null;
}

const two = (value: number): string => String(value).padStart(2, '0');
const isoDay = (date: Date): string =>
  `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/**
 * Pull requests of the signed-in GitHub user, through the `gh` CLI and its existing sign-in:
 * those waiting for the user's review, the user's own open ones (agents open PRs under the
 * user's account), and the ones merged in the last week.
 */
export class GhPrSource implements PrSource {
  constructor(private readonly exec: GhExec = defaultExec) {}

  async list(now: Date): Promise<PullRequest[]> {
    const since = new Date(now);
    since.setDate(since.getDate() - MERGED_WINDOW_DAYS);
    const search = (...filters: string[]): Promise<SearchItem[]> =>
      this.json(['search', 'prs', ...filters, '--limit', '30', '--json', SEARCH_FIELDS]);

    const [toReview, mineOpen, merged] = await Promise.all([
      search('--review-requested=@me', '--state=open'),
      search('--author=@me', '--state=open'),
      search('--author=@me', '--merged', '--merged-at', `>=${isoDay(since)}`),
    ]);

    const reviewUrls = new Set(toReview.map((item) => item.url));
    const open = [...toReview, ...mineOpen.filter((item) => !reviewUrls.has(item.url))].slice(0, MAX_OPEN);

    const openPrs = await Promise.all(
      open.map(async (item): Promise<PullRequest> => {
        const detail = await this.json<{ statusCheckRollup: CheckItem[] | null; headRefName: string }>([
          'pr',
          'view',
          item.url,
          '--json',
          'statusCheckRollup,headRefName',
        ]);
        const branch = detail.headRefName ?? '';
        const ticket = ticketOf(item.title, branch);
        const review = item.isDraft ? 'draft' : reviewUrls.has(item.url) ? 'mine' : 'open';
        const lead = ticket ?? item.repository.nameWithOwner;
        return {
          ...base(item, ticket),
          branch,
          ci: ciStateOf(detail.statusCheckRollup ?? []),
          review,
          mergedAt: null,
          meta: reviewUrls.has(item.url) ? `${lead} · của ${item.author.login}` : `${lead} · ${branch}`,
        };
      }),
    );

    const mergedPrs = merged.map((item): PullRequest => {
      const ticket = ticketOf(item.title);
      const mergedAt = item.closedAt ? new Date(item.closedAt) : null;
      const when = mergedAt ? ` · merge ${two(mergedAt.getDate())}/${two(mergedAt.getMonth() + 1)}` : '';
      return {
        ...base(item, ticket),
        branch: '',
        ci: 'pass',
        review: 'merged',
        mergedAt: item.closedAt,
        meta: `${ticket ?? item.repository.nameWithOwner}${when}`,
      };
    });

    return [...openPrs, ...mergedPrs];
  }

  private async json<T>(args: readonly string[]): Promise<T> {
    const stdout = await this.exec(args);
    try {
      return JSON.parse(stdout) as T;
    } catch {
      throw new PrSourceError('error', 'GitHub CLI trả dữ liệu không đọc được');
    }
  }
}

function base(item: SearchItem, ticket: string | null) {
  return {
    number: item.number,
    title: item.title,
    repo: item.repository.nameWithOwner,
    url: item.url,
    author: item.author.login,
    ticket,
  };
}

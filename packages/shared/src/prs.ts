/** State of the checks of a pull request. */
export type PrCiState = 'pass' | 'run' | 'fail' | 'none';

/**
 * Where a pull request stands for the user:
 * `mine` waits for the user's review, `draft` is not ready, `open` has no review yet, `merged` is done.
 */
export type PrReviewState = 'mine' | 'draft' | 'open' | 'merged';

export interface PullRequest {
  number: number;
  title: string;
  /** `owner/name` */
  repo: string;
  url: string;
  author: string;
  /** Head branch; empty when unknown. */
  branch: string;
  /** Jira key found in the title or branch, e.g. `PROJ-142`. */
  ticket: string | null;
  ci: PrCiState;
  review: PrReviewState;
  /** ISO timestamp of the merge; null while open. */
  mergedAt: string | null;
  /** The line under the title, e.g. `PROJ-145 · của Quang Huy`. */
  meta: string;
}

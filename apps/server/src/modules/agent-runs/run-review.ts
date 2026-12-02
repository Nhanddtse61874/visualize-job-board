import { closedByUser, type SessionInfo } from '@dev-cockpit/shared';

/** What the dashboard knows about the user's reviews of finished phases. */
export interface Reviews {
  /** Session id → ISO time at which the user pressed "Duyệt kết quả". */
  approvals: ReadonlyMap<string, string>;
  /** Phases that stopped before this ISO moment finished before reviews existed and count as accepted; null: none. */
  since: string | null;
}

export const NO_REVIEWS: Reviews = { approvals: new Map(), since: null };

/** When the session last stopped (the last sign of life when the stop time is unknown). */
export function stopOf(session: Pick<SessionInfo, 'stoppedAt' | 'updatedAt'>): string {
  return session.stoppedAt ?? session.updatedAt;
}

/**
 * When a stopped session was accepted, which is the day a ticket counts as done by an agent: the first sign
 * after it stopped that the result was taken: the user's approval, closing the session, or one of `signals`
 * (a merged PR, a ticket done in Jira, another phase or a sub-task that went on). When none is known, the
 * moment it stopped.
 */
export function settledAtOf(
  session: Pick<SessionInfo, 'id' | 'ended' | 'endReason' | 'stoppedAt' | 'updatedAt'>,
  reviews: Reviews,
  signals: readonly (string | null)[] = [],
): string {
  const stop = stopOf(session);
  const stopMs = Date.parse(stop);
  const moments: string[] = [];
  const approved = reviews.approvals.get(session.id);
  if (approved !== undefined) moments.push(approved);
  if (closedByUser(session)) moments.push(session.updatedAt);
  for (const signal of signals) if (signal !== null) moments.push(signal);
  const after = moments.filter((at) => Date.parse(at) >= stopMs);
  return after.length === 0
    ? stop
    : after.reduce((first, at) => (Date.parse(at) < Date.parse(first) ? at : first));
}

/**
 * Whether the user accepted the result of a stopped session: they approved it on the dashboard after
 * it last stopped, closed the session, or it stopped before reviews existed. Signals of the run itself
 * (another phase active since, a merged PR, a ticket done in Jira) are checked by the run builder.
 */
export function sessionAccepted(
  session: Pick<SessionInfo, 'id' | 'ended' | 'endReason' | 'stoppedAt' | 'updatedAt'>,
  reviews: Reviews,
): boolean {
  // The exit of a headless resume ("Nhắn cho agent") is not the user closing the session.
  if (closedByUser(session)) return true;
  const stop = Date.parse(stopOf(session));
  if (reviews.since !== null && stop < Date.parse(reviews.since)) return true;
  const approved = reviews.approvals.get(session.id);
  return approved !== undefined && Date.parse(approved) >= stop;
}

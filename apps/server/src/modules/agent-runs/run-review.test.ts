import { describe, expect, it } from 'vitest';
import { NO_REVIEWS, sessionAccepted, type Reviews } from './run-review.js';

const at = (hour: number, minute: number): string => new Date(2026, 10, 20, hour, minute).toISOString();
const session = (
  overrides: {
    ended?: boolean;
    endReason?: string | null;
    stoppedAt?: string | null;
    updatedAt?: string;
  } = {},
) => ({
  id: 's1',
  ended: false,
  endReason: null as string | null,
  stoppedAt: at(9, 30) as string | null,
  updatedAt: at(9, 30),
  ...overrides,
});
const approved = (when: string): Reviews => ({ approvals: new Map([['s1', when]]), since: null });

describe('sessionAccepted', () => {
  it('accepts a result the user approved after it last stopped', () => {
    expect(sessionAccepted(session(), approved(at(9, 31)))).toBe(true);
    expect(sessionAccepted(session(), approved(at(9, 29)))).toBe(false);
  });

  it('does not accept a result nobody reviewed', () => {
    expect(sessionAccepted(session(), NO_REVIEWS)).toBe(false);
  });

  it('takes a session the user closed as accepted', () => {
    for (const endReason of ['prompt_input_exit', 'logout', 'clear']) {
      expect(sessionAccepted(session({ ended: true, endReason }), NO_REVIEWS)).toBe(true);
    }
  });

  it('does not take the exit of a headless resume, or an end with no reason, as the user accepting', () => {
    expect(sessionAccepted(session({ ended: true, endReason: 'other' }), NO_REVIEWS)).toBe(false);
    expect(sessionAccepted(session({ ended: true, endReason: null }), NO_REVIEWS)).toBe(false);
  });

  it('keeps phases that stopped before reviews existed', () => {
    expect(sessionAccepted(session(), { approvals: new Map(), since: at(10, 0) })).toBe(true);
    expect(sessionAccepted(session(), { approvals: new Map(), since: at(9, 0) })).toBe(false);
  });

  it('falls back to the last update when the stop time is unknown', () => {
    const unknownStop = session({ stoppedAt: null });
    expect(sessionAccepted(unknownStop, approved(at(9, 31)))).toBe(true);
    expect(sessionAccepted(unknownStop, approved(at(9, 29)))).toBe(false);
  });
});

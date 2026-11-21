import type { TranscriptFailure } from '@dev-cockpit/shared';

/** What a transcript source needs to find the transcript of one meeting. */
export interface TranscriptRequest {
  id: string;
  title: string;
  /** ISO timestamps. */
  startAt: string;
  endAt: string;
  joinUrl: string | null;
}

export type TranscriptResult = { ok: true; text: string } | { ok: false; reason: TranscriptFailure };

/** Fetches the transcript of a meeting the user organised. */
export interface TranscriptSource {
  /** False when this machine has no way to fetch transcripts: every meeting then waits for an upload. */
  readonly available: boolean;
  fetch(meeting: TranscriptRequest): Promise<TranscriptResult>;
}

/**
 * The only source shipped for now: Outlook and Copilot do not hand Teams transcripts to a local app,
 * so every meeting follows the manual path. A Microsoft Graph source can replace it later.
 */
export class UnavailableTranscriptSource implements TranscriptSource {
  readonly available = false;

  async fetch(): Promise<TranscriptResult> {
    return { ok: false, reason: 'no-transcript' };
  }
}

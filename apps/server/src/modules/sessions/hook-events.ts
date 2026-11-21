import { z } from 'zod';

/**
 * Input of Claude Code hooks, as documented at https://code.claude.com/docs/en/hooks
 * (checked 2026-11): every event carries `session_id`, `transcript_path`, `cwd` and
 * `hook_event_name`; the fields below are the event-specific ones the dashboard reads.
 * Unknown fields are dropped and unknown event names are accepted, so a newer Claude Code
 * never makes the endpoint fail.
 */

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Long texts are shortened instead of rejected. */
const clipped = (max: number) =>
  z
    .string()
    .transform((value) => (value.length > max ? `${value.slice(0, max - 1)}…` : value))
    .optional()
    .catch(undefined);

export const hookEventSchema = z.object({
  session_id: z.string().regex(SESSION_ID),
  hook_event_name: z.string().min(1).max(64),
  transcript_path: clipped(2048),
  cwd: clipped(1024),
  /** Present when the hook fires inside a subagent. */
  agent_id: clipped(128),
  /** Agent name: of the subagent, or of a session started with `claude --agent <name>`. */
  agent_type: clipped(128),
  /** SessionStart: `startup`, `resume`, `clear`, `compact` or `fork`. */
  source: clipped(32),
  /** SessionStart: model id. */
  model: clipped(128),
  /** SessionStart, UserPromptSubmit: custom title of the session. */
  session_title: clipped(200),
  /** Stop, SubagentStop, StopFailure. */
  last_assistant_message: clipped(2000),
  /** StopFailure: error type such as `rate_limit`. */
  error: clipped(128),
  error_details: clipped(1000),
  /** Notification. */
  message: clipped(1000),
  notification_type: clipped(64),
  /** SessionEnd. */
  reason: clipped(64),
});

export type HookEvent = z.infer<typeof hookEventSchema>;

/** Events `npm run hooks:install` subscribes to. The design names the first four; the rest tell when a turn starts, fails or the session closes. */
export const HOOK_EVENT_NAMES = [
  'SessionStart',
  'SubagentStart',
  'Stop',
  'Notification',
  'UserPromptSubmit',
  'SubagentStop',
  'StopFailure',
  'SessionEnd',
] as const;

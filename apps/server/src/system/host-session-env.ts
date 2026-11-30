/**
 * Variables a Claude Code session sets for the processes it starts. A server started from inside a
 * Claude Code session (for example from its terminal tool) inherits them, and so would every
 * `claude` the server opens. An interactive `claude` that inherits them runs as a child of that
 * session and does not keep its conversation: the transcript is never written, so the session can
 * neither be resumed nor be sent a message (checked 30/11/2026, Claude Code 2.1.332).
 *
 * Only the session's own wiring is listed. Settings the user chose (`CLAUDE_CONFIG_DIR`,
 * `CLAUDE_CODE_USE_BEDROCK`, `ANTHROPIC_*`, ...) are kept.
 */
const HOST_SESSION_VARIABLES = [
  'CLAUDECODE',
  'CLAUDE_PID',
  'CLAUDE_AGENT_SDK_VERSION',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_CODE_CHILD_NOTES_DIR',
  'CLAUDE_CODE_MESSAGING_SOCKET',
  'CLAUDE_CODE_MESSAGING_TOKEN',
  'CLAUDE_CODE_SESSION_ATTENDED',
  'CLAUDE_CODE_EMIT_STARTUP_TIMING',
  'CLAUDE_CODE_STARTUP_FAILURE_RESULTS',
  'CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING',
  'CLAUDE_CODE_QUESTION_PREVIEW_FORMAT',
] as const;

/** Removes, in place, what a Claude Code session that started this process handed down to it. */
export function removeHostClaudeSession(env: NodeJS.ProcessEnv): void {
  for (const name of HOST_SESSION_VARIABLES) delete env[name];
}

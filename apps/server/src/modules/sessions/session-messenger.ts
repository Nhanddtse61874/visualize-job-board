import { query, type Options } from '@anthropic-ai/claude-agent-sdk';
import { APP_VERSION } from '../../version.js';

export interface SessionMessage {
  /** A validated session id (UUID). */
  sessionId: string;
  /** Working folder of the session; Claude Code looks the session up by it. */
  cwd: string;
  text: string;
}

/** Sends a message into an existing Claude Code session. Tests and demo mode never use the real one. */
export interface SessionMessenger {
  /** Resolves when the session has answered; rejects with a readable reason when it could not. */
  send(message: SessionMessage): Promise<void>;
}

/**
 * Resumes the session through the Claude Agent SDK, under the user's existing Claude Code sign-in.
 * The session keeps its own configuration (user, project and local settings, so the team's plugin
 * and its agents apply). Nothing is approved on the user's behalf: with `dontAsk`, a tool that the
 * user's own settings do not already allow is denied instead of prompting.
 */
export class ClaudeSdkSessionMessenger implements SessionMessenger {
  async send(message: SessionMessage): Promise<void> {
    const options: Options = {
      resume: message.sessionId,
      cwd: message.cwd,
      settingSources: ['user', 'project', 'local'],
      permissionMode: 'dontAsk',
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: `dev-cockpit/${APP_VERSION}` },
    };
    for await (const event of query({ prompt: message.text, options })) {
      if (event.type !== 'result') continue;
      if (event.subtype !== 'success') {
        throw new Error(event.errors.join('; ') || `Claude dừng: ${event.subtype}`);
      }
      if (event.is_error) throw new Error(event.result || 'Claude trả về lỗi');
      return;
    }
    throw new Error('Claude kết thúc mà không trả kết quả');
  }
}

import { describe, expect, it } from 'vitest';
import { removeHostClaudeSession } from './host-session-env.js';

/** What a Claude Code session in VS Code hands its child processes (seen 30/11/2026, v2.1.332). */
const HOST_SESSION = {
  CLAUDECODE: '1',
  CLAUDE_PID: '21744',
  CLAUDE_AGENT_SDK_VERSION: '0.3.332',
  CLAUDE_CODE_ENTRYPOINT: 'claude-vscode',
  CLAUDE_CODE_SESSION_ID: 'c298e829-87ca-4cba-a1d2-16fc52916337',
  CLAUDE_CODE_CHILD_SESSION: '1',
  CLAUDE_CODE_CHILD_NOTES_DIR: 'C:\\Temp\\claude\\c298e829\\started',
  CLAUDE_CODE_MESSAGING_SOCKET: '\\\\.\\pipe\\LOCAL\\cc-msg-x',
  CLAUDE_CODE_MESSAGING_TOKEN: 'secret',
  CLAUDE_CODE_SESSION_ATTENDED: '1',
  CLAUDE_CODE_EMIT_STARTUP_TIMING: '1',
  CLAUDE_CODE_STARTUP_FAILURE_RESULTS: '1',
  CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING: 'true',
  CLAUDE_CODE_QUESTION_PREVIEW_FORMAT: 'markdown',
};

describe('removeHostClaudeSession', () => {
  it('removes what the Claude Code session that started the server handed down', () => {
    const env: NodeJS.ProcessEnv = { ...HOST_SESSION, PATH: 'C:\\Windows' };
    removeHostClaudeSession(env);
    expect(env).toEqual({ PATH: 'C:\\Windows' });
  });

  it("keeps the user's own Claude settings", () => {
    const own = {
      CLAUDE_CONFIG_DIR: 'D:\\claude',
      CLAUDE_CODE_USE_BEDROCK: '1',
      CLAUDE_CODE_GIT_BASH_PATH: 'C:\\Git\\bin\\bash.exe',
      ANTHROPIC_MODEL: 'claude-opus-5-5',
    };
    const env: NodeJS.ProcessEnv = { ...own, ...HOST_SESSION };
    removeHostClaudeSession(env);
    expect(env).toEqual(own);
  });

  it('changes nothing when the server was not started from Claude Code', () => {
    const env: NodeJS.ProcessEnv = { PATH: 'C:\\Windows', USERPROFILE: 'C:\\Users\\me' };
    removeHostClaudeSession(env);
    expect(env).toEqual({ PATH: 'C:\\Windows', USERPROFILE: 'C:\\Users\\me' });
  });
});

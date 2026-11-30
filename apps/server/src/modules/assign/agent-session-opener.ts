import { spawn } from 'node:child_process';
import type { EffortLevel } from '@dev-cockpit/shared';
import { toPowerShellNativeArgument } from '../../system/native-argument.js';

export interface AgentSessionOptions {
  /** Claude model id, e.g. `claude-opus-5-5`. */
  model: string;
  effort: EffortLevel;
  /** `--name`, e.g. `PROJ-150`. */
  name: string;
  /** First message of the session: the work and the user's instructions. */
  prompt: string;
}

/** Opens an interactive Claude Code session in a repository. Faked in tests. */
export interface AgentSessionOpener {
  open(cwd: string, options: AgentSessionOptions): Promise<void>;
}

/**
 * Opens a new PowerShell window in the repository and starts `claude` there. Every value travels
 * in an environment variable, so nothing written by the user or a model is ever parsed by a shell.
 * The name and the prompt carry text from Jira and GitHub: they are escaped to arrive as one
 * argument each, and the prompt comes after `--` so that no part of it can be read as an option.
 */
export class WindowsAgentSessionOpener implements AgentSessionOpener {
  async open(cwd: string, options: AgentSessionOptions): Promise<void> {
    const command =
      'claude --model $env:DC_MODEL --effort $env:DC_EFFORT --name $env:DC_NAME -- $env:DC_PROMPT';
    const child = spawn('cmd.exe', ['/c', 'start', '""', 'powershell.exe', '-NoExit', '-Command', command], {
      cwd,
      env: {
        ...process.env,
        DC_MODEL: options.model,
        DC_EFFORT: options.effort,
        DC_NAME: toPowerShellNativeArgument(options.name),
        DC_PROMPT: toPowerShellNativeArgument(options.prompt),
      },
      detached: true,
      stdio: 'ignore',
      windowsVerbatimArguments: true,
    });
    child.unref();
    await new Promise<void>((resolve, reject) => {
      child.once('spawn', () => resolve());
      child.once('error', reject);
    });
  }
}

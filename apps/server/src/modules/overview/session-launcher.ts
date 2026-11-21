import { spawn } from 'node:child_process';
import type { SessionLauncher } from './assistant.service.js';

/**
 * Opens a new PowerShell window in the repository and starts `claude` with the prompt.
 * The prompt is written by a model, so it must never be parsed by a shell: it travels in an
 * environment variable and PowerShell passes the variable's value to `claude` as one argument.
 */
export class WindowsSessionLauncher implements SessionLauncher {
  async launch(cwd: string, prompt: string): Promise<void> {
    const child = spawn(
      'cmd.exe',
      ['/c', 'start', '""', 'powershell.exe', '-NoExit', '-Command', 'claude $env:DC_DISPATCH_PROMPT'],
      {
        cwd,
        env: { ...process.env, DC_DISPATCH_PROMPT: prompt },
        detached: true,
        stdio: 'ignore',
        windowsVerbatimArguments: true,
      },
    );
    child.unref();
    await new Promise<void>((resolve, reject) => {
      child.once('spawn', () => resolve());
      child.once('error', reject);
    });
  }
}

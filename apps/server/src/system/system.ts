import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Things the server asks the operating system to do on behalf of the user. Faked in tests. */
export interface SystemBridge {
  /** Opens a new terminal window in `cwd` running `command`. */
  openTerminal(cwd: string, command: readonly string[]): Promise<void>;
}

function quoteForCmd(argument: string): string {
  return /[\s"&|<>^]/.test(argument) ? `"${argument.replace(/"/g, '\\"')}"` : argument;
}

/** Windows implementation: `start` for a new console window, explorer.exe for files. */
export class WindowsSystemBridge implements SystemBridge {
  async openTerminal(cwd: string, command: readonly string[]): Promise<void> {
    const line = command.map(quoteForCmd).join(' ');
    // `start "" cmd /k <command>` opens a new console that stays open after the command ends.
    const child = spawn('cmd.exe', ['/c', 'start', '""', 'cmd.exe', '/k', line], {
      cwd,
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

/** Opens a URL in the default browser. The URL is passed as an argument, never through a shell. */
export async function openInBrowser(url: string): Promise<void> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
    throw new Error('Only web URLs can be opened');
  await execFileAsync('rundll32.exe', ['url.dll,FileProtocolHandler', parsed.toString()], {
    windowsHide: true,
  });
}

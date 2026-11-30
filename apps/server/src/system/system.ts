import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** Things the server asks the operating system to do on behalf of the user. Faked in tests. */
export interface SystemBridge {
  /** Shows the native folder dialog. Resolves to null when the user cancels. */
  pickFolder(title: string): Promise<string | null>;
  /** Opens a new terminal window in `cwd` running `command`. */
  openTerminal(cwd: string, command: readonly string[]): Promise<void>;
  /** Opens a file with the program Windows associates with it. Optional: without it nothing opens. */
  openPath?(file: string): Promise<void>;
}

const PICK_FOLDER_SCRIPT = `
Add-Type -AssemblyName System.Windows.Forms
$owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0 }
$owner.Show()
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = $env:DC_PICK_TITLE
$dialog.ShowNewFolderButton = $true
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
if ($dialog.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($dialog.SelectedPath) }
$owner.Close()
`;

function quoteForCmd(argument: string): string {
  return /[\s"&|<>^]/.test(argument) ? `"${argument.replace(/"/g, '\\"')}"` : argument;
}

/** Windows implementation: PowerShell for the folder dialog, `start` for a new console window. */
export class WindowsSystemBridge implements SystemBridge {
  async pickFolder(title: string): Promise<string | null> {
    // The title travels in an environment variable so it can never be parsed as script.
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', PICK_FOLDER_SCRIPT],
      { env: { ...process.env, DC_PICK_TITLE: title }, windowsHide: true, encoding: 'utf8' },
    );
    const selected = stdout.trim();
    return selected || null;
  }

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

  async openPath(file: string): Promise<void> {
    // explorer.exe hands the file to its associated program; the path is an argument, never shell text.
    const child = spawn('explorer.exe', [file], { detached: true, stdio: 'ignore' });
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

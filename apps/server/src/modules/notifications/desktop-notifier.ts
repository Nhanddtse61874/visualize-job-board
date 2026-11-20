import { execFile } from 'node:child_process';

/** Shows operating-system notifications and plays the notification sound. Faked in tests. */
export interface DesktopNotifier {
  show(title: string, body: string): Promise<void>;
  playSound(): Promise<void>;
}

// Toasts need an application id that Windows knows; PowerShell's own is always registered.
const TOAST_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$template = [Windows.UI.Notifications.ToastTemplateType]::ToastText02
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent($template)
$texts = $xml.GetElementsByTagName('text')
$texts.Item(0).AppendChild($xml.CreateTextNode($env:DC_NOTIFY_TITLE)) | Out-Null
$texts.Item(1).AppendChild($xml.CreateTextNode($env:DC_NOTIFY_BODY)) | Out-Null
$toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
$appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast)
`;

const SOUND_SCRIPT = `[System.Media.SystemSounds]::Asterisk.Play(); Start-Sleep -Milliseconds 800`;

function runPowerShell(script: string, env: Record<string, string> = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    // Title and body travel in environment variables, so they are never parsed as script.
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { env: { ...process.env, ...env }, windowsHide: true, timeout: 15_000 },
      (error) => (error ? reject(error) : resolve()),
    );
  });
}

export class WindowsDesktopNotifier implements DesktopNotifier {
  show(title: string, body: string): Promise<void> {
    return runPowerShell(TOAST_SCRIPT, { DC_NOTIFY_TITLE: title, DC_NOTIFY_BODY: body });
  }

  playSound(): Promise<void> {
    return runPowerShell(SOUND_SCRIPT);
  }
}

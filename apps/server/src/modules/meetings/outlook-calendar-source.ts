import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { CalendarUnavailableError, type CalendarEvent, type CalendarSource } from './calendar-source.js';

const TIMEOUT_MS = 45_000;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const NOT_RESPONDING = 'Outlook không phản hồi (có thể đang chờ bạn đăng nhập).';

/**
 * Reads the default calendar of classic Outlook through COM. Read-only: it never saves, sends or
 * closes anything, and it never starts Outlook. Starting Outlook from here was tried once and made
 * it open a sign-in window, so the script only attaches to an Outlook the user has open: installed,
 * has a mail profile, open and responding are all checked before any COM call.
 * The date range arrives in environment variables, never as script text.
 */
const SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
function Out-Result($value) { [Console]::Out.Write(($value | ConvertTo-Json -Depth 4 -Compress)) }
try {
  if (-not [Type]::GetTypeFromProgID('Outlook.Application')) { Out-Result @{ ok = $false; reason = 'not-installed' }; exit 0 }
  $hasProfile = $false
  foreach ($version in '16.0', '15.0', '14.0') {
    $key = "HKCU:\\Software\\Microsoft\\Office\\$version\\Outlook\\Profiles"
    if ((Test-Path $key) -and @(Get-ChildItem $key).Count -gt 0) { $hasProfile = $true }
  }
  if (-not $hasProfile) { Out-Result @{ ok = $false; reason = 'no-profile' }; exit 0 }

  # An Outlook the user has open shows its main window (class rctrl_renwnd32). One that another
  # program started for automation has none, and may sit on a password prompt nobody sees.
  Add-Type -Name Windows -Namespace DevCockpit -MemberDefinition '
    public delegate bool EnumProc(System.IntPtr window, System.IntPtr state);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc callback, System.IntPtr state);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr window, out uint processId);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(System.IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(System.IntPtr window, System.Text.StringBuilder name, int size);
    public static bool HasVisibleWindow(uint processId, string className) {
      bool found = false;
      EnumWindows(delegate(System.IntPtr window, System.IntPtr state) {
        uint owner;
        GetWindowThreadProcessId(window, out owner);
        if (owner != processId || !IsWindowVisible(window)) return true;
        System.Text.StringBuilder name = new System.Text.StringBuilder(256);
        GetClassName(window, name, 256);
        if (name.ToString() != className) return true;
        found = true;
        return false;
      }, System.IntPtr.Zero);
      return found;
    }
  '
  $opened = $false
  $stuck = $false
  foreach ($process in @(Get-Process -Name OUTLOOK -ErrorAction SilentlyContinue)) {
    if (-not $process.Responding) { $stuck = $true }
    if ([DevCockpit.Windows]::HasVisibleWindow([uint32]$process.Id, 'rctrl_renwnd32')) { $opened = $true }
  }
  if (-not $opened) { Out-Result @{ ok = $false; reason = 'not-open' }; exit 0 }
  if ($stuck) { Out-Result @{ ok = $false; reason = 'not-responding' }; exit 0 }

  $invariant = [Globalization.CultureInfo]::InvariantCulture
  $from = [DateTime]::ParseExact($env:DC_CAL_FROM, "yyyy-MM-dd'T'HH:mm:ss", $invariant)
  $to = [DateTime]::ParseExact($env:DC_CAL_TO, "yyyy-MM-dd'T'HH:mm:ss", $invariant)

  $outlook = New-Object -ComObject Outlook.Application
  $session = $outlook.GetNamespace('MAPI')
  $session.Logon('', '', $false, $false)
  $items = $session.GetDefaultFolder(9).Items
  $items.IncludeRecurrences = $true
  $items.Sort('[Start]')
  $found = $items.Restrict("[Start] < '" + $to.ToString('g') + "' AND [End] > '" + $from.ToString('g') + "'")

  $events = New-Object System.Collections.Generic.List[object]
  foreach ($item in $found) {
    if ($events.Count -ge 5000) { break }
    $status = [int]$item.MeetingStatus
    $attendees = 1
    if ($status -ne 0) { try { $attendees = [int]$item.Recipients.Count } catch { $attendees = 2 } }
    $join = $null
    try {
      $match = [regex]::Match([string]$item.Body, 'https://teams\\.(microsoft\\.com/l/meetup-join|microsoft\\.com/meet|live\\.com/meet)/[^\\s<>"]+')
      if ($match.Success) { $join = $match.Value }
    } catch {}
    $events.Add(@{
      globalId = [string]$item.GlobalAppointmentID
      recurring = [bool]$item.IsRecurring
      subject = [string]$item.Subject
      start = $item.StartUTC.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", $invariant)
      end = $item.EndUTC.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", $invariant)
      organizer = [string]$item.Organizer
      status = $status
      attendees = $attendees
      joinUrl = $join
      allDay = [bool]$item.AllDayEvent
    })
  }
  Out-Result @{ ok = $true; events = $events.ToArray() }
} catch {
  Out-Result @{ ok = $false; reason = 'error'; detail = [string]$_.Exception.Message }
}
`;

const rawEventSchema = z.object({
  globalId: z.string().nullish(),
  recurring: z.boolean(),
  subject: z.string().nullish(),
  start: z.string(),
  end: z.string(),
  organizer: z.string().nullish(),
  status: z.number(),
  attendees: z.number(),
  joinUrl: z.string().nullish(),
  allDay: z.boolean(),
});
const resultSchema = z.union([
  z.object({ ok: z.literal(true), events: z.array(rawEventSchema).nullish() }),
  z.object({ ok: z.literal(false), reason: z.string(), detail: z.string().nullish() }),
]);

/** Outlook's OlMeetingStatus. */
const MEETING_ORGANISED = 1;
const MEETING_CANCELLED = new Set([5, 7]);

const two = (value: number): string => String(value).padStart(2, '0');
/** Local time without a zone, the form the script parses. */
function toLocalStamp(date: Date): string {
  return (
    `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}` +
    `T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
  );
}

/** Runs the script with extra environment variables and resolves to what it printed. */
export type ScriptRunner = (script: string, env: Record<string, string>) => Promise<string>;

const runPowerShell: ScriptRunner = (script, env) =>
  new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      // Base64 keeps the script out of reach of command-line quoting rules.
      [
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      {
        env: { ...process.env, ...env },
        windowsHide: true,
        encoding: 'utf8',
        timeout: TIMEOUT_MS,
        maxBuffer: MAX_OUTPUT_BYTES,
      },
      (error, stdout) => {
        if (!error) return resolve(stdout);
        if (error.killed) return reject(new Error(NOT_RESPONDING));
        reject(new Error('Không chạy được PowerShell để đọc lịch Outlook.'));
      },
    );
  });

export class OutlookCalendarSource implements CalendarSource {
  constructor(private readonly run: ScriptRunner = runPowerShell) {}

  async list(from: Date, to: Date): Promise<CalendarEvent[]> {
    if (process.platform !== 'win32' && this.run === runPowerShell) {
      throw new CalendarUnavailableError('Lịch Outlook chỉ đọc được trên Windows.');
    }
    const output = await this.run(SCRIPT, { DC_CAL_FROM: toLocalStamp(from), DC_CAL_TO: toLocalStamp(to) });
    let parsed: z.infer<typeof resultSchema>;
    try {
      parsed = resultSchema.parse(JSON.parse(output.replace(/^\uFEFF/, '').trim()));
    } catch {
      throw new Error('Outlook trả về dữ liệu lịch không đọc được.');
    }
    if (!parsed.ok) {
      if (parsed.reason === 'not-installed') {
        throw new CalendarUnavailableError('Chưa cài Outlook classic trên máy này.');
      }
      if (parsed.reason === 'no-profile') {
        throw new CalendarUnavailableError('Outlook chưa có profile email. Mở Outlook và đăng nhập một lần.');
      }
      if (parsed.reason === 'not-open') {
        throw new CalendarUnavailableError('Outlook đang đóng. Mở Outlook để đồng bộ lịch.');
      }
      if (parsed.reason === 'not-responding') throw new Error(NOT_RESPONDING);
      throw new Error(`Outlook báo lỗi: ${parsed.detail || 'không rõ'}`);
    }
    return (parsed.events ?? []).map((event): CalendarEvent => {
      const subject = event.subject ?? '';
      // Every occurrence of a recurring meeting shares one GlobalAppointmentID, so the start is part of the id.
      const key = `${event.globalId || subject}|${event.recurring || !event.globalId ? event.start : ''}`;
      return {
        id: createHash('sha256').update(key).digest('hex').slice(0, 32),
        subject,
        start: event.start,
        end: event.end,
        organizer: event.organizer ?? '',
        isOrganizer: event.status === MEETING_ORGANISED,
        attendeeCount: Math.max(1, Math.round(event.attendees)),
        joinUrl: event.joinUrl ?? null,
        allDay: event.allDay,
        cancelled: MEETING_CANCELLED.has(event.status),
      };
    });
  }
}

/** The calendar source the server uses: Outlook, unless `.env` switches it off. */
export function isCalendarSwitchedOff(env: NodeJS.ProcessEnv): boolean {
  return (env.CALENDAR_SOURCE ?? '').trim().toLowerCase() === 'off';
}

import {
  LOG_CATEGORY_IDS,
  MODULE_IDS,
  isToggleLive,
  type EffortLevel,
  type GradeCriteria,
  type IntegrationStatus,
  type LogCategoryId,
  type LogKeep,
  type ModelName,
  type ModuleId,
  type OwnAgentId,
  type Settings,
  type StorageInfo,
  type StorageRow,
  type StorageTarget,
  type Team,
  type ThemeId,
  type ToggleId,
} from '@dev-cockpit/shared';
import { MODULE_LABELS } from '../../app/modules';
import { hexA } from '../../lib/design';
import { ICONS as I } from '../../lib/icons';

/** Everything the Settings screen shows, ported from renderVals() of design/prototype/Settings.dc.html. */

export interface SettingsData {
  settings: Settings;
  storage: StorageInfo;
  teams: Team[];
  integrations: IntegrationStatus[];
  /** Address of the local server, e.g. `127.0.0.1:4000`. */
  address: string;
  /** What the Grade roles popup shows; null until the Grade state has loaded. */
  grade: { criteria: GradeCriteria; isSample: boolean; template: string | null } | null;
  /** True in the Chibi theme: modules and agents show their character. */
  chibi?: boolean;
}

export interface SettingsActions {
  toggle(id: ToggleId): void;
  setModel(id: OwnAgentId, model: ModelName): void;
  setEffort(id: OwnAgentId, effort: EffortLevel): void;
  setLog(id: LogCategoryId, change: { auto?: boolean; summary?: boolean; keep?: LogKeep }): void;
  changeFolder(target: StorageTarget): void;
  addTeam(): void;
  rescanTeam(id: string): void;
  openTeamSession(id: string): void;
  toggleModule(id: ModuleId): void;
  setTheme(theme: ThemeId): void;
}

const BLUE = '#7FB2FF';
const GRAY = '#6B7385';
const TRACK =
  'position:relative;width:52px;height:30px;border-radius:999px;border:0;padding:0;cursor:pointer;flex-shrink:0;';
const KNOB =
  'position:absolute;top:3px;width:24px;height:24px;border-radius:50%;background:#FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.35);left:';

function switchStyles(isOn: boolean) {
  return {
    pressed: isOn,
    trackStyle:
      TRACK + (isOn ? 'background:#5B9BFF;box-shadow:0 0 0 3px rgba(91,155,255,0.18)' : 'background:#343A47'),
    knobStyle: KNOB + (isOn ? '25px' : '3px'),
  };
}

const two = (value: number): string => String(value).padStart(2, '0');

/** "20/11 09:02" */
export function formatScanTime(iso: string): string {
  const date = new Date(iso);
  return `${two(date.getDate())}/${two(date.getMonth() + 1)} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

// ---- Data flow diagram -------------------------------------------------------------------------

const FLOW = { cx0: 350, cw: 220, top: 166, ch: 150 };

function buildFlow(data: SettingsData, actions: SettingsActions) {
  const { on, modules } = data.settings;
  const agentCount = data.teams.reduce((sum, team) => sum + team.agents.length, 0);
  const notifyOn =
    (on.nDone || on.nConfirm || on.nFail || on.nMeet || on.nTranscript || on.nPR || on.nDue) &&
    (on.chPush || on.chSound);

  const sources: [ToggleId, string, string, string][] = [
    ['jira', 'Jira', 'MCP · polling 2 phút', I.jira],
    ['cal', 'Lịch Teams', 'Outlook · trên máy', I.cal],
    ['transcript', 'Transcript Teams', 'Graph · họp bạn tạo · còn lại tải tay', I.mic],
    ['hooks', 'Claude Code hooks', 'realtime', I.zap],
    ['sessions', 'Transcript session', '~/.claude/projects', I.file],
    ['aidd', 'Plugin AIDD', `${data.teams.length} team · ${agentCount} agent`, I.puzzle],
    ['git', 'PR & CI', 'qua GitHub CLI', I.branch],
    ['logs', 'Thư mục logs', 'theo dõi inbox/', I.folder],
  ];
  const outputs: [string, string, string, boolean, ToggleId | null][] = [
    ['Dashboard', 'React · realtime', I.grid, true, null],
    ['Agent Supervisor', 'grade roles', I.award, on.supervisor && modules.grade, 'supervisor'],
    ['Agent Scribe', 'log họp', I.pen, on.scribe && modules.meetings, 'scribe'],
    ['Agent Planner', 'cập nhật plan', I.list, on.planner && modules.tasks, 'planner'],
    ['Agent Assistant', 'gợi ý trong ngày', I.spark, on.assistant, 'assistant'],
    ['MCP server', 'cho các session', I.plug, on.mcp, 'mcp'],
    ['Thông báo', 'desktop', I.bell, notifyOn, 'chPush'],
    ['Xuất .md', 'tải về máy', I.download, true, null],
  ];

  const centerY = FLOW.top + FLOW.ch / 2;
  const edges: { d: string; glow: string; style: string; head: string }[] = [];
  const nodes: {
    name: string;
    sub: string;
    icon: string;
    toggle: () => void;
    pressed: boolean;
    aria: string;
    subStyle: string;
    dotStyle: string;
    avatarStyle: string;
    style: string;
  }[] = [];

  function edge(x1: number, y1: number, x2: number, y2: number, live: boolean): void {
    const xt = x2 - 8;
    const dx = Math.round((xt - x1) / 2);
    edges.push({
      d: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${xt - dx} ${y2}, ${xt} ${y2}`,
      glow: `fill:none;stroke-linecap:round;stroke-width:8;stroke:${live ? 'rgba(91,155,255,0.20)' : 'transparent'}`,
      style: `fill:none;stroke-linecap:round;stroke-width:2;stroke:${
        live
          ? '#5B9BFF;stroke-dasharray:6 8;animation:dcflow 0.9s linear infinite'
          : '#3A404D;stroke-dasharray:4 6'
      }`,
      head: `position:absolute;left:${x2 - 9}px;top:${y2 - 5}px;width:0;height:0;border-top:5px solid transparent;border-bottom:5px solid transparent;border-left:8px solid ${live ? '#5B9BFF' : '#3A404D'}`,
    });
  }

  function node(
    x: number,
    y: number,
    name: string,
    sub: string,
    icon: string,
    isOn: boolean,
    toggle: (() => void) | null,
  ): void {
    const color = isOn ? BLUE : GRAY;
    nodes.push({
      name,
      sub: isOn ? sub : 'Đang tắt',
      icon,
      toggle: toggle ?? (() => undefined),
      pressed: isOn,
      aria: (isOn ? 'Tắt ' : 'Bật ') + name,
      subStyle: `display:block;font-size:11px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:JetBrains Mono,monospace;color:${isOn ? '#A0A8B6' : '#6B7385'}`,
      dotStyle: `display:inline-block;width:7px;height:7px;border-radius:50%;flex-shrink:0;background:${
        isOn
          ? '#5FD49C;animation:dcpulseg 1.6s ease-out infinite'
          : 'transparent;border:1.5px solid #4A5160;box-sizing:border-box'
      }`,
      avatarStyle: `width:30px;height:30px;border-radius:9px;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`,
      style:
        `position:absolute;left:${x}px;top:${y}px;width:210px;height:48px;box-sizing:border-box;padding:0 12px 0 10px;border-radius:12px;display:flex;align-items:center;gap:10px;text-align:left;font:inherit;color:#E7E9EE;cursor:pointer;` +
        (isOn
          ? 'background:linear-gradient(180deg,#1E222C 0%,#181B23 100%);border:1px solid #2F3542;box-shadow:0 10px 24px -16px rgba(91,155,255,0.45)'
          : 'background:#12141A;border:1px dashed #343A47;opacity:0.7'),
    });
  }

  // A source of a switched-off module is drawn as off, like a source that is switched off itself.
  const live = (id: ToggleId): boolean => isToggleLive(data.settings, id);
  sources.forEach(([id, name, sub, icon], i) => {
    const y = 52 + i * 52;
    node(32, y, name, sub, icon, live(id), () => actions.toggle(id));
    edge(242, y + 24, FLOW.cx0, centerY + (i - 3.5) * 14, live(id));
  });
  outputs.forEach(([name, sub, icon, isOn, toggleId], j) => {
    const y = 52 + j * 52;
    node(688, y, name, sub, icon, isOn, toggleId ? () => actions.toggle(toggleId) : null);
    edge(FLOW.cx0 + FLOW.cw, centerY + (j - 3.5) * 14, 688, y + 24, isOn);
  });

  return {
    edges,
    nodes,
    srcOn: `${sources.filter(([id]) => live(id)).length}/${sources.length}`,
    outOn: `${outputs.filter(([, , , isOn]) => isOn).length}/${outputs.length}`,
  };
}

// ---- Local storage ----------------------------------------------------------------------------

const STORAGE_ROWS: Record<StorageRow['id'], { name: string; note: string; icon: string; color: string }> = {
  database: {
    name: 'Cơ sở dữ liệu',
    note: 'SQLite · task, plan, điểm grade, lần chạy agent, lịch sử phiên bản',
    icon: I.db,
    color: '#5FD49C',
  },
  logs: {
    name: 'Thư mục logs',
    note: 'Mỗi mục có thư mục, quy tắc tên và thời gian giữ riêng · xem log trong popup Cài đặt của từng module',
    icon: I.folder,
    color: '#F2B33D',
  },
  exports: {
    name: 'Thư mục xuất file',
    note: 'File .md xuất từ plan và báo cáo',
    icon: I.download,
    color: '#7FB2FF',
  },
  workspace: {
    name: 'Workspace AIDD',
    note: 'Đọc .planning/<công việc>/ để hiển thị file bàn giao giữa các phase',
    icon: I.puzzle,
    color: '#B3A6FF',
  },
};

function buildStorage(data: SettingsData, actions: SettingsActions) {
  return data.storage.rows.map((row) => {
    const meta = STORAGE_ROWS[row.id];
    return {
      id: row.id,
      name: meta.name,
      path: row.path,
      note: meta.note,
      size: row.size,
      icon: meta.icon,
      changeFolder: () => actions.changeFolder(row.id),
      iconStyle: `width:32px;height:32px;border-radius:9px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${meta.color};background:${hexA(meta.color, 0.14)};border:1px solid ${hexA(meta.color, 0.38)}`,
    };
  });
}

// ---- Logs per category ------------------------------------------------------------------------

const LOGS: Record<LogCategoryId, { name: string; color: string; pattern: string; by: string; src: string }> =
  {
    meeting: {
      name: 'Họp',
      color: '#B3A6FF',
      pattern: 'meeting_<tên cuộc họp>_yyyymmdd.md',
      by: 'Scribe',
      src: 'Transcript Teams (họp bạn tạo) · tải tay (họp người khác tạo) · hoặc note thay log',
    },
    sharing: {
      name: 'Sharing',
      color: '#5FD49C',
      pattern: 'sharing_<chủ đề>_yyyymmdd.md',
      by: 'Scribe',
      src: 'Transcript hoặc file tải tay',
    },
    oneonone: {
      name: '1on1',
      color: '#F2B33D',
      pattern: '1on1_<thành viên>_yyyymmdd.md',
      by: 'Scribe',
      src: 'Transcript hoặc note · trích next action sang Grade › 1on1',
    },
    plan: {
      name: 'Plan',
      color: '#F5A97F',
      pattern: 'plan_<mô tả>_yyyymmdd.md',
      by: 'Planner',
      src: 'Mỗi phiên bản plan bạn duyệt ở Việc cá nhân',
    },
    note: {
      name: 'Ghi chú',
      color: '#4FD1C5',
      pattern: 'note_<mô tả>_yyyymmdd.md',
      by: 'Bạn · Scribe phân loại',
      src: 'Ghi chú nhanh ở Tổng quan, ghi chú của việc đơn, file thả vào inbox/',
    },
    agent: {
      name: 'Lần chạy agent',
      color: '#7FB2FF',
      pattern: 'agent_<ticket>-<mô tả>_yyyymmdd.md',
      by: 'Tự động khi lần chạy kết thúc',
      src: 'Tóm tắt phase, file bàn giao, PR từ transcript session',
    },
    tool: {
      name: 'Hoạt động công cụ',
      color: '#C9CED8',
      pattern: 'tool_<công cụ>-activity_yyyymmdd.md',
      by: 'Tự động mỗi tuần',
      src: 'Ticket Jira đã làm · PR & CI qua GitHub CLI',
    },
    grade: {
      name: 'Đánh giá grade',
      color: '#E89BD8',
      pattern: 'grade_eval_<kỳ>_<thành viên>_yyyymmdd.md',
      by: 'Supervisor',
      src: 'Kết quả mỗi lần chạy đánh giá',
    },
  };

/** Name of a "Đổi thư mục" target, as the folder picker titles it: "Thư mục logs", "Log Họp". */
export function folderTargetName(target: StorageTarget): string {
  return target.startsWith('log:')
    ? `Log ${LOGS[target.slice('log:'.length) as LogCategoryId].name}`
    : STORAGE_ROWS[target as StorageRow['id']].name;
}

const PILL =
  'height:30px;padding:0 10px;border-radius:999px;font:inherit;font-size:11px;font-weight:600;cursor:pointer;';
const PILL_OFF = 'background:#12141A;color:#8A93A2;border:1px solid #2A2F3A';

function buildLogConfig(data: SettingsData, actions: SettingsActions) {
  return LOG_CATEGORY_IDS.map((id) => {
    const meta = LOGS[id];
    const config = data.settings.logs[id];
    return {
      id,
      name: meta.name,
      folder: data.storage.logFolders[id],
      pattern: meta.pattern,
      by: meta.by,
      src: meta.src,
      keep: config.keep,
      autoLabel: `Tự động: ${config.auto ? 'bật' : 'tắt'}`,
      autoPressed: config.auto,
      toggleAuto: () => actions.setLog(id, { auto: !config.auto }),
      sumLabel: `Kèm _summary: ${config.summary ? 'có' : 'không'}`,
      sumPressed: config.summary,
      toggleSum: () => actions.setLog(id, { summary: !config.summary }),
      setKeep: (keep: LogKeep) => actions.setLog(id, { keep }),
      changeFolder: () => actions.changeFolder(`log:${id}`),
      autoStyle:
        PILL +
        (config.auto
          ? 'background:rgba(91,155,255,0.16);color:#9CC2FF;border:1px solid rgba(91,155,255,0.5)'
          : PILL_OFF),
      sumStyle:
        PILL +
        (config.summary
          ? 'background:rgba(76,195,138,0.14);color:#5FD49C;border:1px solid rgba(76,195,138,0.45)'
          : PILL_OFF),
      chipStyle: `font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;color:${meta.color};background:${hexA(meta.color, 0.14)}`,
      boxStyle: `padding:12px 14px;border-radius:10px;background:#12141A;border:1px solid #232731;border-left:3px solid ${meta.color};display:flex;flex-direction:column;gap:8px`,
    };
  });
}

// ---- Teams and their AIDD plugin --------------------------------------------------------------

const AGENT_COLORS: Record<string, string> = {
  'Team Lead': '#7FB2FF',
  Design: '#B3A6FF',
  Develop: '#5FD49C',
  QA: '#F2B33D',
};

function buildTeams(data: SettingsData, actions: SettingsActions) {
  return data.teams.map((team) => ({
    id: team.id,
    name: team.name,
    plugin: team.plugin,
    path: team.path,
    flow: team.flow,
    repo: team.repos.join(', '),
    scan: team.scannedAt ? `Quét lần cuối ${formatScanTime(team.scannedAt)}` : 'Chưa quét',
    rescanLabel: 'Quét lại plugin',
    rescan: () => actions.rescanTeam(team.id),
    openSession: () => actions.openTeamSession(team.id),
    agents: team.agents.map((agent) => {
      const color = AGENT_COLORS[agent.name] ?? '#C9CED8';
      return {
        ...agent,
        dotStyle: `width:8px;height:8px;border-radius:50%;flex-shrink:0;background:${color}`,
        style: `padding:10px 12px;border-radius:10px;background:#161A21;border:1px solid #2A2F3A;border-top:3px solid ${color}`,
      };
    }),
  }));
}

// ---- The dashboard's own agents ---------------------------------------------------------------

const OWN_AGENTS: [OwnAgentId, string, string, string, string][] = [
  [
    'supervisor',
    'Supervisor',
    'Đánh giá grade roles theo tiêu chí, evidence và note của bạn',
    I.award,
    '#E89BD8',
  ],
  ['scribe', 'Scribe', 'Sửa chính tả, phân loại, tóm tắt log họp (bản đầy đủ + _summary)', I.pen, '#4FD1C5'],
  ['planner', 'Planner', 'Đọc nhật ký hằng ngày và đề xuất cập nhật plan để bạn duyệt', I.list, '#7FB2FF'],
  ['assistant', 'Assistant', 'Việc nhỏ: trích xuất 1on1, phân loại file inbox', I.spark, '#C9CED8'],
];

function buildOwnAgents(data: SettingsData, actions: SettingsActions) {
  return OWN_AGENTS.map(([id, name, role, icon, tint]) => {
    const isOn = data.settings.on[id];
    const color = isOn ? tint : GRAY;
    return {
      id,
      name,
      role,
      icon,
      model: data.settings.models[id],
      effort: data.settings.efforts[id],
      toggleLabel: `${isOn ? 'Tắt ' : 'Bật '}agent ${name}`,
      setModel: (model: ModelName) => actions.setModel(id, model),
      setEffort: (effort: EffortLevel) => actions.setEffort(id, effort),
      toggle: () => actions.toggle(id),
      avatarStyle: `width:40px;height:40px;border-radius:12px;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`,
      /** Chibi theme: the agent's character, asleep while the agent is off. */
      look: data.chibi ? { role: id, mood: isOn ? ('idle' as const) : ('sleep' as const) } : null,
      ...switchStyles(isOn),
    };
  });
}

/** The character of a module that has its own agent (Chibi theme). */
const MODULE_MASCOT: Partial<Record<ModuleId, OwnAgentId | 'lead'>> = {
  agents: 'lead',
  tasks: 'planner',
  grade: 'supervisor',
  meetings: 'scribe',
};

/** The module's character in a tinted box, asleep while the module is off; null outside Chibi. */
function mascotOf(data: SettingsData, id: ModuleId, color: string, isOn: boolean, size: number) {
  const role = MODULE_MASCOT[id];
  if (!data.chibi || !role) return null;
  return {
    role,
    mood: isOn ? ('idle' as const) : ('sleep' as const),
    size,
    // Shown in the Chibi theme only, so the box keeps these colours (rendered with cssRaw).
    boxStyle: `width:${size}px;height:${Math.round((size * 140) / 120) + 2}px;flex-shrink:0;border-radius:18px;background:${hexA(color, 0.2)};display:flex;align-items:flex-end;justify-content:center;overflow:hidden`,
  };
}

// ---- Data sources and notifications -----------------------------------------------------------

type Tone = 'ok' | 'warn' | 'off';
const TONE_COLORS: Record<Tone, string> = { ok: '#5FD49C', warn: '#F2B33D', off: '#A0A8B6' };

interface ItemSpec {
  id: ToggleId;
  name: string;
  desc: string;
  chip: string;
  config?: string;
  warn?: string;
  icon: string;
}

function buildItems(data: SettingsData, actions: SettingsActions) {
  const { on } = data.settings;
  const statusOf = new Map(data.integrations.map((status) => [status.id, status]));

  function item(spec: ItemSpec) {
    const isOn = on[spec.id];
    const status = statusOf.get(spec.id);
    const broken = isOn && status !== undefined && status.state !== 'ok';
    const tone: Tone = !isOn ? 'off' : broken ? 'warn' : 'ok';
    const color = !isOn ? GRAY : broken ? '#F2B33D' : BLUE;
    const chip = !isOn
      ? 'Đang tắt'
      : !broken
        ? spec.chip
        : status.state === 'error'
          ? 'Lỗi kết nối'
          : 'Chưa cấu hình';
    const warn = (broken && status.detail) || spec.warn || '';
    return {
      id: spec.id,
      name: spec.name,
      desc: spec.desc,
      config: spec.config ?? '',
      hasConfig: Boolean(spec.config) && isOn,
      warn,
      hasWarn: Boolean(warn),
      icon: spec.icon,
      chip,
      chipStyle: `font-size:11px;font-weight:600;padding:2px 8px;border-radius:999px;color:${TONE_COLORS[tone]};background:${hexA(TONE_COLORS[tone], 0.14)}`,
      avatarStyle: `width:40px;height:40px;border-radius:12px;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`,
      toggleLabel: (isOn ? 'Tắt ' : 'Bật ') + spec.name,
      toggle: () => actions.toggle(spec.id),
      ...switchStyles(isOn),
    };
  }

  const plugins = data.teams.map((team) => team.plugin).join(', ');
  const sources: ItemSpec[] = [
    {
      id: 'jira',
      name: 'Jira',
      desc: 'Task được giao cho bạn, trạng thái, hạn chót · ticket là START của lần chạy AIDD · ticket lớn gom sub-task.',
      chip: 'Đã kết nối',
      config:
        'MCP Atlassian · polling 2 phút · assignee = currentUser() · cột theo trạng thái · sprint chỉ hiện khi team dùng sprint',
      icon: I.jira,
    },
    {
      id: 'git',
      name: 'PR & CI',
      desc: 'PR chờ bạn review, PR do agent mở, trạng thái build và test. Repo trên GitHub.',
      chip: 'Đã kết nối',
      config: 'GitHub CLI (gh) · danh sách PR · trạng thái CI · polling 5 phút',
      icon: I.branch,
    },
    {
      id: 'cal',
      name: 'Lịch Teams / Outlook',
      desc: 'Lịch họp trong ngày và trong kỳ.',
      chip: 'Đã kết nối',
      config: 'Outlook trên máy · lịch trong ngày và trong kỳ · polling 5 phút',
      icon: I.cal,
    },
    {
      id: 'transcript',
      name: 'Transcript Teams',
      desc: 'Tự lấy transcript các cuộc họp bạn tạo. Họp do người khác tạo thì không lấy được: dashboard nhắc bạn tải file tay sau khi họp.',
      chip: 'Đã kết nối',
      config: 'Graph · onlineMeetings/{id}/transcripts · .vtt',
      warn: 'Cần quyền OnlineMeetingTranscript.Read.All (có thể cần admin duyệt).',
      icon: I.mic,
    },
    {
      id: 'hooks',
      name: 'Claude Code hooks',
      desc: 'Sự kiện SessionStart / SubagentStart / Stop / Notification để biết agent nào tạo session nào.',
      chip: 'Realtime',
      config: `POST http://${data.address}/hooks/claude`,
      icon: I.zap,
    },
    {
      id: 'sessions',
      name: 'Đọc transcript session',
      desc: 'Đọc file .jsonl để hiển thị chat, tool, token, chi phí, context của từng session.',
      chip: 'Đang theo dõi',
      config: '~/.claude/projects/**/*.jsonl',
      icon: I.file,
    },
    {
      id: 'aidd',
      name: 'Plugin AIDD',
      desc: 'Đọc plugin của từng team và .planning/ trong workspace để vẽ phase và bàn giao.',
      chip: 'Đang theo dõi',
      config: plugins ? `${data.teams.length} team · ${plugins}` : `${data.teams.length} team`,
      icon: I.puzzle,
    },
    {
      id: 'logs',
      name: 'Thư mục logs',
      desc: 'Theo dõi inbox/, phân loại và đổi tên file theo quy tắc.',
      chip: 'Đang theo dõi',
      config: data.storage.inbox,
      icon: I.folder,
    },
    {
      id: 'mcp',
      name: 'MCP server của dashboard',
      desc: 'Cho session tra cứu task, plan, evidence từ dashboard.',
      chip: 'Bật',
      config: 'list_tasks · get_plan · search_logs',
      icon: I.plug,
    },
  ];
  const notifications: ItemSpec[] = [
    {
      id: 'nDone',
      name: 'Phase / session hoàn thành',
      desc: 'Báo khi một agent xong phase, kèm file bàn giao.',
      chip: 'Bật',
      icon: I.bell,
    },
    {
      id: 'nConfirm',
      name: 'AIDD chờ bạn xác nhận',
      desc: 'Báo khi plugin dừng chờ bạn xác nhận trong session.',
      chip: 'Bật',
      icon: I.bell,
    },
    {
      id: 'nFail',
      name: 'Phase lỗi',
      desc: 'Báo khi agent dừng vì lỗi hoặc test thất bại.',
      chip: 'Bật',
      icon: I.bell,
    },
    {
      id: 'nMeet',
      name: 'Họp sắp bắt đầu',
      desc: 'Nhắc trước 10 phút, kèm link Teams.',
      chip: 'Bật',
      config: 'Nhắc trước: 10 phút',
      icon: I.cal,
    },
    {
      id: 'nTranscript',
      name: 'Cần tải transcript tay',
      desc: 'Báo sau khi họp xong với cuộc họp người khác tạo, hoặc khi lấy tự động bị lỗi.',
      chip: 'Bật',
      icon: I.mic,
    },
    {
      id: 'nPR',
      name: 'PR chờ review / CI lỗi',
      desc: 'Báo khi có PR giao cho bạn review hoặc CI của PR do agent mở bị lỗi.',
      chip: 'Bật',
      icon: I.branch,
    },
    {
      id: 'nDue',
      name: 'Ticket đến hạn',
      desc: 'Nhắc lúc 9:00 các ticket đến hạn trong ngày.',
      chip: 'Bật',
      icon: I.jira,
    },
    {
      id: 'chPush',
      name: 'Kênh: Desktop',
      desc: 'Thông báo hệ điều hành, kể cả khi tab đang đóng.',
      chip: 'Bật',
      icon: I.monitor,
    },
    {
      id: 'chSound',
      name: 'Kênh: Âm thanh',
      desc: 'Phát âm thanh khi có thông báo.',
      chip: 'Bật',
      icon: I.sound,
    },
  ];

  return [...sources, ...notifications].map(item);
}

// ---- Modules ----------------------------------------------------------------------------------

interface ModuleSpec {
  id: ModuleId;
  icon: string;
  color: string;
  desc: string;
  summary: (data: SettingsData) => string;
  /** What the settings popup of the module holds (spec/SPEC-modules.md). */
  own?: OwnAgentId;
  teams?: boolean;
  criteria?: boolean;
  /** The report template block. */
  report?: boolean;
  sources?: ToggleId[];
  notify?: ToggleId[];
  logs?: LogCategoryId[];
}

export const MODULE_SPECS: ModuleSpec[] = [
  {
    id: 'agents',
    icon: I.cpu,
    color: '#7FB2FF',
    desc: 'Theo dõi lần chạy AIDD theo ticket: phase, bàn giao giữa các agent, session Claude Code.',
    summary: (data) => `${data.teams.length} team · hooks realtime · đọc transcript session`,
    teams: true,
    sources: ['hooks', 'sessions', 'aidd'],
    notify: ['nDone', 'nConfirm', 'nFail'],
    logs: ['agent'],
  },
  {
    id: 'tasks',
    icon: I.list,
    color: '#F5A97F',
    desc: 'Việc riêng và plan theo kỳ. Planner đọc nhật ký hằng ngày rồi đề xuất cập nhật để bạn duyệt.',
    summary: (data) => `Planner · ${data.settings.models.planner} · log plan và ghi chú`,
    own: 'planner',
    logs: ['plan', 'note'],
  },
  {
    id: 'grade',
    icon: I.award,
    color: '#E89BD8',
    desc: 'Tự đánh giá theo tiêu chí từng bậc, gom evidence từ log. Supervisor đề xuất mức đạt để bạn duyệt.',
    summary: (data) => {
      const model = `Supervisor · ${data.settings.models.supervisor}`;
      const levels = data.grade?.criteria.levels;
      return levels?.length ? `${model} · ${levels.length} bậc ${levels[0]} → ${levels.at(-1)}` : model;
    },
    own: 'supervisor',
    criteria: true,
    report: true,
    logs: ['grade'],
  },
  {
    id: 'jira',
    icon: I.jira,
    color: '#9CC2FF',
    desc: 'Task được giao cho bạn, trạng thái, hạn chót. Hiện thành bảng trên Tổng quan.',
    summary: () => 'MCP Atlassian · polling 2 phút',
    sources: ['jira'],
    notify: ['nDue'],
  },
  {
    id: 'git',
    icon: I.branch,
    color: '#5FD49C',
    desc: 'PR chờ bạn review, PR do agent mở, trạng thái build và test. Hiện trên Tổng quan.',
    summary: () => 'GitHub CLI (gh) · polling 5 phút',
    sources: ['git'],
    notify: ['nPR'],
  },
  {
    id: 'meetings',
    icon: I.cal,
    color: '#B3A6FF',
    desc: 'Lịch họp trong ngày và trong kỳ, transcript Teams, log họp do Scribe viết.',
    summary: (data) => `Outlook · Transcript Teams · Scribe · ${data.settings.models.scribe}`,
    own: 'scribe',
    sources: ['cal', 'transcript'],
    notify: ['nMeet', 'nTranscript'],
    logs: ['meeting', 'sharing', 'oneonone'],
  },
];

const SMALL_TRACK =
  'position:relative;display:inline-block;width:40px;height:24px;border-radius:999px;flex-shrink:0;background:';
const SMALL_KNOB =
  'position:absolute;top:3px;width:18px;height:18px;border-radius:50%;background:#FFFFFF;box-shadow:0 1px 2px rgba(0,0,0,0.3);left:';

/** The switch of a module: its card and the top of its popup. */
export function moduleSwitch(id: ModuleId, isOn: boolean, actions: SettingsActions) {
  const name = MODULE_LABELS[id];
  return {
    checked: isOn,
    switchLabel: `${isOn ? 'Tắt' : 'Bật'} module ${name}`,
    trackStyle: SMALL_TRACK + (isOn ? '#5B9BFF' : '#2A2F3A'),
    knobStyle: SMALL_KNOB + (isOn ? '19px' : '3px'),
    toggle: () => actions.toggleModule(id),
  };
}

export function moduleAvatarStyle(color: string): string {
  return `width:40px;height:40px;flex-shrink:0;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-radius:12px;color:${color};background:${hexA(color, 0.14)};border:1px solid ${hexA(color, 0.38)}`;
}

const CARD =
  'border:1px solid #262A33;border-radius:14px;padding:18px;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;min-width:0;';

function buildModules(data: SettingsData, actions: SettingsActions) {
  const { modules } = data.settings;
  return MODULE_SPECS.map((spec) => {
    const isOn = modules[spec.id];
    const chipColor = isOn ? '#5FD49C' : '#A0A8B6';
    return {
      id: spec.id,
      name: MODULE_LABELS[spec.id],
      desc: spec.desc,
      icon: spec.icon,
      titleId: `mod-${spec.id}`,
      avatarStyle: moduleAvatarStyle(spec.color),
      chip: isOn ? 'Đang bật' : 'Đang tắt',
      chipStyle: `font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;white-space:nowrap;color:${chipColor};background:${hexA(chipColor, 0.14)}`,
      summary: isOn ? spec.summary(data) : 'Ẩn khỏi menu · job nền dừng · dữ liệu giữ nguyên',
      summaryStyle:
        'margin:0;font-family:JetBrains Mono,monospace;font-size:11.5px;line-height:1.5;color:#8A93A2;padding:8px 10px;border-radius:8px;background:#0D0F13' +
        (isOn ? '' : ';border:1px dashed #262A33'),
      cardStyle: CARD + (isOn ? 'background:#12141A' : 'background:#101217;border-style:dashed'),
      switchText: isOn ? 'Đang bật' : 'Đang tắt',
      settingsLabel: `Cài đặt ${MODULE_LABELS[spec.id]}`,
      mascot: mascotOf(data, spec.id, spec.color, isOn, 56),
      ...moduleSwitch(spec.id, isOn, actions),
    };
  });
}

const byId = <T extends { id: string }>(rows: T[], ids: readonly string[]): T[] =>
  ids.map((id) => rows.find((row) => row.id === id)).filter((row): row is T => row !== undefined);

// ---- Appearance -------------------------------------------------------------------------------

/** The two tiles of "Giao diện", each a small picture of its theme. */
const THEMES: {
  id: ThemeId;
  label: string;
  note: string;
  colors: { bg: string; nav: string; card: string; border: string; bar: string; wide: string };
  radius: string;
  radiusOuter: string;
}[] = [
  {
    id: 'default',
    label: 'Mặc định',
    note: 'Tối, gọn, như hiện tại',
    colors: {
      bg: '#0E1014',
      nav: '#12141A',
      card: '#12141A',
      border: '#262A33',
      bar: '#3A4150',
      wide: '#1E2330',
    },
    radius: '4px',
    radiusOuter: '6px',
  },
  {
    id: 'chibi',
    label: 'Chibi',
    note: 'Pastel, bo tròn, có nhân vật',
    colors: {
      bg: '#F4F0FC',
      nav: '#FFFFFF',
      card: '#FFFFFF',
      border: '#E3DAF6',
      bar: '#B9A6F7',
      wide: '#FDE7F3',
    },
    radius: '10px',
    radiusOuter: '14px',
  },
];

function buildThemes(data: SettingsData, actions: SettingsActions) {
  return THEMES.map((theme) => {
    const active = data.settings.appearance.theme === theme.id;
    const chipColor = active ? '#5FD49C' : '#A0A8B6';
    const c = theme.colors;
    return {
      id: theme.id,
      label: theme.label,
      note: theme.note,
      pressed: active,
      state: active ? 'Đang dùng' : 'Chọn',
      pick: () => actions.setTheme(theme.id),
      stateStyle: `font-size:11px;font-weight:700;padding:2px 9px;border-radius:999px;white-space:nowrap;color:${chipColor};background:${hexA(chipColor, 0.14)}`,
      tileStyle: `display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:10px;text-align:left;border-radius:8px;cursor:pointer;font:inherit;color:#E7E9EE;background:#0D0F13;border:2px solid ${active ? '#5B9BFF' : '#262A33'}`,
      // The pictures keep their own colours in every theme: the content renders them with cssRaw().
      previewStyle: `display:flex;width:100%;height:84px;overflow:hidden;border-radius:${theme.radiusOuter};background:${c.bg};border:1px solid ${c.border}`,
      pvNav: `width:26%;background:${c.nav};border-right:1px solid ${c.border}`,
      pvBar: `height:8px;width:55%;border-radius:4px;background:${c.bar}`,
      pvCard: `flex:1;height:22px;border-radius:${theme.radius};background:${c.card};border:1px solid ${c.border}`,
      pvWide: `height:18px;border-radius:${theme.radius};background:${c.wide}`,
    };
  });
}

/** The settings popup of each module: its switch, then only the settings that belong to it. */
function buildPopups(
  data: SettingsData,
  actions: SettingsActions,
  rows: {
    own: ReturnType<typeof buildOwnAgents>;
    items: ReturnType<typeof buildItems>;
    logCfg: ReturnType<typeof buildLogConfig>;
  },
) {
  const entries = MODULE_SPECS.map((spec) => {
    const isOn = data.settings.modules[spec.id];
    const groups = [
      { title: 'Nguồn dữ liệu', items: byId(rows.items, spec.sources ?? []) },
      { title: 'Thông báo', items: byId(rows.items, spec.notify ?? []) },
    ].filter((group) => group.items.length > 0);
    return [
      spec.id,
      {
        id: spec.id,
        name: MODULE_LABELS[spec.id],
        desc: spec.desc,
        icon: spec.icon,
        avatarStyle: moduleAvatarStyle(spec.color),
        mascot: mascotOf(data, spec.id, spec.color, isOn, 60),
        ...moduleSwitch(spec.id, isOn, actions),
        switchText: isOn ? 'Module đang bật' : 'Module đang tắt',
        moduleNote: isOn
          ? 'Tắt: ẩn khỏi menu và Tổng quan, dừng job nền. Dữ liệu giữ nguyên.'
          : 'Đang ẩn khỏi menu. Bật lại là thấy đủ dữ liệu cũ.',
        own: byId(rows.own, spec.own ? [spec.own] : []),
        hasCriteria: spec.criteria === true,
        hasReport: spec.report === true,
        hasTeams: spec.teams === true,
        groups,
        logs: byId(rows.logCfg, spec.logs ?? []),
      },
    ] as const;
  });
  return Object.fromEntries(entries) as Record<ModuleId, (typeof entries)[number][1]>;
}

export function buildSettingsView(data: SettingsData, actions: SettingsActions) {
  const own = buildOwnAgents(data, actions);
  const items = buildItems(data, actions);
  const logCfg = buildLogConfig(data, actions);
  const on = data.settings.modules;
  return {
    address: data.address,
    modCount: `${MODULE_IDS.filter((id) => on[id]).length}/${MODULE_IDS.length} module đang bật`,
    modules: buildModules(data, actions),
    themes: buildThemes(data, actions),
    flow: buildFlow(data, actions),
    storage: buildStorage(data, actions),
    teams: buildTeams(data, actions),
    addTeam: actions.addTeam,
    /** Every row, by id; the page and the module popups each show their own part. */
    own,
    items,
    logCfg,
    sharedOwn: byId(own, ['assistant']),
    sharedGroups: [
      { title: 'Thư mục logs & MCP', anchor: 'sec-shared-src', items: byId(items, ['logs', 'mcp']) },
      { title: 'Kênh thông báo', anchor: 'sec-channels', items: byId(items, ['chPush', 'chSound']) },
    ],
    sharedLogs: byId(logCfg, ['tool']),
    popups: buildPopups(data, actions, { own, items, logCfg }),
  };
}

export type SettingsView = ReturnType<typeof buildSettingsView>;

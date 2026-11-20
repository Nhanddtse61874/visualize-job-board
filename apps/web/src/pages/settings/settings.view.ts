import {
  LOG_CATEGORY_IDS,
  type EffortLevel,
  type IntegrationStatus,
  type LogCategoryId,
  type LogKeep,
  type ModelName,
  type OwnAgentId,
  type Settings,
  type StorageInfo,
  type StorageRow,
  type StorageTarget,
  type Team,
  type ToggleId,
} from '@dev-cockpit/shared';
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
  const { on } = data.settings;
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
    ['Agent Supervisor', 'grade roles', I.award, on.supervisor, 'supervisor'],
    ['Agent Scribe', 'log họp', I.pen, on.scribe, 'scribe'],
    ['Agent Planner', 'cập nhật plan', I.list, on.planner, 'planner'],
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

  sources.forEach(([id, name, sub, icon], i) => {
    const y = 52 + i * 52;
    node(32, y, name, sub, icon, on[id], () => actions.toggle(id));
    edge(242, y + 24, FLOW.cx0, centerY + (i - 3.5) * 14, on[id]);
  });
  outputs.forEach(([name, sub, icon, isOn, toggleId], j) => {
    const y = 52 + j * 52;
    node(688, y, name, sub, icon, isOn, toggleId ? () => actions.toggle(toggleId) : null);
    edge(FLOW.cx0 + FLOW.cw, centerY + (j - 3.5) * 14, 688, y + 24, isOn);
  });

  return {
    edges,
    nodes,
    srcOn: `${sources.filter(([id]) => on[id]).length}/${sources.length}`,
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
    note: 'Mỗi mục có thư mục, quy tắc tên và thời gian giữ riêng · xem “Log theo mục” bên dưới',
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
      ...switchStyles(isOn),
    };
  });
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

function buildGroups(data: SettingsData, actions: SettingsActions) {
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

  return [
    { title: 'Nguồn dữ liệu', anchor: 'sec-src', items: sources.map(item) },
    { title: 'Thông báo', anchor: 'sec-notify', items: notifications.map(item) },
  ];
}

export function buildSettingsView(data: SettingsData, actions: SettingsActions) {
  return {
    address: data.address,
    flow: buildFlow(data, actions),
    storage: buildStorage(data, actions),
    logCfg: buildLogConfig(data, actions),
    teams: buildTeams(data, actions),
    addTeam: actions.addTeam,
    own: buildOwnAgents(data, actions),
    groups: buildGroups(data, actions),
  };
}

export type SettingsView = ReturnType<typeof buildSettingsView>;

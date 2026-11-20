import { DEFAULT_SETTINGS, type Settings, type StorageInfo, type Team } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildSettingsView, formatScanTime, type SettingsActions, type SettingsData } from './settings.view';

const storage: StorageInfo = {
  rows: [
    { id: 'database', path: '~/dev-cockpit/data.db', size: '18 MB' },
    { id: 'logs', path: '~/dev-cockpit/logs/', size: '54 file' },
    { id: 'exports', path: '~/dev-cockpit/exports/', size: '6 file' },
    { id: 'workspace', path: 'E:/work/api', size: '1 repo' },
  ],
  logFolders: {
    meeting: '~/dev-cockpit/logs/meeting/',
    sharing: '~/dev-cockpit/logs/sharing/',
    oneonone: '~/dev-cockpit/logs/1on1/',
    plan: '~/dev-cockpit/logs/plan/',
    note: '~/dev-cockpit/logs/note/',
    agent: '~/dev-cockpit/logs/agent/',
    tool: '~/dev-cockpit/logs/tool/',
    grade: '~/dev-cockpit/logs/grade/',
  },
  inbox: '~/dev-cockpit/logs/inbox/',
};

const agent = (name: string) => ({ name, model: 'Opus 5.5', role: 'r', file: `agents/${name}.md` });
const teams: Team[] = [
  {
    id: 'game',
    name: 'Team Game',
    plugin: 'aidd-game',
    path: '~/.claude/plugins/aidd-game',
    repos: ['gameboard-api', 'gameboard-web'],
    flow: 'Design → Develop → QA',
    agents: ['Team Lead', 'Design', 'Develop', 'QA'].map(agent),
    scannedAt: new Date(2026, 10, 20, 9, 2).toISOString(),
  },
  {
    id: 'platform',
    name: 'Team Platform',
    plugin: 'aidd-platform',
    path: '~/.claude/plugins/aidd-platform',
    repos: [],
    flow: '',
    agents: ['Team Lead', 'Develop', 'Reviewer'].map(agent),
    scannedAt: null,
  },
];

function actions(): SettingsActions {
  return {
    toggle: vi.fn(),
    setModel: vi.fn(),
    setEffort: vi.fn(),
    setLog: vi.fn(),
    changeFolder: vi.fn(),
    addTeam: vi.fn(),
    rescanTeam: vi.fn(),
    openTeamSession: vi.fn(),
  };
}

function view(change: Partial<SettingsData> = {}, on: Partial<Settings['on']> = {}, act = actions()) {
  return buildSettingsView(
    {
      settings: { ...DEFAULT_SETTINGS, on: { ...DEFAULT_SETTINGS.on, ...on } },
      storage,
      teams,
      integrations: [],
      address: '127.0.0.1:4000',
      ...change,
    },
    act,
  );
}

const nodeNamed = (v: ReturnType<typeof view>, name: string) =>
  v.flow.nodes.find((node) => node.name === name);
const itemOf = (v: ReturnType<typeof view>, id: string) =>
  v.groups.flatMap((group) => group.items).find((item) => item.id === id);

describe('data flow diagram', () => {
  it('has 8 sources and 8 outputs, all running with the design defaults', () => {
    const v = view();
    expect(v.flow.nodes).toHaveLength(16);
    expect(v.flow.edges).toHaveLength(16);
    expect(v.flow.srcOn).toBe('8/8');
    expect(v.flow.outOn).toBe('8/8');
  });

  it('shows a switched-off source as "Đang tắt" with a dashed edge', () => {
    const v = view({}, { jira: false });
    expect(nodeNamed(v, 'Jira')).toMatchObject({ sub: 'Đang tắt', pressed: false, aria: 'Bật Jira' });
    expect(v.flow.edges[0]?.style).toContain('stroke:#3A404D');
    expect(v.flow.srcOn).toBe('7/8');
  });

  it('counts teams and agents on the AIDD node', () => {
    expect(nodeNamed(view(), 'Plugin AIDD')?.sub).toBe('2 team · 7 agent');
  });

  it('turns the notification output off when no rule or no channel is on', () => {
    expect(nodeNamed(view({}, { chPush: false, chSound: false }), 'Thông báo')?.pressed).toBe(false);
    expect(nodeNamed(view({}, { chPush: false, chSound: true }), 'Thông báo')?.pressed).toBe(true);
    const noRules = {
      nDone: false,
      nConfirm: false,
      nFail: false,
      nMeet: false,
      nTranscript: false,
      nPR: false,
    };
    expect(nodeNamed(view({}, noRules), 'Thông báo')?.pressed).toBe(false);
  });

  it('toggles the module behind a node; Dashboard and Xuất .md cannot be switched', () => {
    const act = actions();
    const v = view({}, {}, act);
    nodeNamed(v, 'Agent Scribe')?.toggle();
    nodeNamed(v, 'Dashboard')?.toggle();
    nodeNamed(v, 'Xuất .md')?.toggle();
    expect(act.toggle).toHaveBeenCalledTimes(1);
    expect(act.toggle).toHaveBeenCalledWith('scribe');
  });
});

describe('approved differences from the design', () => {
  it('has no Claude app channel', () => {
    const v = view();
    const notifications = v.groups[1]?.items ?? [];
    expect(notifications.map((item) => item.name)).toEqual([
      'Phase / session hoàn thành',
      'AIDD chờ bạn xác nhận',
      'Phase lỗi',
      'Họp sắp bắt đầu',
      'Cần tải transcript tay',
      'PR chờ review / CI lỗi',
      'Ticket đến hạn',
      'Kênh: Desktop',
      'Kênh: Âm thanh',
    ]);
    expect(JSON.stringify(v)).not.toContain('Claude app');
    expect(nodeNamed(v, 'Thông báo')?.sub).toBe('desktop');
  });

  it('names the real sources: Atlassian MCP, Outlook and GitHub CLI', () => {
    const v = view();
    expect(nodeNamed(v, 'Jira')?.sub).toBe('MCP · polling 2 phút');
    expect(nodeNamed(v, 'Lịch Teams')?.sub).toBe('Outlook · trên máy');
    expect(nodeNamed(v, 'PR & CI')?.sub).toBe('qua GitHub CLI');
    expect(itemOf(v, 'cal')?.hasWarn).toBe(false);
    expect(itemOf(v, 'git')?.chip).toBe('Đã kết nối');
  });
});

describe('data sources', () => {
  it('shows the design chip while a source works or has not reported yet', () => {
    expect(itemOf(view(), 'hooks')).toMatchObject({ chip: 'Realtime', hasConfig: true });
    expect(itemOf(view(), 'hooks')?.config).toBe('POST http://127.0.0.1:4000/hooks/claude');
    expect(itemOf(view({ integrations: [{ id: 'jira', state: 'ok' }] }), 'jira')?.chip).toBe('Đã kết nối');
  });

  it('flags a source that is on but not configured or failing', () => {
    const v = view({
      integrations: [
        { id: 'jira', state: 'unconfigured', detail: 'Chưa đăng nhập Atlassian' },
        { id: 'git', state: 'error', detail: 'gh: không kết nối được' },
      ],
    });
    expect(itemOf(v, 'jira')).toMatchObject({
      chip: 'Chưa cấu hình',
      warn: 'Chưa đăng nhập Atlassian',
      hasWarn: true,
    });
    expect(itemOf(v, 'jira')?.chipStyle).toContain('#F2B33D');
    expect(itemOf(v, 'git')).toMatchObject({ chip: 'Lỗi kết nối', warn: 'gh: không kết nối được' });
  });

  it('shows "Đang tắt" and hides the config when a source is off, whatever its status', () => {
    const v = view({ integrations: [{ id: 'jira', state: 'error', detail: 'x' }] }, { jira: false });
    expect(itemOf(v, 'jira')).toMatchObject({ chip: 'Đang tắt', hasConfig: false, toggleLabel: 'Bật Jira' });
  });

  it('describes the AIDD plugins and the logs inbox from live data', () => {
    expect(itemOf(view(), 'aidd')?.config).toBe('2 team · aidd-game, aidd-platform');
    expect(itemOf(view({ teams: [] }), 'aidd')?.config).toBe('0 team');
    expect(itemOf(view(), 'logs')?.config).toBe('~/dev-cockpit/logs/inbox/');
  });
});

describe('storage, logs, teams and agents', () => {
  it('lists the four storage rows with their change-folder action', () => {
    const act = actions();
    const v = view({}, {}, act);
    expect(v.storage.map((row) => [row.name, row.path, row.size])).toEqual([
      ['Cơ sở dữ liệu', '~/dev-cockpit/data.db', '18 MB'],
      ['Thư mục logs', '~/dev-cockpit/logs/', '54 file'],
      ['Thư mục xuất file', '~/dev-cockpit/exports/', '6 file'],
      ['Workspace AIDD', 'E:/work/api', '1 repo'],
    ]);
    v.storage[0]?.changeFolder();
    v.logCfg[2]?.changeFolder();
    expect(act.changeFolder).toHaveBeenNthCalledWith(1, 'database');
    expect(act.changeFolder).toHaveBeenNthCalledWith(2, 'log:oneonone');
  });

  it('describes each log category and flips its options', () => {
    const act = actions();
    const v = view({}, {}, act);
    expect(v.logCfg.map((log) => log.name)).toEqual([
      'Họp',
      'Sharing',
      '1on1',
      'Plan',
      'Ghi chú',
      'Lần chạy agent',
      'Hoạt động công cụ',
      'Đánh giá grade',
    ]);
    const plan = v.logCfg[3];
    expect(plan).toMatchObject({
      autoLabel: 'Tự động: bật',
      sumLabel: 'Kèm _summary: không',
      keep: 'Vĩnh viễn',
    });
    plan?.toggleSum();
    plan?.setKeep('1 năm');
    expect(act.setLog).toHaveBeenNthCalledWith(1, 'plan', { summary: true });
    expect(act.setLog).toHaveBeenNthCalledWith(2, 'plan', { keep: '1 năm' });
  });

  it('shows teams with scan time, repos and coloured agents', () => {
    const v = view();
    expect(v.teams[0]).toMatchObject({
      scan: 'Quét lần cuối 20/11 09:02',
      repo: 'gameboard-api, gameboard-web',
    });
    expect(v.teams[1]).toMatchObject({ scan: 'Chưa quét', repo: '' });
    expect(v.teams[0]?.agents[3]?.style).toContain('#F2B33D');
    expect(v.teams[1]?.agents[2]?.style).toContain('#C9CED8');
  });

  it('greys out a switched-off dashboard agent', () => {
    const v = view({}, { planner: false });
    const planner = v.own.find((own) => own.id === 'planner');
    expect(planner).toMatchObject({ pressed: false, toggleLabel: 'Bật agent Planner', model: 'Sonnet 5.5' });
    expect(planner?.avatarStyle).toContain('#6B7385');
  });
});

describe('formatScanTime', () => {
  it('formats as dd/MM HH:mm in local time', () => {
    expect(formatScanTime(new Date(2026, 0, 5, 7, 3).toISOString())).toBe('05/01 07:03');
  });
});

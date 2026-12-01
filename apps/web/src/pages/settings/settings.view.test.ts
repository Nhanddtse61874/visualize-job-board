import {
  DEFAULT_SETTINGS,
  LOG_CATEGORY_IDS,
  MODULE_TOGGLE_IDS,
  NOTIFICATION_TOGGLE_IDS,
  OWN_AGENT_IDS,
  type GradeCriteria,
  type Settings,
  type StorageInfo,
  type Team,
} from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  folderTargetName,
  MODULE_SPECS,
  buildSettingsView,
  formatScanTime,
  type SettingsActions,
  type SettingsData,
} from './settings.view';

const SAMPLE_LEVELS = ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'];
const tab = { name: 'Org', levels: ['PE2'], principle: '', topics: [] };
const criteria = (levels: string[]): GradeCriteria => ({
  levels,
  tracks: ['Dev', 'BSE'],
  tabs: { org: tab, prod: tab },
});

const storage: StorageInfo = {
  rows: [
    { id: 'database', path: '~/dev-cockpit/data.db', size: '18 MB' },
    { id: 'logs', path: '~/dev-cockpit/logs/', size: '54 file' },
    { id: 'exports', path: '~/dev-cockpit/exports/', size: '6 file' },
    { id: 'workspace', path: 'E:/work/api', size: '1 repo' },
  ],
  workspaceFolders: ['E:/work/'],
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
    toggleModule: vi.fn(),
    setTheme: vi.fn(),
  };
}

function view(
  change: Partial<SettingsData> = {},
  on: Partial<Settings['on']> = {},
  act = actions(),
  modules: Partial<Settings['modules']> = {},
) {
  return buildSettingsView(
    {
      settings: {
        ...DEFAULT_SETTINGS,
        on: { ...DEFAULT_SETTINGS.on, ...on },
        modules: { ...DEFAULT_SETTINGS.modules, ...modules },
      },
      storage,
      teams,
      integrations: [],
      address: '127.0.0.1:4000',
      grade: { criteria: criteria(SAMPLE_LEVELS), isSample: true, template: null },
      ...change,
    },
    act,
  );
}

const nodeNamed = (v: ReturnType<typeof view>, name: string) =>
  v.flow.nodes.find((node) => node.name === name);
const itemOf = (v: ReturnType<typeof view>, id: string) => v.items.find((item) => item.id === id);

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
    const notifications = v.items.filter((item) => item.id.startsWith('n') || item.id.startsWith('ch'));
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

describe('module cards', () => {
  it('lists the six modules in the order of the design, all on by default', () => {
    const v = view();
    expect(v.modules.map((m) => m.name)).toEqual([
      'Agent & phase',
      'Việc cá nhân',
      'Grade roles',
      'Jira',
      'PR & CI',
      'Lịch họp',
    ]);
    expect(v.modCount).toBe('6/6 module đang bật');
    expect(v.modules.every((m) => m.chip === 'Đang bật' && m.checked)).toBe(true);
    expect(v.modules.find((m) => m.id === 'grade')?.summary).toBe('Supervisor · Opus 5.5 · 6 bậc PE1+ → PE4');
    const two = view({ grade: { criteria: criteria(['A', 'B']), isSample: false, template: null } });
    expect(two.modules.find((m) => m.id === 'grade')?.summary).toBe('Supervisor · Opus 5.5 · 2 bậc A → B');
    const loading = view({ grade: null });
    expect(loading.modules.find((m) => m.id === 'grade')?.summary).toBe('Supervisor · Opus 5.5');
  });

  it('marks a switched-off module and switches it through the action', () => {
    const act = actions();
    const v = view({}, {}, act, { grade: false });
    const grade = v.modules.find((m) => m.id === 'grade');
    expect(grade).toMatchObject({
      chip: 'Đang tắt',
      checked: false,
      switchLabel: 'Bật module Grade roles',
      summary: 'Ẩn khỏi menu · job nền dừng · dữ liệu giữ nguyên',
    });
    expect(grade?.cardStyle).toContain('border-style:dashed');
    expect(v.modCount).toBe('5/6 module đang bật');
    grade?.toggle();
    expect(act.toggleModule).toHaveBeenCalledWith('grade');
  });

  it('draws the sources and agents of a switched-off module as off in the data flow', () => {
    const v = view({}, {}, actions(), { meetings: false, agents: false });
    expect(nodeNamed(v, 'Lịch Teams')?.sub).toBe('Đang tắt');
    expect(nodeNamed(v, 'Claude Code hooks')?.sub).toBe('Đang tắt');
    expect(nodeNamed(v, 'Agent Scribe')?.sub).toBe('Đang tắt');
    expect(nodeNamed(v, 'Jira')?.sub).toBe('MCP · polling 2 phút');
    expect(v.flow.srcOn).toBe('3/8');
  });
});

describe('appearance', () => {
  it('offers the default and the Chibi theme, marking the one in use', () => {
    const act = actions();
    const v = view({}, {}, act);
    expect(v.themes.map((t) => [t.label, t.state, t.pressed])).toEqual([
      ['Mặc định', 'Đang dùng', true],
      ['Chibi', 'Chọn', false],
    ]);
    v.themes[1]?.pick();
    expect(act.setTheme).toHaveBeenCalledWith('chibi');
  });
});

describe('Chibi theme', () => {
  it('shows no character in the default theme', () => {
    const v = view();
    expect(v.modules.every((m) => m.mascot === null)).toBe(true);
    expect(v.own.every((own) => own.look === null)).toBe(true);
  });

  it('gives modules with their own agent a character that sleeps while the module is off', () => {
    const v = view({ chibi: true }, {}, actions(), { grade: false });
    expect(v.modules.map((m) => [m.id, m.mascot?.role ?? null, m.mascot?.mood ?? null])).toEqual([
      ['agents', 'lead', 'idle'],
      ['tasks', 'planner', 'idle'],
      ['grade', 'supervisor', 'sleep'],
      ['jira', null, null],
      ['git', null, null],
      ['meetings', 'scribe', 'idle'],
    ]);
    expect(v.popups.grade.mascot?.size).toBe(60);
  });

  it('draws each dashboard agent, asleep while switched off', () => {
    const v = view({ chibi: true }, { planner: false });
    expect(v.own.map((own) => [own.id, own.look?.mood])).toEqual([
      ['supervisor', 'idle'],
      ['scribe', 'idle'],
      ['planner', 'sleep'],
      ['assistant', 'idle'],
    ]);
  });
});

describe('module popups', () => {
  it('holds the agent, the criteria editor, the report template and the Grade log in the Grade roles popup', () => {
    const popup = view().popups.grade;
    expect(popup.name).toBe('Grade roles');
    expect(popup.switchText).toBe('Module đang bật');
    expect(popup.own.map((own) => own.name)).toEqual(['Supervisor']);
    expect(popup.hasCriteria).toBe(true);
    expect(popup.hasReport).toBe(true);
    expect(popup.logs.map((log) => log.name)).toEqual(['Đánh giá grade']);
    expect(popup.groups).toEqual([]);
    expect(popup.hasTeams).toBe(false);
  });

  it('holds the teams, three sources, three rules and the agent-run log in the Agent & phase popup', () => {
    const popup = view().popups.agents;
    expect(popup.hasTeams).toBe(true);
    expect(popup.own).toEqual([]);
    expect(popup.groups.map((g) => [g.title, g.items.map((item) => item.id)])).toEqual([
      ['Nguồn dữ liệu', ['hooks', 'sessions', 'aidd']],
      ['Thông báo', ['nDone', 'nConfirm', 'nFail']],
    ]);
    expect(popup.logs.map((log) => log.id)).toEqual(['agent']);
  });

  it('has no criteria editor or report template outside Grade roles', () => {
    for (const [id, popup] of Object.entries(view().popups))
      expect([id, popup.hasCriteria, popup.hasReport]).toEqual(
        id === 'grade' ? [id, true, true] : [id, false, false],
      );
  });

  it('says what switching off does, and what switching back on brings', () => {
    expect(view().popups.meetings.moduleNote).toBe(
      'Tắt: ẩn khỏi menu và Tổng quan, dừng job nền. Dữ liệu giữ nguyên.',
    );
    expect(view({}, {}, actions(), { meetings: false }).popups.meetings).toMatchObject({
      switchText: 'Module đang tắt',
      moduleNote: 'Đang ẩn khỏi menu. Bật lại là thấy đủ dữ liệu cũ.',
    });
  });
});

describe('shared settings', () => {
  it('keeps only what belongs to no module on the page', () => {
    const v = view();
    expect(v.sharedOwn.map((own) => own.id)).toEqual(['assistant']);
    expect(v.sharedGroups.map((g) => [g.title, g.items.map((item) => item.id)])).toEqual([
      ['Thư mục logs & MCP', ['logs', 'mcp']],
      ['Kênh thông báo', ['chPush', 'chSound']],
    ]);
    expect(v.sharedLogs.map((log) => log.id)).toEqual(['tool']);
  });

  it('gives every setting of the former page exactly one place: the page or one module popup', () => {
    const places = new Map<string, number>();
    const count = (key: string) => places.set(key, (places.get(key) ?? 0) + 1);
    const v = view();
    v.sharedOwn.forEach((own) => count(`agent:${own.id}`));
    v.sharedGroups.forEach((g) => g.items.forEach((item) => count(`on:${item.id}`)));
    v.sharedLogs.forEach((log) => count(`log:${log.id}`));
    for (const spec of MODULE_SPECS) {
      if (spec.own) count(`agent:${spec.own}`);
      spec.sources?.forEach((id) => count(`on:${id}`));
      spec.notify?.forEach((id) => count(`on:${id}`));
      spec.logs?.forEach((id) => count(`log:${id}`));
    }
    const expected = [
      ...OWN_AGENT_IDS.map((id) => `agent:${id}`),
      ...[...MODULE_TOGGLE_IDS, ...NOTIFICATION_TOGGLE_IDS].map((id) => `on:${id}`),
      ...LOG_CATEGORY_IDS.map((id) => `log:${id}`),
    ];
    expect([...places.keys()].sort()).toEqual(expected.sort());
    expect([...places.values()].every((n) => n === 1)).toBe(true);
  });
});

describe('formatScanTime', () => {
  it('formats as dd/MM HH:mm in local time', () => {
    expect(formatScanTime(new Date(2026, 0, 5, 7, 3).toISOString())).toBe('05/01 07:03');
  });
});

describe('folderTargetName', () => {
  it('names the folder targets', () => {
    expect(folderTargetName('exports')).toBe('Thư mục xuất file');
    expect(folderTargetName('log:tool')).toBe('Log Hoạt động công cụ');
  });
});

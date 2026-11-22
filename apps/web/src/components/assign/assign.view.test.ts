import type { AssignDraft } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildAssignView, initialChoice, requestOf, type AssignActions } from './assign.view';

const draft = (detail: Partial<AssignDraft> = {}): AssignDraft => ({
  source: 'jira',
  ref: 'PROJ-150',
  task: { chip: 'Jira · Task', key: 'PROJ-150', title: 'Thêm rate limit', meta: 'Ưu tiên Cao · To Do' },
  workKey: 'PROJ-150',
  kind: 'Làm ticket',
  teams: [
    {
      id: 'game',
      name: 'Team Game',
      plugin: 'aidd-game',
      repos: ['gameboard-api', 'gameboard-web'],
      agents: [
        {
          ref: { kind: 'team', teamId: 'game', agent: 'Team Lead' },
          name: 'Team Lead',
          model: 'Opus 5.5',
          effort: 'high',
          does: 'Rã task',
          flag: 'aidd-game:team-lead',
        },
        {
          ref: { kind: 'team', teamId: 'game', agent: 'Develop' },
          name: 'Develop',
          model: 'Sonnet 5.5',
          effort: 'high',
          does: 'Implement',
          flag: 'aidd-game:develop',
        },
      ],
    },
  ],
  own: [
    {
      ref: { kind: 'own', agent: 'assistant' },
      name: 'Assistant',
      model: 'Haiku 5.5',
      effort: 'low',
      does: 'Việc nhỏ',
    },
  ],
  suggested: { kind: 'team', teamId: 'game', agent: 'Team Lead' },
  branch: 'feature/PROJ-150-them-rate-limit',
  steps: '1. Đọc ticket',
  after: { label: 'Sau Sprint Review', at: '11:30' },
  ...detail,
});

const actions = (): AssignActions => ({
  setKind: vi.fn(),
  setTeam: vi.fn(),
  pickAgent: vi.fn(),
  setModel: vi.fn(),
  setEffort: vi.fn(),
  setRepo: vi.fn(),
  setBranch: vi.fn(),
  setSteps: vi.fn(),
  setWhen: vi.fn(),
  setPickedTime: vi.fn(),
  start: vi.fn(),
  close: vi.fn(),
});
const IDLE = { submitting: false, error: null, result: null };

describe('"Giao cho agent" dialog', () => {
  it('starts on the suggested agent of the team, with its model and the first repository', () => {
    const data = draft();
    const choice = initialChoice(data);
    const view = buildAssignView(data, choice, IDLE, actions());

    expect(view.teamAgents.map((agent) => [agent.name, agent.pressed, agent.suggested])).toEqual([
      ['Team Lead', true, true],
      ['Develop', false, false],
    ]);
    expect(view).toMatchObject({
      model: 'Opus 5.5',
      effort: 'high',
      modelNote: 'Mặc định theo plugin aidd-game: Opus 5.5 · high',
      writes: true,
      repo: 'gameboard-api',
      startLabel: 'Mở session Claude Code',
      canStart: true,
    });
    expect(view.runNote).toBe(
      'Mở terminal mới trong gameboard-api (ngay): claude --agent aidd-game:team-lead --model claude-opus-5-5, session tên "PROJ-150 · Team Lead". Claude Code hỏi bạn trước mỗi thao tác ghi; phase tiếp theo do plugin quyết định.',
    );
    expect(view.whens.map((when) => when.label)).toEqual(['Ngay', 'Sau Sprint Review · 11:30', 'Chọn giờ']);
  });

  it('says when the model differs from the default, for this hand-over only', () => {
    const data = draft();
    const view = buildAssignView(data, { ...initialChoice(data), model: 'Fable 5.2' }, IDLE, actions());
    expect(view.modelNote).toBe(
      'Mặc định theo plugin aidd-game: Opus 5.5 · high · lần này dùng Fable 5.2 · high',
    );
    expect(requestOf(data, { ...initialChoice(data), model: 'Fable 5.2' })).toMatchObject({
      model: 'Fable 5.2',
      effort: 'high',
      repo: 'gameboard-api',
      branch: 'feature/PROJ-150-them-rate-limit',
      startAt: null,
    });
  });

  it('says so when the plugin names no model for the agent', () => {
    const data = draft();
    const lead = data.teams[0]?.agents[0];
    if (lead) lead.modelUnset = true;
    expect(buildAssignView(data, initialChoice(data), IDLE, actions()).modelNote).toBe(
      'Plugin aidd-game không ghi model cho agent này · gợi ý: Opus 5.5 · high',
    );
  });

  it('a dashboard agent is read-only: no repository, no branch, runs in the background', () => {
    const data = draft();
    const choice = {
      ...initialChoice(data),
      agent: { kind: 'own', agent: 'assistant' } as const,
      when: 'after' as const,
    };
    const view = buildAssignView(data, choice, IDLE, actions());

    expect(view).toMatchObject({
      writes: false,
      readsOnly: true,
      model: 'Haiku 5.5',
      modelNote: 'Mặc định ở Module & cài đặt: Haiku 5.5 · low',
      startLabel: 'Lên lịch',
      runNote:
        'Chạy nền bằng đăng nhập Claude Code (lúc 11:30), chỉ đọc. Kết quả hiện ở Trợ lý AI và Agent & phase.',
    });
    expect(requestOf(data, choice)).toMatchObject({ repo: null, branch: null, startAt: '11:30' });
  });

  it('without any team it starts on a dashboard agent and says where to add a team', () => {
    const data = draft({ teams: [], suggested: null });
    const view = buildAssignView(data, initialChoice(data), IDLE, actions());
    expect(view.hasTeams).toBe(false);
    expect(view.ownAgents[0]?.pressed).toBe(true);
    expect(view.canStart).toBe(true);
  });

  it('cannot start without instructions, without a repository, or with "Chọn giờ" and no time', () => {
    const data = draft();
    const base = initialChoice(data);
    expect(requestOf(data, { ...base, steps: '  ' })).toBeNull();
    expect(requestOf(data, { ...base, repo: null })).toBeNull();
    expect(requestOf(data, { ...base, when: 'pick' })).toBeNull();
    expect(requestOf(data, { ...base, when: 'pick', pickedTime: '15:00' })?.startAt).toBe('15:00');
    expect(buildAssignView(data, { ...base, steps: '' }, IDLE, actions()).canStart).toBe(false);
    expect(buildAssignView(data, base, { ...IDLE, submitting: true }, actions()).canStart).toBe(false);
  });
});

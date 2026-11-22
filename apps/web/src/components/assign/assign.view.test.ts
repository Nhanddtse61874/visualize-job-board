import type { AssignDraft } from '@dev-cockpit/shared';
import { describe, expect, it, vi } from 'vitest';
import { buildAssignView, initialChoice, requestOf, type AssignActions } from './assign.view';

const draft = (detail: Partial<AssignDraft> = {}): AssignDraft => ({
  source: 'jira',
  ref: 'PROJ-150',
  task: { chip: 'Jira · Task', key: 'PROJ-150', title: 'Thêm rate limit', meta: 'Ưu tiên Cao · To Do' },
  kind: 'Làm ticket',
  session: {
    ref: { kind: 'session' },
    name: 'Claude Code',
    model: 'Opus 5.5',
    effort: 'high',
    does: 'Mở session trong repo',
  },
  sessionName: 'PROJ-150',
  repos: ['gameboard-api', 'gameboard-web'],
  own: [
    {
      ref: { kind: 'own', agent: 'assistant' },
      name: 'Assistant',
      model: 'Haiku 5.5',
      effort: 'low',
      does: 'Việc nhỏ',
    },
  ],
  suggested: { kind: 'session' },
  branch: 'feature/PROJ-150-them-rate-limit',
  steps: '1. Đọc ticket',
  after: { label: 'Sau Sprint Review', at: '11:30' },
  ...detail,
});

const actions = (): AssignActions => ({
  setKind: vi.fn(),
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
  it('starts on the Claude Code session, with its model and the first repository', () => {
    const data = draft();
    const view = buildAssignView(data, initialChoice(data), IDLE, actions());

    expect(view.agents.map((agent) => [agent.name, agent.model, agent.cap, agent.pressed])).toEqual([
      ['Claude Code', 'Opus 5.5', 'Đọc và ghi repo', true],
      ['Assistant', 'Haiku 5.5', 'Chỉ đọc', false],
    ]);
    expect(view).toMatchObject({
      model: 'Opus 5.5',
      effort: 'high',
      modelNote: 'Mặc định: Opus 5.5 · high',
      writes: true,
      repo: 'gameboard-api',
      startLabel: 'Mở session Claude Code',
      canStart: true,
    });
    expect(view.runNote).toBe(
      'Mở terminal mới trong gameboard-api (ngay): claude --model claude-opus-5-5 --effort high, session tên "PROJ-150". Plugin và skill đã cài trong Claude Code tự làm theo hướng dẫn; Claude Code hỏi bạn trước mỗi thao tác ghi.',
    );
    expect(view.whens.map((when) => when.label)).toEqual(['Ngay', 'Sau Sprint Review · 11:30', 'Chọn giờ']);
  });

  it('says when the model differs from the default, for this hand-over only', () => {
    const data = draft();
    const choice = { ...initialChoice(data), model: 'Fable 5.2' as const };
    expect(buildAssignView(data, choice, IDLE, actions()).modelNote).toBe(
      'Mặc định: Opus 5.5 · high · lần này dùng Fable 5.2 · high',
    );
    expect(requestOf(data, choice)).toMatchObject({
      agent: { kind: 'session' },
      model: 'Fable 5.2',
      effort: 'high',
      repo: 'gameboard-api',
      branch: 'feature/PROJ-150-them-rate-limit',
      startAt: null,
    });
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

  it('without any repository the session cannot start, and says where to set the workspace', () => {
    const data = draft({ repos: [] });
    const session = buildAssignView(
      data,
      { ...initialChoice(data), agent: { kind: 'session' } },
      IDLE,
      actions(),
    );
    expect(session).toMatchObject({ noRepo: true, canStart: false });

    const readOnly = draft({ repos: [], suggested: { kind: 'own', agent: 'assistant' } });
    expect(buildAssignView(readOnly, initialChoice(readOnly), IDLE, actions()).canStart).toBe(true);
  });

  it('cannot start without instructions, or with "Chọn giờ" and no time', () => {
    const data = draft();
    const base = initialChoice(data);
    expect(requestOf(data, { ...base, steps: '  ' })).toBeNull();
    expect(requestOf(data, { ...base, when: 'pick' })).toBeNull();
    expect(requestOf(data, { ...base, when: 'pick', pickedTime: '15:00' })?.startAt).toBe('15:00');
    expect(buildAssignView(data, { ...base, steps: '' }, IDLE, actions()).canStart).toBe(false);
    expect(buildAssignView(data, base, { ...IDLE, submitting: true }, actions()).canStart).toBe(false);
  });
});

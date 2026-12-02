import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { JiraIssue, Overview } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { makeTempHome } from '../../test/temp-home.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { demo?: boolean; home?: string } = {}) {
  const llm = new DemoLlmClient();
  const launcher = { launch: vi.fn(async () => undefined) };
  const app = await createApp({
    config: { port: 4000, home: options.home ?? temp.create(), demo: options.demo ?? false },
    system: { openTerminal: async () => undefined },
    openUrl: async () => undefined,
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    desktop: { show: async () => undefined, playSound: async () => undefined },
    llm: options.demo ? undefined : llm,
    launcher,
  });
  apps.push(app);
  return { app, llm, launcher };
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const getOverview = async (app: App): Promise<Overview> =>
  (await app.server.inject({ method: 'GET', url: '/api/overview' })).json() as Overview;

const issue = (key: string, change: Partial<JiraIssue> = {}): JiraIssue => ({
  key,
  title: `Việc ${key}`,
  type: 'Task',
  priority: 'TB',
  status: 'To Do',
  statusCategory: 'todo',
  due: null,
  parentKey: null,
  resolvedAt: null,
  sprint: null,
  url: `https://acme.atlassian.net/browse/${key}`,
  mine: true,
  ...change,
});

describe('demo mode', () => {
  it('composes the Overview of the design', async () => {
    const { app } = await start({ demo: true });
    const overview = await getOverview(app);

    expect(overview.kpis).toEqual({
      jiraOpen: 7,
      jiraSubtasks: 7,
      jiraDueToday: 2,
      meetingsToday: 4,
      nextMeeting: 'Sprint Review 10:30',
      runningPhases: 4,
      // Only PROJ-147 waits for AIDD's handoff; PROJ-151 waits for a review.
      waitingConfirm: 1,
      personalTasks: 7,
      groups: 3,
      nearestDue: '1 việc hạn 21/11',
      doneToday: 7,
      doneByAgent: 3,
      doneByYou: 4,
    });
    expect(overview.phases).toHaveLength(5);
    expect(overview.unread).toBe(4);
    expect(overview.prs).toHaveLength(5);
    expect(overview.todos).toHaveLength(6);
    expect(overview.jira.sprint).toBe('Sprint 23');
  });

  it('groups tickets into the columns of the design with their sub-tasks and agent state', async () => {
    const { app } = await start({ demo: true });
    const { columns } = (await getOverview(app)).jira;

    expect(columns.map((column) => [column.name, column.tickets.map((ticket) => ticket.key)])).toEqual([
      ['TO DO', ['PROJ-150', 'PROJ-153', 'PROJ-151']],
      ['IN PROGRESS', ['PROJ-140', 'PROJ-146']],
      ['IN REVIEW', ['PROJ-145', 'PROJ-138']],
    ]);
    const lobby = columns[1]?.tickets[0];
    expect(lobby).toMatchObject({ status: 'waiting', text: 'Team Lead ✓ · 1 chờ bạn · 1 lỗi' });
    expect(lobby?.subtasks.map((sub) => [sub.key, sub.status, sub.text])).toEqual([
      ['PROJ-142', 'running', 'Develop · đang chạy'],
      ['PROJ-147', 'waiting', 'Chờ bạn xác nhận → Develop'],
      ['PROJ-149', 'failed', 'QA · lỗi 3/24 test'],
      ['PROJ-152', 'idle', 'Chưa chạy'],
    ]);
    expect(columns[0]?.tickets[0]).toMatchObject({ status: 'idle', text: 'Chưa chạy agent' });
    expect(columns[0]?.tickets[2]).toMatchObject({
      key: 'PROJ-151',
      status: 'waiting',
      text: 'Claude Code xong · chờ bạn duyệt',
    });
    expect(columns[0]?.tickets[1]).toMatchObject({ status: 'failed', text: 'Claude Code · lỗi' });
  });

  it('builds the timeline and the attention list of the design', async () => {
    const { app } = await start({ demo: true });
    const overview = await getOverview(app);

    const timeline = [...overview.timeline].sort((a, b) => a.at.localeCompare(b.at));
    expect(timeline.map((item) => [item.kind, item.title])).toEqual([
      ['agent', 'PROJ-140 · Team Lead rã thành 4 sub-task'],
      ['meet', 'Daily standup'],
      ['meet', 'Sprint Review'],
      ['focus', 'Khối tập trung: PROJ-144 Thiết kế màn hình kết quả'],
      ['meet', '1:1 với Team Lead'],
      ['deadline', 'Hạn chót: PROJ-145 Review PR thông báo'],
      ['meet', 'Tech sync · Kiến trúc thông báo'],
    ]);
    expect(timeline[1]?.meta).toBe('Teams · 7 người');
    expect(timeline[2]).toMatchObject({
      meta: 'Teams · 8 người · bắt đầu sau 15 phút',
      action: { label: 'Tham gia Teams' },
    });
    expect(timeline[4]).toMatchObject({
      meta: 'Teams · trợ lý đã chuẩn bị 3 điểm cần nói',
      action: { label: 'Xem ghi chú' },
    });

    expect(overview.attention.map((item) => [item.kind, item.when, item.title, item.action.label])).toEqual([
      [
        'approve',
        '3 phút trước',
        'PROJ-147 · Design xong, chờ bạn xác nhận bàn giao → Develop',
        'Mở session',
      ],
      ['approve', '39 phút trước', 'PROJ-151 · Claude Code xong, chờ bạn duyệt kết quả', 'Xem kết quả'],
      ['error', '12 phút trước', 'PROJ-149 · QA: 3/24 test E2E fail (timeout socket)', 'Xem session'],
      ['meet', 'sau 15 phút', 'Sprint Review lúc 10:30 trên Teams', 'Tham gia Teams'],
      ['jira', 'hôm nay', 'PROJ-150 ưu tiên cao, chưa chạy agent', 'Mở trong Jira'],
    ]);
  });

  it('shows the exchange of the design in the assistant and answers without calling Claude', async () => {
    const { app } = await start({ demo: true });
    const before = (await getOverview(app)).assistant;
    expect(before.chips).toHaveLength(3);
    expect(before.messages.map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(before.messages[1]?.dispatch).toMatchObject({
      ticket: 'PROJ-150',
      repo: 'gameboard-api',
      branch: 'feature/PROJ-150-rate-limit',
      startAt: '11:30',
      state: 'proposed',
    });

    await app.assistant.ask('Tóm tắt buổi 1:1 lần trước').done;
    const after = (await getOverview(app)).assistant.messages;
    expect(after).toHaveLength(4);
    expect(after[3]).toMatchObject({ role: 'assistant', pending: false });
    expect(after[3]?.text).toContain('dữ liệu mẫu');
  });
});

describe('real data', () => {
  it('is empty but well-formed before anything is connected', async () => {
    const { app } = await start();
    const overview = await getOverview(app);
    expect(overview).toMatchObject({
      phases: [],
      timeline: [],
      prs: [],
      attention: [],
      todos: [],
      unread: 0,
      jira: { columns: [], sprint: null },
    });
    expect(overview.kpis).toMatchObject({ jiraOpen: 0, meetingsToday: 0, nextMeeting: null });
    expect(overview.assistant.messages).toEqual([]);
  });

  it('keeps a sub-task whose parent is not on the board as a card of its own', async () => {
    const { app } = await start();
    app.jira.replace(
      [
        issue('PROJ-3', { type: 'Story', status: 'In Progress', statusCategory: 'doing' }),
        issue('PROJ-5', { type: 'Sub-task', parentKey: 'PROJ-3' }),
        issue('PROJ-8', {
          type: 'Sub-task',
          parentKey: 'PROJ-99',
          status: 'In Progress',
          statusCategory: 'doing',
        }),
      ],
      new Date(),
    );

    const overview = await getOverview(app);
    expect(overview.jira.columns.flatMap((column) => column.tickets.map((ticket) => ticket.key))).toEqual([
      'PROJ-3',
      'PROJ-8',
    ]);
    const parent = overview.jira.columns.flatMap((column) => column.tickets).find((t) => t.key === 'PROJ-3');
    expect(parent?.subtasks.map((sub) => sub.key)).toEqual(['PROJ-5']);
    // Counted as a sub-task, not as a ticket, as on the Jira screen.
    expect(overview.kpis).toMatchObject({ jiraOpen: 1, jiraSubtasks: 2 });
  });

  it('gives a sub-task whose parent is not on the board the state of a nested sub-task', async () => {
    const { app } = await start();
    app.jira.replace(
      [
        issue('PROJ-8', { type: 'Sub-task', parentKey: 'PROJ-99' }),
        issue('PROJ-9', { type: 'Sub-task', parentKey: 'PROJ-99', mine: false }),
      ],
      new Date(),
    );
    const overview = await getOverview(app);
    const cards = overview.jira.columns.flatMap((column) => column.tickets);
    expect(cards.map((card) => [card.key, card.status, card.text])).toEqual([
      ['PROJ-8', 'you', 'Bạn làm'],
      ['PROJ-9', 'idle', 'Chưa chạy'],
    ]);
  });

  it('derives the board, deadlines and attention from Jira alone', async () => {
    const { app } = await start();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    app.jira.replace(
      [
        issue('PROJ-1', { priority: 'Cao', due: iso }),
        issue('PROJ-2', { status: 'Done', statusCategory: 'done' }),
        issue('PROJ-3', { status: 'In Progress', statusCategory: 'doing', type: 'Story' }),
        issue('PROJ-4', { type: 'Sub-task', parentKey: 'PROJ-3', mine: false }),
        issue('PROJ-5', { type: 'Sub-task', parentKey: 'PROJ-3' }),
      ],
      today,
    );

    const overview = await getOverview(app);
    expect(overview.kpis).toMatchObject({ jiraOpen: 2, jiraSubtasks: 2, jiraDueToday: 1 });
    expect(overview.jira.columns.map((column) => column.name)).toEqual(['TO DO', 'IN PROGRESS', 'DONE']);
    expect(
      overview.jira.columns[1]?.tickets[0]?.subtasks.map((sub) => [sub.key, sub.status, sub.text]),
    ).toEqual([
      ['PROJ-4', 'idle', 'Chưa chạy'],
      ['PROJ-5', 'you', 'Bạn làm'],
    ]);
    expect(overview.timeline.map((item) => [item.kind, item.title])).toEqual([
      ['deadline', 'Hạn chót: PROJ-1 Việc PROJ-1'],
    ]);
    expect(overview.attention.map((item) => item.title)).toEqual(['PROJ-1 ưu tiên cao, chưa chạy agent']);
  });

  it('keeps a quick note in the logs inbox and lists it under the to-dos', async () => {
    const { app } = await start();
    const response = await app.server.inject({
      method: 'POST',
      url: '/api/overview/todos',
      payload: { text: 'Ý tưởng: cache leaderboard bằng Redis' },
    });
    expect(response.statusCode).toBe(200);
    expect((response.json() as Overview).todos).toEqual([
      {
        text: 'Ý tưởng: cache leaderboard bằng Redis',
        tag: 'Ghi chú nhanh · lưu vào logs/inbox/',
        done: false,
        hot: false,
      },
    ]);
    expect(app.logs.overview().inbox[0]).toMatch(/^note_cache-leaderboard-bang-redis_\d{8}\.md$/);
  });

  it('rejects an empty to-do and keeps anything else as a personal task', async () => {
    const { app } = await start();
    const post = (text: string) =>
      app.server.inject({ method: 'POST', url: '/api/overview/todos', payload: { text } });
    expect((await post('   ')).statusCode).toBe(400);
    const plain = await post('Gửi báo cáo tuần');
    expect(plain.statusCode).toBe(200);
    expect((plain.json() as Overview).todos).toEqual([
      { text: 'Gửi báo cáo tuần', tag: 'Việc cá nhân · việc đơn', done: false, hot: false },
    ]);
    expect(app.tasks.listTasks().map((task) => task.title)).toEqual(['Gửi báo cáo tuần']);
  });

  it('removes an attention item for good when the user closes it', async () => {
    const home = temp.create();
    const { app } = await start({ home });
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    app.jira.replace(
      [issue('PROJ-1', { priority: 'Cao', due: iso }), issue('PROJ-2', { priority: 'Cao', due: iso })],
      today,
    );

    const before = (await getOverview(app)).attention;
    expect(before.map((item) => item.id)).toEqual([`jira:PROJ-1:${iso}`, `jira:PROJ-2:${iso}`]);

    const events: string[] = [];
    app.bus.subscribe((event) => events.push(event.type));
    const dismissed = await app.server.inject({
      method: 'POST',
      url: '/api/overview/attention/dismiss',
      payload: { id: `jira:PROJ-1:${iso}` },
    });
    expect(dismissed.statusCode).toBe(200);
    expect((dismissed.json() as Overview).attention.map((item) => item.title)).toEqual([
      'PROJ-2 ưu tiên cao, chưa chạy agent',
    ]);
    expect(events).toContain('overview.changed');

    // Still gone after a restart.
    await app.server.close();
    const again = await start({ home });
    again.app.jira.replace(
      [issue('PROJ-1', { priority: 'Cao', due: iso }), issue('PROJ-2', { priority: 'Cao', due: iso })],
      today,
    );
    expect((await getOverview(again.app)).attention.map((item) => item.id)).toEqual([`jira:PROJ-2:${iso}`]);
  });

  it('refuses to remove an attention item that is not on the list', async () => {
    const { app } = await start();
    const post = (payload: Record<string, string>) =>
      app.server.inject({ method: 'POST', url: '/api/overview/attention/dismiss', payload });
    const unknown = await post({ id: 'jira:PROJ-9:2026-11-30' });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json().error.message).toBe('Mục này không còn trong danh sách');
    expect((await post({ id: '' })).statusCode).toBe(400);
    expect((await post({})).statusCode).toBe(400);
  });

  it('tells the screen to reload when a module announces a change', async () => {
    const { app } = await start();
    const events: string[] = [];
    app.bus.subscribe((event) => events.push(event.type));
    app.prs.replace([]);
    app.settings.update({ on: { nDue: true } });
    expect(events.filter((type) => type === 'overview.changed')).toHaveLength(1);
  });
});

describe('assistant', () => {
  const dispatchAnswer = (startAt: string | null) => ({
    output: {
      reply: 'Mình đề xuất như sau.',
      dispatch: {
        ticket: 'PROJ-150',
        repo: 'gameboard-api',
        branch: 'feature/PROJ-150-rate-limit',
        startAt,
        note: 'sau Sprint Review',
        steps: ['Thêm middleware', 'Viết test'],
      },
    },
  });

  it('records the question at once and fills in the answer when Claude is done', async () => {
    const { app, llm } = await start();
    llm.register('assistant.chat', () => ({
      output: { reply: 'Team chốt Redis vì độ trễ thấp.', dispatch: null },
    }));

    const { done } = app.assistant.ask('Tuần trước team chốt dùng Redis vì sao?');
    expect(app.assistant.messages().map((message) => [message.role, message.pending])).toEqual([
      ['user', false],
      ['assistant', true],
    ]);
    await done;
    expect(app.assistant.messages()[1]).toMatchObject({
      text: 'Team chốt Redis vì độ trễ thấp.',
      pending: false,
    });

    const request = llm.requests[0];
    expect(request?.task).toBe('assistant.chat');
    expect(request?.prompt).toContain('<context>');
    expect(request?.prompt).toContain('Tuần trước team chốt dùng Redis vì sao?');
    expect(request?.tools).toEqual(['Read', 'Glob', 'Grep']);
    expect(app.ownRuns.list()[0]).toMatchObject({ kind: 'assist', agent: 'assistant', status: 'done' });
  });

  it('answers with the reason when the assistant is switched off or Claude fails', async () => {
    const { app } = await start();
    app.settings.update({ on: { assistant: false } });
    await app.assistant.ask('Xin chào').done;
    expect(app.assistant.messages()[1]?.text).toContain('Agent Assistant đang tắt');
  });

  it('starts a confirmed session in the repository, passing the plan as the prompt', async () => {
    const workspace = temp.create();
    mkdirSync(path.join(workspace, 'gameboard-api', '.git'), { recursive: true });
    const { app, llm, launcher } = await start();
    await app.server.inject({
      method: 'POST',
      url: '/api/storage/change-folder',
      payload: { target: 'workspace', folder: workspace },
    });
    llm.register('assistant.chat', () => dispatchAnswer(null));
    await app.assistant.ask('Giao PROJ-150 cho một agent mới').done;
    const proposal = app.assistant.messages()[1];
    expect(proposal?.dispatch?.state).toBe('proposed');

    const confirm = await app.server.inject({
      method: 'POST',
      url: `/api/assistant/dispatch/${proposal?.id}/confirm`,
    });
    expect(confirm.statusCode).toBe(200);
    expect(launcher.launch).toHaveBeenCalledWith(
      path.join(workspace, 'gameboard-api'),
      'Làm ticket PROJ-150 trên branch feature/PROJ-150-rate-limit.\nCác bước:\n1. Thêm middleware\n2. Viết test',
    );
    const messages = app.assistant.messages();
    expect(messages[1]?.dispatch?.state).toBe('started');
    expect(messages.at(-1)?.text).toBe('Đã mở session Claude Code cho PROJ-150 trên repo gameboard-api.');

    // A decision can only be taken once.
    const again = await app.server.inject({
      method: 'POST',
      url: `/api/assistant/dispatch/${proposal?.id}/confirm`,
    });
    expect(again.statusCode).toBe(400);
  });

  it('says so instead of starting a session when the repository is unknown', async () => {
    const { app, llm, launcher } = await start();
    llm.register('assistant.chat', () => dispatchAnswer(null));
    await app.assistant.ask('Giao PROJ-150').done;
    await app.assistant.confirmDispatch(app.assistant.messages()[1]?.id ?? '');
    expect(launcher.launch).not.toHaveBeenCalled();
    expect(app.assistant.messages().at(-1)?.text).toContain('Không tìm thấy repo gameboard-api');
  });

  it('withdraws a proposal when the user wants to change the plan', async () => {
    const { app, llm, launcher } = await start();
    llm.register('assistant.chat', () => dispatchAnswer('23:59'));
    await app.assistant.ask('Giao PROJ-150').done;
    const id = app.assistant.messages()[1]?.id ?? '';

    expect(
      (await app.server.inject({ method: 'POST', url: `/api/assistant/dispatch/${id}/cancel` })).statusCode,
    ).toBe(200);
    expect(app.assistant.messages()[1]?.dispatch?.state).toBe('cancelled');
    await app.assistant.launchDue();
    expect(launcher.launch).not.toHaveBeenCalled();
  });

  it('rejects malformed requests', async () => {
    const { app } = await start();
    const post = (url: string, payload?: object) => app.server.inject({ method: 'POST', url, payload });
    expect((await post('/api/assistant/ask', { text: '' })).statusCode).toBe(400);
    expect((await post('/api/assistant/ask', { text: 'x'.repeat(4001) })).statusCode).toBe(400);
    expect((await post('/api/assistant/dispatch/not-a-uuid/confirm')).statusCode).toBe(400);
  });
});

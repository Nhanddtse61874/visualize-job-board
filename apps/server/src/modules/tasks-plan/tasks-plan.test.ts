import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  FRAME_EMPTY_TEXT,
  PLAN_IMPORT_MAX_CHARS,
  PLAN_IMPORT_TOO_LARGE,
  frameLines,
  formatDayMonth,
  planMarkdown,
  toIsoDate,
  type AgentRunsOverview,
  type ProposalDraft,
  type ServerEvent,
  type Task,
  type TasksBoard,
  type TasksCreated,
} from '@dev-cockpit/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../../app.js';
import { DemoLlmClient } from '../../llm/demo-llm.client.js';
import { LlmError } from '../../llm/llm-client.js';
import { makeTempHome } from '../../test/temp-home.js';
import { PROPOSE_TASK, demoPlannerAnswer, parsePlannerPrompt } from './planner.js';
import { IMPORT_EMPTY, IMPORT_SAME } from './plan-import.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { demo?: boolean; home?: string; llm?: DemoLlmClient } = {}) {
  const llm = options.llm ?? new DemoLlmClient();
  if (!options.llm) llm.register(PROPOSE_TASK, demoPlannerAnswer);
  const home = options.home ?? temp.create();
  const app = await createApp({
    config: { port: 4000, home, demo: options.demo ?? false },
    system: { openTerminal: async () => undefined },
    llm: options.demo ? undefined : llm,
  });
  apps.push(app);

  async function call<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    url: string,
    payload?: unknown,
  ) {
    const response = await app.server.inject({ method, url, payload: payload as object | undefined });
    return { status: response.statusCode, body: response.json() as T };
  }
  const board = async (): Promise<TasksBoard> => (await call<TasksBoard>('GET', '/api/tasks')).body;
  const task = async (id: string): Promise<Task> => {
    const found = (await board()).groups.flatMap((group) => group.tasks).find((item) => item.id === id);
    if (!found) throw new Error(`no task ${id}`);
    return found;
  };
  /** A group with one task that has a Problem-driven plan. */
  async function withPlan(title = 'Giảm thời gian vào lobby'): Promise<string> {
    const group = await call<TasksCreated>('POST', '/api/task-groups', { name: 'Mission', kind: 'Mission' });
    const created = await call<TasksCreated>('POST', `/api/task-groups/${group.body.id}/tasks`, { title });
    await call('POST', `/api/tasks/${created.body.id}/plan`, { template: 'problem' });
    return created.body.id;
  }
  return { app, llm, home, call, board, task, withPlan };
}

afterEach(async () => {
  for (const app of apps.splice(0)) {
    await app.tasks.idle();
    await app.server.close();
  }
  temp.cleanup();
});

const today = toIsoDate(new Date());
const compactToday = today.replaceAll('-', '');
const planFile = (home: string, name: string) => path.join(home, 'logs', 'plan', name);
const draftOf = (task: Task): ProposalDraft & { id: string } => {
  const proposal = task.plan?.proposal;
  if (!proposal) throw new Error('no proposal');
  return { id: proposal.id, rows: proposal.rows, includePhase: proposal.includePhase };
};

describe('groups, tasks and "việc đơn"', () => {
  it('creates groups with the colours of the design in turn and adds tasks to them', async () => {
    const { call, board } = await start();
    const first = await call<TasksCreated>('POST', '/api/task-groups', {
      name: '  Phòng Kỹ thuật ',
      kind: 'Department',
    });
    await call('POST', '/api/task-groups', { name: 'Mission Q1', kind: 'Mission' });
    const created = await call<TasksCreated>('POST', `/api/task-groups/${first.body.id}/tasks`, {
      title: 'Viết báo cáo',
    });

    const groups = (await board()).groups;
    expect(groups.map((group) => [group.name, group.kind, group.color])).toEqual([
      ['Phòng Kỹ thuật', 'Department', '#F2B33D'],
      ['Mission Q1', 'Mission', '#FF8F8F'],
    ]);
    expect(groups[0]?.tasks).toMatchObject([
      { id: created.body.id, title: 'Viết báo cáo', due: null, st: 'todo', note: '', checks: [], plan: null },
    ]);
  });

  it('keeps status, note and checklist of a task without plan', async () => {
    const { call, task } = await start();
    const group = await call<TasksCreated>('POST', '/api/task-groups', { name: 'G', kind: 'Khác' });
    const id = (await call<TasksCreated>('POST', `/api/task-groups/${group.body.id}/tasks`, { title: 'T' }))
      .body.id;

    await call('PATCH', `/api/tasks/${id}`, { status: 'active', note: 'Ghi chú nhanh' });
    await call('POST', `/api/tasks/${id}/checks`, { text: 'Chốt ngày freeze code' });
    await call('POST', `/api/tasks/${id}/checks`, { text: 'Viết kế hoạch rollback' });
    const checkId = (await task(id)).checks[0]?.id;
    await call('PATCH', `/api/tasks/${id}/checks/${checkId}`, { done: true });

    expect(await task(id)).toMatchObject({
      st: 'active',
      note: 'Ghi chú nhanh',
      checks: [
        { text: 'Chốt ngày freeze code', done: true },
        { text: 'Viết kế hoạch rollback', done: false },
      ],
    });
  });

  it('publishes the whole board after a change', async () => {
    const { app, call } = await start();
    const events: ServerEvent[] = [];
    app.bus.subscribe((event) => events.push(event));
    const created = await call<TasksCreated>('POST', '/api/task-groups', { name: 'G', kind: 'Khác' });
    const event = events.find((candidate) => candidate.type === 'tasks.changed');
    expect(event?.payload).toEqual(created.body.board);
  });

  it('rejects invalid bodies and unknown ids', async () => {
    const { call } = await start();
    expect((await call('POST', '/api/task-groups', { name: '   ', kind: 'Mission' })).status).toBe(400);
    expect((await call('POST', '/api/task-groups', { name: 'G', kind: 'Team' })).status).toBe(400);
    expect((await call('POST', '/api/task-groups/nope/tasks', { title: 'T' })).status).toBe(404);
    expect((await call('PATCH', '/api/tasks/nope', { note: 'x' })).status).toBe(404);
    expect((await call('PATCH', '/api/tasks/nope', { status: 'later' })).status).toBe(400);
    expect((await call('POST', '/api/tasks/nope/plan', { template: 'smart' })).status).toBe(400);
  });
});

describe('plan', () => {
  it('creates a plan from a template and writes it into the plan logs folder', async () => {
    const { call, task, home } = await start();
    const group = await call<TasksCreated>('POST', '/api/task-groups', {
      name: 'Mission v2',
      kind: 'Mission',
    });
    const id = (
      await call<TasksCreated>('POST', `/api/task-groups/${group.body.id}/tasks`, {
        title: 'Giảm thời gian vào lobby',
      })
    ).body.id;

    await call('POST', `/api/tasks/${id}/plan`, { template: 'purpose' });

    const created = await task(id);
    const file = `plan_giam-thoi-gian-vao-lobby_${compactToday}.md`;
    expect(created.st).toBe('active');
    expect(created.plan).toMatchObject({
      template: 'purpose',
      cycle: 1,
      phase: 'P',
      version: 1,
      session: 'Giảm thời gian vào lobby · Planner',
      file,
      fields: {},
      logs: [],
      proposal: null,
      updating: false,
    });
    expect(created.plan?.pdca.P).toMatchObject([
      { text: 'Viết rõ mục đích và kết quả mong muốn', st: 'active', isNew: true },
      { text: 'Liệt kê việc cần làm trong tuần này', st: 'todo', isNew: true },
    ]);
    expect(created.plan?.history).toMatchObject([
      { version: 1, who: 'Planner · bạn duyệt', label: 'Khởi tạo plan Purpose-driven', canUndo: false },
    ]);
    const markdown = readFileSync(planFile(home, file), 'utf8');
    expect(markdown).toContain('# Giảm thời gian vào lobby');
    expect(markdown).toContain(
      '> Group: Mission v2 · Template: Purpose-driven + PDCA · Chu kỳ 1 · Pha: Plan · Hạn: — · Phiên bản v1',
    );
    expect(markdown).toContain('- [ ] Viết rõ mục đích và kết quả mong muốn _(đang làm)_');

    expect((await call('POST', `/api/tasks/${id}/plan`, { template: 'problem' })).status).toBe(400);
  });

  it('gives two tasks with the same title different plan files', async () => {
    const { withPlan, task } = await start();
    const first = await withPlan('Cùng tên');
    const second = await withPlan('Cùng tên');
    expect((await task(first)).plan?.file).toBe(`plan_cung-ten_${compactToday}.md`);
    expect((await task(second)).plan?.file).toBe(`plan_cung-ten-2_${compactToday}.md`);
  });

  it('records a version for every PDCA change, with the labels of the design', async () => {
    const { call, task, withPlan, home } = await start();
    const id = await withPlan();
    const first = (await task(id)).plan?.pdca.P[0];

    await call('POST', `/api/tasks/${id}/plan/items/${first?.id}/cycle`);
    await call('PATCH', `/api/tasks/${id}/plan/items/${first?.id}`, { text: 'Đo p50 hiện tại' });
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'C', text: 'p50: 2,8s' });
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'D', text: 'Viết endpoint bootstrap' });
    const second = (await task(id)).plan?.pdca.P[1];
    await call('DELETE', `/api/tasks/${id}/plan/items/${second?.id}`);

    const plan = (await task(id)).plan;
    expect(plan?.version).toBe(6);
    expect(plan?.history.map((entry) => [entry.version, entry.who, entry.label])).toEqual([
      [6, 'Bạn', 'Xóa mục Plan: Liệt kê việc cần làm trong tuần này'],
      [5, 'Bạn', 'Thêm mục Do: Viết endpoint bootstrap'],
      [4, 'Bạn', 'Thêm mục Check: p50: 2,8s'],
      [3, 'Bạn', 'Sửa mục: Đo p50 hiện tại'],
      [2, 'Bạn', 'Đổi trạng thái (Plan): Mô tả vấn đề bằng số liệu hiện tại → xong'],
      [1, 'Planner · bạn duyệt', 'Khởi tạo plan Problem-driven'],
    ]);
    expect(plan?.history.map((entry) => entry.canUndo)).toEqual([true, false, false, false, false, false]);
    expect(plan?.pdca).toMatchObject({
      P: [{ text: 'Đo p50 hiện tại', st: 'done' }],
      D: [{ text: 'Viết endpoint bootstrap', st: 'todo', isNew: false }],
      C: [{ text: 'p50: 2,8s', st: 'done' }],
      A: [],
    });
    expect(readFileSync(planFile(home, plan?.file ?? ''), 'utf8')).toContain('Phiên bản v6');
  });

  it('undoes the newest version once and marks it as undone', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'D', text: 'Viết endpoint bootstrap' });

    await call('POST', `/api/tasks/${id}/plan/undo`);

    const plan = (await task(id)).plan;
    expect(plan?.pdca.D).toEqual([]);
    expect(plan?.version).toBe(3);
    expect(plan?.history.slice(0, 2)).toMatchObject([
      { version: 3, who: 'Bạn', label: 'Hoàn tác v2', canUndo: false },
      { version: 2, label: 'Thêm mục Do: Viết endpoint bootstrap (đã hoàn tác)', canUndo: false },
    ]);

    // Nothing left to undo: the request changes nothing.
    await call('POST', `/api/tasks/${id}/plan/undo`);
    expect((await task(id)).plan?.version).toBe(3);
  });

  it('keeps plans, history and logs across a restart', async () => {
    const home = temp.create();
    const first = await start({ home });
    const id = await first.withPlan();
    await first.call('POST', `/api/tasks/${id}/plan/items`, { phase: 'A', text: 'Chuẩn hóa endpoint' });
    await first.app.server.close();
    apps.splice(0);

    const second = await start({ home });
    const plan = (await second.task(id)).plan;
    expect(plan?.version).toBe(2);
    expect(plan?.pdca.A).toMatchObject([{ text: 'Chuẩn hóa endpoint', st: 'todo' }]);
    expect(plan?.history).toHaveLength(2);
  });

  it('does not write the plan file when automatic plan logs are off', async () => {
    const { app, withPlan, task, home } = await start();
    app.settings.update({ logs: { plan: { auto: false } } });
    const id = await withPlan();
    const file = (await task(id)).plan?.file ?? '';
    expect(file).toBe(`plan_giam-thoi-gian-vao-lobby_${compactToday}.md`);
    expect(existsSync(planFile(home, file))).toBe(false);
  });
});

describe('daily log and the Planner proposal', () => {
  const LOG = 'Xong phần liệt kê việc trong tuần, p50 còn 1,1s';

  it('saves the log, answers at once and publishes the proposal when the Planner is done', async () => {
    const { app, call, task, withPlan, llm } = await start();
    const id = await withPlan();
    const events: TasksBoard[] = [];
    app.bus.subscribe((event) => {
      if (event.type === 'tasks.changed') events.push(event.payload);
    });

    const answer = await call<TasksBoard>('POST', `/api/tasks/${id}/logs`, { text: LOG });
    const pending = answer.body.groups[0]?.tasks[0]?.plan;
    expect(pending).toMatchObject({ updating: true, proposal: null, logs: [] });

    await app.tasks.idle();
    const plan = (await task(id)).plan;
    expect(plan?.updating).toBe(false);
    expect(plan?.logs).toEqual([]);
    expect(plan?.proposal).toMatchObject({
      base: 1,
      logText: LOG,
      phaseTo: 'D',
      includePhase: true,
      newCycle: false,
      session: 'Planner',
    });
    expect(plan?.proposal?.rows.map((row) => [row.kind, row.phase, row.text, row.include])).toEqual([
      ['done', 'P', 'Đánh dấu xong (Plan): Liệt kê việc cần làm trong tuần này', true],
      ['add', 'D', LOG, true],
      ['add', 'C', 'Ghi nhận số liệu: 1,1s', true],
      ['add', 'A', 'Đo lại sau 2 ngày để xác nhận kết quả ổn định', true],
    ]);
    expect(events.at(-1)?.groups[0]?.tasks[0]?.plan?.proposal?.logText).toBe(LOG);
    expect(events.map((board) => board.rev)).toEqual([...events.map((board) => board.rev)].sort());

    const request = llm.requests[0];
    expect(request).toMatchObject({ task: 'planner.propose', model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(request?.tools).toBeUndefined();
    expect(parsePlannerPrompt(request?.prompt ?? '')).toMatchObject({
      task: 'Giảm thời gian vào lobby',
      template: 'problem',
      phase: 'P',
      version: 1,
      log: { date: today, text: LOG },
    });
    expect(app.ownRuns.list()[0]).toMatchObject({
      agent: 'planner',
      kind: 'plan',
      job: 'Giảm thời gian vào lobby',
      title: `Giảm thời gian vào lobby · đề xuất từ nhật ký ${formatDayMonth(today)}`,
      // The proposal waits for the user's approval, and so does the run.
      status: 'waiting',
      end: 'Chờ bạn duyệt',
    });
  });

  it('applies the ticked rows as one version, files the plan and describes the Planner run', async () => {
    const { app, call, task, withPlan, home } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();

    const draft = draftOf(await task(id));
    draft.rows[2] = { ...draft.rows[2]!, include: false };
    draft.rows[3] = { ...draft.rows[3]!, text: 'Đo lại sau 3 ngày', phase: 'P' };
    draft.rows.push({
      rid: 'mine',
      kind: 'add',
      phase: 'C',
      text: 'p95: 5,1s → 2,6s',
      include: true,
      refId: null,
      value: null,
    });
    draft.rows.push({
      rid: 'blank',
      kind: 'add',
      phase: 'A',
      text: '  ',
      include: true,
      refId: null,
      value: null,
    });
    const applied = await call('POST', `/api/tasks/${id}/proposal/apply`, draft);
    expect(applied.status).toBe(200);

    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ version: 2, phase: 'D', proposal: null });
    expect(plan?.pdca).toMatchObject({
      P: [
        { text: 'Mô tả vấn đề bằng số liệu hiện tại', st: 'active', isNew: false },
        { text: 'Liệt kê việc cần làm trong tuần này', st: 'done', isNew: true },
        { text: 'Đo lại sau 3 ngày', st: 'todo', isNew: true },
      ],
      D: [{ text: LOG, st: 'done', isNew: true }],
      C: [{ text: 'p95: 5,1s → 2,6s', st: 'done', isNew: true }],
      A: [],
    });
    expect(plan?.history[0]).toMatchObject({
      version: 2,
      who: 'Planner · bạn duyệt',
      label: `Áp dụng 5 thay đổi từ nhật ký ${formatDayMonth(today)}`,
      canUndo: true,
    });
    expect(plan?.logs).toMatchObject([
      {
        date: today,
        text: LOG,
        by: 'PLANNER · BẠN ĐÃ DUYỆT',
        changes: [
          '✓ Đánh dấu xong (Plan): Liệt kê việc cần làm trong tuần này',
          `+ Do: ${LOG}`,
          '+ Plan: Đo lại sau 3 ngày',
          '+ Check: p95: 5,1s → 2,6s',
          '→ Chuyển pha sang Do',
        ],
      },
    ]);

    const file = `plan_giam-thoi-gian-vao-lobby_${compactToday}.md`;
    const markdown = readFileSync(planFile(home, file), 'utf8');
    expect(markdown).toContain(`- **${formatDayMonth(today)}** · ${LOG}`);
    expect(markdown).toContain('  - → Chuyển pha sang Do');
    expect(app.ownRuns.list()[0]).toMatchObject({
      outputs: [`${file} (v2)`],
      end: 'Bạn đã duyệt · plan v2',
    });

    // Undo restores the plan; the daily log stays.
    await call('POST', `/api/tasks/${id}/plan/undo`);
    const undone = (await task(id)).plan;
    expect(undone).toMatchObject({ version: 3, phase: 'P' });
    expect(undone?.pdca.D).toEqual([]);
    expect(undone?.logs).toHaveLength(1);
  });

  it('keeps the Planner run waiting while its proposal waits, and settles it when the proposal goes', async () => {
    const { app, call, task, withPlan } = await start();
    const runs = () => app.ownRuns.list().map((run) => [run.status, run.end]);
    // What Agent & phase hears over the realtime channel: no separate rebuild on a task change is needed.
    const heard: AgentRunsOverview[] = [];
    app.bus.subscribe((event) => {
      if (event.type === 'agent-runs.changed') heard.push(event.payload);
    });
    const planRun = () => heard.at(-1)?.runs.find((run) => run.type === 'Plan')?.phases[0];

    // Waiting for the user's approval while the proposal is there.
    const first = await withPlan();
    await call('POST', `/api/tasks/${first}/logs`, { text: LOG });
    await app.tasks.idle();
    expect(runs()).toEqual([['waiting', 'Chờ bạn duyệt']]);
    expect(planRun()?.st).toBe('waiting');

    // "Bỏ đề xuất": done, and says so.
    await call('DELETE', `/api/tasks/${first}/proposal`);
    expect(runs()).toEqual([['done', 'Bạn đã bỏ đề xuất']]);
    expect(heard.at(-1)?.runs.find((run) => run.type === 'Plan')).toMatchObject({
      end: 'Bạn đã bỏ đề xuất',
      phases: [{ st: 'done' }],
    });

    // "Làm mới đề xuất": the old run is done and says it was replaced, the new one waits.
    await call('POST', `/api/tasks/${first}/logs`, { text: `${LOG} (2)` });
    await app.tasks.idle();
    await call('POST', `/api/tasks/${first}/proposal/refresh`);
    await app.tasks.idle();
    expect(runs()).toEqual([
      ['waiting', 'Chờ bạn duyệt'],
      ['done', 'Đề xuất đã được thay'],
      ['done', 'Bạn đã bỏ đề xuất'],
    ]);

    // A new daily log replaces the proposal: the run of the old one is done and says so.
    await call('POST', `/api/tasks/${first}/logs`, { text: `${LOG} (3)` });
    await app.tasks.idle();
    expect(runs()).toEqual([
      ['waiting', 'Chờ bạn duyệt'],
      ['done', 'Đề xuất đã được thay'],
      ['done', 'Đề xuất đã được thay'],
      ['done', 'Bạn đã bỏ đề xuất'],
    ]);

    // "Mở chu kỳ mới" replaces the proposal too.
    await call('POST', `/api/tasks/${first}/plan/cycle-proposal`);
    expect(runs()[0]).toEqual(['done', 'Đề xuất đã được thay']);

    // Applying a Planner proposal finishes its run with the outcome.
    await call('POST', `/api/tasks/${first}/logs`, { text: `${LOG} (4)` });
    await app.tasks.idle();
    expect(runs()[0]).toEqual(['waiting', 'Chờ bạn duyệt']);
    await call('POST', `/api/tasks/${first}/proposal/apply`, draftOf(await task(first)));
    expect(app.ownRuns.list()[0]).toMatchObject({
      status: 'done',
      end: 'Bạn đã duyệt · plan v2',
    });
    expect(app.ownRuns.waiting('plan')).toEqual([]);
  });

  it('puts the run of a proposal that was already open back to waiting at startup, once', async () => {
    const home = temp.create();
    const first = await start({ home });
    const id = await first.withPlan();
    await first.call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await first.app.tasks.idle();
    // The database of before runs could wait: the run is done, the proposal is open.
    first.app.db.get().prepare("UPDATE own_runs SET status = 'done', end_text = NULL").run();
    await first.app.server.close();
    apps.splice(0);

    const second = await start({ home });
    const runs = () => second.app.ownRuns.list().map((run) => [run.status, run.end]);
    expect(runs()).toEqual([['waiting', 'Chờ bạn duyệt']]);
    // Once is enough: another start changes nothing.
    second.app.tasks.restoreWaitingRuns();
    expect(runs()).toEqual([['waiting', 'Chờ bạn duyệt']]);

    // Dropping the proposal now settles it like any other.
    await second.call('DELETE', `/api/tasks/${id}/proposal`);
    expect(runs()).toEqual([['done', 'Bạn đã bỏ đề xuất']]);
    await second.app.server.close();
    apps.splice(0);
    // A run without an open proposal is left alone.
    const third = await start({ home });
    expect(third.app.ownRuns.list().map((run) => run.status)).toEqual(['done']);
  });

  it('marks a proposal stale when the plan moved on, and refreshes it', async () => {
    const { app, call, task, withPlan, llm } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'P', text: 'Kiểm tra danh sách trong tuần' });

    const stale = (await task(id)).plan;
    expect(stale?.version).toBe(2);
    expect(stale?.proposal?.base).toBe(1);

    const refreshing = await call<TasksBoard>('POST', `/api/tasks/${id}/proposal/refresh`);
    expect(refreshing.body.groups[0]?.tasks[0]?.plan).toMatchObject({ updating: true, proposal: null });
    await app.tasks.idle();

    const fresh = (await task(id)).plan;
    expect(fresh?.proposal?.base).toBe(2);
    expect(fresh?.proposal?.logText).toBe(LOG);
    expect(fresh?.proposal?.rows.filter((row) => row.kind === 'done').map((row) => row.text)).toEqual([
      'Đánh dấu xong (Plan): Liệt kê việc cần làm trong tuần này',
      'Đánh dấu xong (Plan): Kiểm tra danh sách trong tuần',
    ]);
    expect(llm.requests).toHaveLength(2);
  });

  it('stores edits to a proposal and drops it on "Bỏ đề xuất", keeping the log', async () => {
    const { app, call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();

    const draft = draftOf(await task(id));
    draft.rows = draft.rows.slice(1);
    draft.includePhase = false;
    await call('PUT', `/api/tasks/${id}/proposal`, draft);
    const edited = (await task(id)).plan?.proposal;
    expect(edited?.rows).toHaveLength(3);
    expect(edited?.includePhase).toBe(false);

    await call('DELETE', `/api/tasks/${id}/proposal`);
    const plan = (await task(id)).plan;
    expect(plan?.proposal).toBeNull();
    expect(plan?.version).toBe(1);
    expect(plan?.logs).toEqual([{ id: expect.any(String), date: today, text: LOG, by: null, changes: [] }]);
    expect((await call('DELETE', `/api/tasks/${id}/proposal`)).status).toBe(404);
  });

  it('still saves the log when the Planner is switched off', async () => {
    const { app, call, task, withPlan, llm } = await start();
    const id = await withPlan();
    app.settings.update({ on: { planner: false } });

    const answer = await call<TasksBoard>('POST', `/api/tasks/${id}/logs`, { text: LOG });
    expect(answer.status).toBe(200);
    await app.tasks.idle();

    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ updating: false, proposal: null });
    expect(plan?.logs).toMatchObject([{ text: LOG, by: null, changes: [] }]);
    expect(llm.requests).toHaveLength(0);
    expect(app.ownRuns.list()).toEqual([]);
  });

  it('still saves the log when the Planner fails, and records the failed run', async () => {
    const llm = new DemoLlmClient();
    llm.register(PROPOSE_TASK, () => {
      throw new LlmError('Claude không phản hồi');
    });
    const { app, call, task, withPlan } = await start({ llm });
    const id = await withPlan();

    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();

    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ updating: false, proposal: null });
    expect(plan?.logs).toMatchObject([{ text: LOG, by: null }]);
    expect(app.ownRuns.list()[0]).toMatchObject({ status: 'failed', error: 'Claude không phản hồi' });
  });

  it('turns frame content from the Planner into rows that fill the empty sections', async () => {
    const llm = new DemoLlmClient();
    llm.register(PROPOSE_TASK, () => ({
      output: {
        done: ['unknown-id'],
        add: [{ phase: 'D', text: ' ' }],
        phaseTo: 'P',
        frame: [
          { field: 'problem', text: 'Vào lobby mất 2,8s' },
          { field: 'causes', text: 'Tải cả lịch sử ván\n6 request tuần tự' },
          { field: 'nope', text: 'x' },
        ],
      },
    }));
    const { app, call, task, withPlan } = await start({ llm });
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();

    const proposal = (await task(id)).plan?.proposal;
    expect(proposal?.phaseTo).toBeNull();
    expect(proposal?.rows.map((row) => [row.kind, row.refId, row.text])).toEqual([
      ['frame', 'problem', 'Vấn đề: Vào lobby mất 2,8s'],
      ['frame', 'causes', 'Nguyên nhân gốc: Tải cả lịch sử ván; 6 request tuần tự'],
    ]);

    await call('POST', `/api/tasks/${id}/proposal/apply`, draftOf(await task(id)));
    const plan = (await task(id)).plan;
    expect(plan?.fields).toEqual({
      problem: 'Vào lobby mất 2,8s',
      causes: ['Tải cả lịch sử ván', '6 request tuần tự'],
    });
    expect(plan?.logs[0]?.changes).toEqual([
      '~ Vấn đề: Vào lobby mất 2,8s',
      '~ Nguyên nhân gốc: Tải cả lịch sử ván; 6 request tuần tự',
    ]);

    await call('POST', `/api/tasks/${id}/plan/undo`);
    expect((await task(id)).plan?.fields).toEqual({});
  });

  it('keeps one idea per line in frame sections and one line per Planner item', async () => {
    const llm = new DemoLlmClient();
    llm.register(PROPOSE_TASK, () => ({
      output: {
        done: [],
        add: [{ phase: 'D', text: 'Bật cache\nđo lại build' }],
        phaseTo: null,
        frame: [
          { field: 'current', text: '- p50 2,8s\n- p95 5,1s' },
          { field: 'causes', text: '1. Tải cả lịch sử ván\n2. 6 request tuần tự' },
        ],
      },
    }));
    const { app, call, task, withPlan } = await start({ llm });
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();

    const proposal = (await task(id)).plan?.proposal;
    expect(proposal?.rows.map((row) => row.text)).toEqual([
      'Hiện trạng (số liệu): p50 2,8s; p95 5,1s',
      'Nguyên nhân gốc: Tải cả lịch sử ván; 6 request tuần tự',
      'Bật cache; đo lại build',
    ]);

    await call('POST', `/api/tasks/${id}/proposal/apply`, draftOf(await task(id)));
    expect((await task(id)).plan?.fields).toEqual({
      current: 'p50 2,8s\np95 5,1s',
      causes: ['Tải cả lịch sử ván', '6 request tuần tự'],
    });
  });

  it('rejects a log for a task without plan and an empty log', async () => {
    const { call, withPlan } = await start();
    const group = await call<TasksCreated>('POST', '/api/task-groups', { name: 'G', kind: 'Khác' });
    const plain = (
      await call<TasksCreated>('POST', `/api/task-groups/${group.body.id}/tasks`, { title: 'T' })
    ).body.id;
    expect((await call('POST', `/api/tasks/${plain}/logs`, { text: 'x' })).status).toBe(400);
    const id = await withPlan();
    expect((await call('POST', `/api/tasks/${id}/logs`, { text: '   ' })).status).toBe(400);
  });
});

describe('"Mở chu kỳ mới"', () => {
  it('proposes the open Act items as the Plan of the next cycle and applies them', async () => {
    const { call, task, withPlan, llm } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'A', text: 'Chu kỳ 2: thử prefetch' });
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'A', text: 'Chuẩn hóa endpoint' });

    await call('POST', `/api/tasks/${id}/plan/cycle-proposal`);
    const proposal = (await task(id)).plan?.proposal;
    expect(proposal).toMatchObject({
      base: 3,
      logText: '',
      phaseTo: 'P',
      newCycle: true,
      session: 'Planner',
    });
    expect(proposal?.rows.map((row) => [row.kind, row.phase, row.text])).toEqual([
      ['add', 'P', 'thử prefetch'],
      ['add', 'P', 'Chuẩn hóa endpoint'],
    ]);

    // The plan moves on; refreshing a new-cycle proposal only re-bases it.
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'D', text: 'Việc khác' });
    await call('POST', `/api/tasks/${id}/proposal/refresh`);
    expect((await task(id)).plan?.proposal).toMatchObject({ base: 4, newCycle: true });

    await call('POST', `/api/tasks/${id}/proposal/apply`, draftOf(await task(id)));
    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ cycle: 2, phase: 'P', version: 5, proposal: null, logs: [] });
    expect(plan?.pdca).toMatchObject({
      P: [
        { text: 'thử prefetch', st: 'todo', isNew: true },
        { text: 'Chuẩn hóa endpoint', st: 'todo', isNew: true },
      ],
      D: [],
      C: [],
      A: [],
    });
    expect(plan?.history[0]).toMatchObject({ who: 'Planner · bạn duyệt', label: 'Mở chu kỳ 2 (2 mục Plan)' });
    expect(llm.requests).toHaveLength(0);
  });

  it('offers one empty row when no Act item is open', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/cycle-proposal`);
    expect((await task(id)).plan?.proposal?.rows).toMatchObject([{ kind: 'add', phase: 'P', text: '' }]);
  });
});

describe('demo mode', () => {
  it('is seeded with the groups, tasks, plans, logs and history of the design', async () => {
    const { board, app } = await start({ demo: true });
    const groups = (await board()).groups;
    expect(
      groups.map((group) => [group.id, group.name, group.kind, group.color, group.tasks.length]),
    ).toEqual([
      ['g1', 'Phòng Kỹ thuật', 'Department', '#7FB2FF', 3],
      ['g2', 'Mission: Ra mắt v2 trước Tết', 'Mission', '#B3A6FF', 2],
      ['g3', 'Phát triển bản thân', 'Cá nhân', '#5FD49C', 2],
    ]);
    expect(app.tasks.counts()).toEqual({ groups: 3, tasks: 7, plans: 4, plain: 3 });

    const lobby = groups[1]?.tasks[0];
    expect(lobby).toMatchObject({
      id: 't3',
      title: 'Giảm thời gian vào lobby dưới 1 giây',
      due: '2026-12-15',
    });
    expect(lobby?.plan).toMatchObject({
      template: 'problem',
      cycle: 2,
      phase: 'D',
      version: 14,
      file: 'plan_lobby-load_20261119.md',
      proposal: null,
      updating: false,
    });
    expect(lobby?.plan?.pdca.P.map((item) => item.id)).toEqual(['i12', 'i13', 'i14', 'i15']);
    expect(lobby?.plan?.logs.map((log) => log.date)).toEqual(['2026-11-19', '2026-11-18']);
    expect(lobby?.plan?.history.map((entry) => [entry.version, entry.canUndo])).toEqual([
      [14, false],
      [13, false],
      [12, false],
      [11, false],
    ]);
    expect(groups[1]?.tasks[1]?.checks).toHaveLength(3);
    // The task the design shows selected is the most recently changed one.
    const newest = groups
      .flatMap((group) => group.tasks)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    expect(newest?.id).toBe('t3');
  });

  it('answers a daily log with the proposal the prototype generates and files the approved plan', async () => {
    const { app, call, task } = await start({ demo: true });
    const text = 'Xong lazy-load lịch sử ván, p50 còn 1,1s';
    await call('POST', '/api/tasks/t3/logs', { text });
    await app.tasks.idle();

    const proposal = (await task('t3')).plan?.proposal;
    expect(proposal).toMatchObject({ base: 14, phaseTo: 'C', logText: text });
    expect(proposal?.rows.map((row) => [row.kind, row.phase, row.text, row.refId])).toEqual([
      ['done', 'P', 'Đánh dấu xong (Plan): Lazy-load lịch sử ván', 'i14'],
      ['done', 'D', 'Đánh dấu xong (Do): Lazy-load lịch sử ván', 'i18'],
      ['add', 'D', text, null],
      ['add', 'C', 'Ghi nhận số liệu: 1,1s', null],
      ['add', 'A', 'Đo lại sau 2 ngày để xác nhận kết quả ổn định', null],
    ]);

    await call('POST', '/api/tasks/t3/proposal/apply', draftOf(await task('t3')));
    const plan = (await task('t3')).plan;
    expect(plan).toMatchObject({ version: 15, phase: 'C', file: 'plan_lobby-load_20261120.md' });
    expect(plan?.history[0]).toMatchObject({ label: 'Áp dụng 6 thay đổi từ nhật ký 20/11', canUndo: true });
    expect(plan?.logs[0]).toMatchObject({ date: '2026-11-20', by: 'PLANNER · BẠN ĐÃ DUYỆT' });
    expect(app.logs.read('plan', 'plan_lobby-load_20261120.md')).toContain('Phiên bản v15');
    expect(app.ownRuns.list()[0]).toMatchObject({
      title: 'Giảm thời gian vào lobby dưới 1 giây · đề xuất từ nhật ký 20/11',
      outputs: ['plan_lobby-load_20261120.md (v15)'],
      end: 'Bạn đã duyệt · plan v15',
      model: 'Sonnet 5.5',
    });
  });
});

describe('service API for other modules', () => {
  it('lists tasks, returns a plan as markdown and builds the personal to-do list', async () => {
    const { app } = await start({ demo: true });

    expect(app.tasks.listTasks().find((task) => task.id === 't3')).toEqual({
      id: 't3',
      title: 'Giảm thời gian vào lobby dưới 1 giây',
      groupId: 'g2',
      groupName: 'Mission: Ra mắt v2 trước Tết',
      status: 'active',
      due: '2026-12-15',
      plan: { template: 'problem', cycle: 2, phase: 'D', version: 14, progress: 50 },
    });
    expect(app.tasks.listTasks().find((task) => task.id === 't7')?.plan).toBeNull();

    const plan = app.tasks.getPlan('t3');
    expect(plan.fileName).toBe('plan_lobby-load_20261119.md');
    expect(plan.markdown.split('\n').slice(0, 3)).toEqual([
      '# Giảm thời gian vào lobby dưới 1 giây',
      '',
      '> Group: Mission: Ra mắt v2 trước Tết · Template: Problem-driven + PDCA · Chu kỳ 2 · Pha: Do · Hạn: 15/12 · Phiên bản v14',
    ]);
    expect(plan.markdown).toContain(
      '## Nguyên nhân gốc\n1. Tải toàn bộ lịch sử ván khi vào phòng\n2. 6 request',
    );
    expect(plan.markdown).toContain('- **19/11** · Đã thêm cache danh sách vai trò bằng Redis');
    expect(plan.markdown).toContain(
      '- v14 · 19/11 21:05 · Planner · bạn duyệt · Áp dụng 3 thay đổi từ nhật ký 19/11',
    );
    expect(() => app.tasks.getPlan('t7')).toThrow('Task chưa có plan');

    const todos = app.tasks.todoList();
    expect(todos.map((todo) => [todo.kind, todo.text, todo.done])).toEqual([
      ['pdca', 'PR sửa ≥ 3 vòng: 41% → 22%', false],
      ['pdca', 'Soạn tài liệu setup môi trường', false],
      ['task', 'Gửi báo cáo tuần cho trưởng phòng', false],
      ['pdca', 'Lazy-load lịch sử ván', false],
      ['check', 'Chốt ngày freeze code với PM', true],
      ['check', 'Liệt kê màn hình cần QA', false],
      ['check', 'Viết kế hoạch rollback', false],
      ['pdca', 'Sharding (đang học)', false],
      ['task', 'Viết blog kỹ thuật mỗi tháng', false],
    ]);
    expect(todos[2]).toMatchObject({ due: '2026-11-21', groupName: 'Phòng Kỹ thuật', phase: null });
    expect(todos[5]?.checks).toEqual({ done: 1, total: 3 });
  });
});

const BLOG_MD = [
  '# Viết blog kỹ thuật',
  '',
  '> Template: Purpose-driven + PDCA · Chu kỳ 1 · Pha: Do',
  '',
  '## Mục đích (Why)',
  'Chia sẻ kinh nghiệm với cộng đồng',
  '',
  '## Tiêu chí thành công',
  '- 12 bài mỗi năm',
  '- Mỗi bài từ 200 lượt đọc',
  '',
  '## PDCA · Chu kỳ 1',
  '',
  '### Plan (Lập kế hoạch)',
  '- [x] Chọn 12 chủ đề',
  '',
  '### Do (Thực hiện)',
  '- [ ] Viết bài về caching _(đang làm)_',
].join('\n');

describe('"Nhập .md"', () => {
  const LOG = 'Xong phần liệt kê việc trong tuần, p50 còn 1,1s';

  it('creates the plan of a "việc đơn" from a file as version 1 and files it', async () => {
    const { app, home, call, task } = await start();
    const events: ServerEvent[] = [];
    app.bus.subscribe((event) => events.push(event));
    const group = await call<TasksCreated>('POST', '/api/task-groups', { name: 'Cá nhân', kind: 'Cá nhân' });
    const id = (
      await call<TasksCreated>('POST', `/api/task-groups/${group.body.id}/tasks`, { title: 'Viết blog' })
    ).body.id;
    await call('PATCH', `/api/tasks/${id}`, { note: 'Ghi chú' });
    await call('POST', `/api/tasks/${id}/checks`, { text: 'Chọn đề tài' });

    const response = await call<TasksBoard>('POST', `/api/tasks/${id}/plan/import`, {
      name: 'plan-blog.md',
      content: BLOG_MD,
    });
    expect(response.status).toBe(200);

    const imported = await task(id);
    expect(imported).toMatchObject({ st: 'active', note: 'Ghi chú', checks: [{ text: 'Chọn đề tài' }] });
    expect(imported.plan).toMatchObject({
      template: 'purpose',
      cycle: 1,
      phase: 'D',
      version: 1,
      fields: { purpose: 'Chia sẻ kinh nghiệm với cộng đồng' },
    });
    // Stored as the file has the lines; the screen reads the ideas from them.
    expect(frameLines(imported.plan?.fields.criteria)).toEqual(['12 bài mỗi năm', 'Mỗi bài từ 200 lượt đọc']);
    expect(imported.plan?.pdca.P).toMatchObject([{ text: 'Chọn 12 chủ đề', st: 'done', isNew: false }]);
    expect(imported.plan?.pdca.D).toMatchObject([{ text: 'Viết bài về caching', st: 'active' }]);
    expect(imported.plan?.history).toMatchObject([
      { version: 1, who: 'Bạn', label: 'Nhập plan từ plan-blog.md', canUndo: false },
    ]);
    expect(readFileSync(planFile(home, `plan_viet-blog_${compactToday}.md`), 'utf8')).toContain(
      '- 12 bài mỗi năm',
    );
    expect(events.some((event) => event.type === 'tasks.changed')).toBe(true);
  });

  it('replaces the plan with an edited export as one version that "Hoàn tác" undoes', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'D', text: 'Bật cache' });
    const before = (await task(id)).plan;
    const exported = planMarkdown('Mission', await task(id));
    const edited = exported
      .replace('- [ ] Bật cache', '- [x] Bật cache')
      .replace(`## Vấn đề\n${FRAME_EMPTY_TEXT}`, '## Vấn đề\nBuild chậm\nTest chậm');
    expect(edited).not.toBe(exported);

    await call('POST', `/api/tasks/${id}/plan/import`, { name: 'plan-x.md', content: edited });
    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ version: 3, fields: { problem: 'Build chậm\nTest chậm' } });
    expect(plan?.history[0]).toMatchObject({ label: 'Nhập plan từ plan-x.md', who: 'Bạn', canUndo: true });
    expect(plan?.pdca.D[0]).toMatchObject({ text: 'Bật cache', st: 'done', id: before?.pdca.D[0]?.id });
    expect(plan?.pdca.P.map((item) => item.id)).toEqual(before?.pdca.P.map((item) => item.id));

    await call('POST', `/api/tasks/${id}/plan/undo`);
    const undone = (await task(id)).plan;
    expect(undone).toMatchObject({ version: 4, fields: {} });
    expect(undone?.pdca.D[0]).toMatchObject({ text: 'Bật cache', st: 'todo' });
  });

  it('settles a waiting proposal as replaced, and the file wins over it', async () => {
    const { app, call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/logs`, { text: LOG });
    await app.tasks.idle();
    expect((await task(id)).plan?.proposal?.base).toBe(1);
    expect(app.ownRuns.list().map((run) => [run.status, run.end])).toEqual([['waiting', 'Chờ bạn duyệt']]);

    await call('POST', `/api/tasks/${id}/plan/import`, {
      name: 'plan-x.md',
      content: '## Vấn đề\nBuild chậm\n### Plan\n- [ ] Đo build',
    });

    const plan = (await task(id)).plan;
    expect(plan).toMatchObject({ version: 2, proposal: null });
    expect(plan?.logs).toHaveLength(1);
    expect(app.ownRuns.list().map((run) => [run.status, run.end])).toEqual([
      ['done', 'Đề xuất đã được thay'],
    ]);
    expect(app.ownRuns.waiting('plan')).toEqual([]);
  });

  it('refuses a file without plan content, of the other template, or equal to the plan', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    const send = (content: string) =>
      call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, { name: 'f.md', content });

    const empty = await send('Ghi chú thôi');
    expect(empty.status).toBe(400);
    expect(empty.body.error.message).toBe(IMPORT_EMPTY);

    const other = await send(BLOG_MD);
    expect(other.status).toBe(400);
    expect(other.body.error.message).toBe(
      'File là plan Purpose-driven, plan của task này là Problem-driven. Template không đổi sau khi tạo.',
    );

    // What the app exports is what it already has.
    const same = await send(planMarkdown('Mission', await task(id)));
    expect(same.status).toBe(400);
    expect(same.body.error.message).toBe(IMPORT_SAME);
    expect((await task(id)).plan?.version).toBe(1);
  });

  it('takes its own export back as "giống plan hiện tại" after items, logs and a state change', async () => {
    const { app, call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'C', text: 'p50: 2,8s → 1,4s' });
    const itemId = (await task(id)).plan?.pdca.C[0]?.id;
    await call('POST', `/api/tasks/${id}/plan/items/${itemId}/cycle`);
    await call('POST', `/api/tasks/${id}/logs`, { text: 'Dòng 1\nDòng 2' });
    await app.tasks.idle();
    const version = (await task(id)).plan?.version;

    const response = await call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: planMarkdown('Mission', await task(id)),
    });
    expect(response.body.error.message).toBe(IMPORT_SAME);
    expect((await task(id)).plan?.version).toBe(version);
  });

  it('refuses a file while the Planner is reading a daily log of the task', async () => {
    const { app, call, task, withPlan } = await start();
    const id = await withPlan();
    app.tasks.submitLog(id, LOG);
    // The Planner has started: the file would replace the plan it is reading.
    expect(() => app.tasks.importPlan(id, 'f.md', '## Vấn đề\nBuild chậm')).toThrow(
      'Planner đang đọc nhật ký của task này. Chờ Planner xong rồi nhập file.',
    );
    await app.tasks.idle();
    expect((await task(id)).plan?.version).toBe(1);

    // Once it is done the same file goes in.
    const done = await call('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: '## Vấn đề\nBuild chậm',
    });
    expect(done.status).toBe(200);
    expect((await task(id)).plan?.version).toBe(2);
  });

  it('refuses a file that is too big instead of cutting it, and keeps the plan', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    const send = (content: string) =>
      call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, { name: 'f.md', content });

    const item = await send(`### Plan\n- ${'x'.repeat(3001)}`);
    expect(item.status).toBe(400);
    expect(item.body.error.message).toContain('dài hơn 3.000 ký tự');
    const many = await send(['### Do', ...Array.from({ length: 1001 }, (_, i) => `- việc ${i}`)].join('\n'));
    expect(many.body.error.message).toContain('Pha Do có hơn 1.000 mục');
    const frame = await send(`## Vấn đề\n${'y'.repeat(5001)}`);
    expect(frame.body.error.message).toContain('Mục khung “Vấn đề” dài hơn 5.000 ký tự');
    expect((await task(id)).plan?.version).toBe(1);

    // What the app can hold goes in whole: 120 items, an item of 3.000 characters, 55 causes.
    const causes = Array.from({ length: 55 }, (_, i) => `${i + 1}. Nguyên nhân ${i + 1}`);
    const fits = await send(
      [
        '## Nguyên nhân gốc',
        ...causes,
        '### Do',
        ...Array.from({ length: 120 }, (_, i) => `- việc ${i}`),
        `- ${'z'.repeat(3000)}`,
      ].join('\n'),
    );
    expect(fits.status).toBe(200);
    const plan = (await task(id)).plan;
    expect(plan?.fields.causes).toHaveLength(55);
    expect(plan?.pdca.D).toHaveLength(121);
    expect(plan?.pdca.D.at(-1)?.text).toHaveLength(3000);
  });

  it('takes its own export back as the same plan, with 55 causes and long items', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    const causes = Array.from({ length: 55 }, (_, i) => `Nguyên nhân số ${i + 1}`);
    await call('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: `## Nguyên nhân gốc\n${causes.join('\n')}\n### Check\n- ${'dài '.repeat(700).trim()}\n- # giống tiêu đề\n- [x] Việc A (đang làm)`,
    });
    const version = (await task(id)).plan?.version;
    const again = await call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: planMarkdown('Pha Do team', await task(id)),
    });
    expect(again.status).toBe(400);
    expect(again.body.error.message).toBe(IMPORT_SAME);
    expect((await task(id)).plan?.version).toBe(version);
  });

  it('takes its own export back whatever the length of its daily logs and versions', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    await call('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: '## Nguyên nhân gốc\nA\nB\n### Do\n- việc 1',
    });
    const version = (await task(id)).plan?.version;
    // Nhật ký and Lịch sử phiên bản are read by nobody: 300 long logs and 400 versions make the file big.
    const logs = Array.from(
      { length: 300 },
      (_, i) => `- **19/11** · ${'nhật ký dài '.repeat(500)}${i}`,
    ).join('\n');
    const versions = Array.from(
      { length: 400 },
      (_, i) => `- v${i + 1} · 19/11 10:00 · Bạn · Sửa mục ${i}`,
    ).join('\n');
    const markdown = planMarkdown('G', await task(id))
      .replace('_Chưa có nhật ký_', logs)
      .replace(/## Lịch sử phiên bản[\s\S]*$/, `## Lịch sử phiên bản\n${versions}`);
    expect(markdown.length).toBeGreaterThan(200_000);

    const again = await call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: markdown,
    });
    expect(again.status).toBe(400);
    expect(again.body.error.message).toBe(IMPORT_SAME);
    expect((await task(id)).plan?.version).toBe(version);
  });

  it('stores an idea that itself starts with a marker as it is, and takes the export back', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    const lines = ['- - bắt đầu bằng gạch', '- + 20% doanh thu', '1. - đánh số rồi gạch', 'ý thường'];
    await call('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: `## Mục tiêu cải thiện\n${lines.join('\n')}`,
    });
    const plan = (await task(id)).plan;
    // The screen strips one marker from each line, so the second one stays.
    expect(frameLines(plan?.fields.target)).toEqual([
      '- bắt đầu bằng gạch',
      '+ 20% doanh thu',
      '- đánh số rồi gạch',
      'ý thường',
    ]);

    const again = await call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/import`, {
      name: 'f.md',
      content: planMarkdown('G', await task(id)),
    });
    expect(again.body.error.message).toBe(IMPORT_SAME);
    expect((await task(id)).plan?.version).toBe(plan?.version);
  });

  it('adds and edits PDCA items of up to 3.000 characters and says why a longer one is refused', async () => {
    const { call, task, withPlan } = await start();
    const id = await withPlan();
    const added = await call('POST', `/api/tasks/${id}/plan/items`, { phase: 'P', text: 'a'.repeat(2500) });
    expect(added.status).toBe(200);
    const itemId = (await task(id)).plan?.pdca.P[0]?.id;
    const edited = await call('PATCH', `/api/tasks/${id}/plan/items/${itemId}`, { text: 'b'.repeat(3000) });
    expect(edited.status).toBe(200);
    expect((await task(id)).plan?.pdca.P[0]?.text).toHaveLength(3000);

    const long = 'c'.repeat(3001);
    for (const response of [
      await call<{ error: { message: string } }>('POST', `/api/tasks/${id}/plan/items`, {
        phase: 'P',
        text: long,
      }),
      await call<{ error: { message: string } }>('PATCH', `/api/tasks/${id}/plan/items/${itemId}`, {
        text: long,
      }),
    ]) {
      expect(response.status).toBe(400);
      expect(response.body.error.message).toContain('Mục dài tối đa 3.000 ký tự');
    }
    expect((await task(id)).plan?.pdca.P[0]?.text).toHaveLength(3000);
  });

  it('rejects invalid bodies and unknown tasks', async () => {
    const { call, withPlan } = await start();
    const id = await withPlan();
    const url = `/api/tasks/${id}/plan/import`;
    expect((await call('POST', url, { content: BLOG_MD })).status).toBe(400);
    const tooLong = { name: 'f.md', content: 'x'.repeat(PLAN_IMPORT_MAX_CHARS + 1) };
    const refused = await call<{ error: { message: string } }>('POST', url, tooLong);
    expect(refused.status).toBe(400);
    expect(refused.body.error.message).toBe(PLAN_IMPORT_TOO_LARGE);
    expect((await call('POST', url, { name: 'f.md', content: BLOG_MD, extra: 1 })).status).toBe(400);
    const unknown = await call('POST', '/api/tasks/nope/plan/import', { name: 'f.md', content: BLOG_MD });
    expect(unknown.status).toBe(404);
  });

  it('imports in demo mode without writing to disk', async () => {
    const { app, home, call, task } = await start({ demo: true });
    await call('POST', '/api/tasks/t6/plan/import', { name: 'plan-blog.md', content: BLOG_MD });
    const plan = (await task('t6')).plan;
    expect(plan?.version).toBe(1);
    expect(app.logs.read('plan', plan?.file ?? '')).toContain('# Viết blog kỹ thuật mỗi tháng');
    expect(existsSync(planFile(home, plan?.file ?? ''))).toBe(false);
  });
});

import { mkdirSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SETTINGS,
  currentPhaseLabel,
  runStateOf,
  summarizeRuns,
  type AgentRun,
  type AgentRunsOverview,
  type JiraIssue,
  type PhaseNotice,
  type PullRequest,
  type ServerEvent,
  type SessionChatMessage,
  type SessionInfo,
  type Team,
} from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';
import type { PlanningFile } from './aidd-conventions.js';
import type { SessionMessenger } from '../sessions/session-messenger.js';
import { agentRunsOverviewPart } from './agent-runs-adapters.js';
import { noticesBetween, type AgentRunsService } from './agent-runs.service.js';
import { readPlanningFiles } from './planning.js';
import { NO_REVIEWS, type Reviews } from './run-review.js';
import {
  activePhasesOf,
  buildAiddRuns,
  buildRoster,
  buildSessionRuns,
  orderRuns,
  ownRunToAgentRun,
  prEndLabel,
  ticketStatusesOf,
} from './run-builder.js';

const temp = makeTempHome();
const apps: App[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const at = (day: number, hour: number, minute: number): string =>
  new Date(2026, 10, day, hour, minute).toISOString();
const MINUTE = 60_000;

// ---- Fixtures: the situation the design depicts, as sessions -----------------------------------

const agent = (name: string, model: string) => ({ name, model, role: '', file: `agents/${name}.md` });
/** Agents in the order a plugin scan returns them: by file name, not by phase. */
const GAME: Team = {
  id: 'game',
  name: 'Team Game',
  plugin: 'aidd-game',
  path: '~/.claude/plugins/aidd-game',
  repos: ['gameboard-api'],
  flow: '',
  agents: [
    agent('Design', 'Opus 5.5'),
    agent('Develop', 'Sonnet 5.5'),
    agent('QA', 'Sonnet 5.5'),
    agent('Team Lead', 'Opus 5.5'),
  ],
  scannedAt: null,
};

let nextId = 0;
function session(title: string, startedAt: string, detail: Partial<SessionInfo> = {}): SessionInfo {
  const id = `00000000-0000-4000-8000-${String(++nextId).padStart(12, '0')}`;
  return {
    id,
    title,
    aiTitle: null,
    agentType: null,
    model: 'claude-sonnet-5-5',
    cwd: 'E:/work/gameboard-api',
    branch: null,
    turn: 'stopped',
    notification: null,
    ended: false,
    endReason: null,
    startedAt,
    updatedAt: startedAt,
    stoppedAt: null,
    resumes: [],
    lastMessage: null,
    error: null,
    usage: null,
    written: [],
    hasTranscript: false,
    ...detail,
  };
}
const usage = (minutes: number, tokens: number, costUsd: number, contextPercent: number) => ({
  usage: { durationMs: minutes * MINUTE, tokens, costUsd, contextPercent },
});

const issue = (
  key: string,
  title: string,
  type: string,
  parentKey: string | null = null,
  mine = false,
): JiraIssue => ({
  key,
  title,
  type,
  priority: 'TB',
  status: 'In Progress',
  statusCategory: 'doing',
  due: null,
  parentKey,
  resolvedAt: null,
  sprint: null,
  url: `https://jira.example/browse/${key}`,
  mine,
});
const ISSUES: JiraIssue[] = [
  issue('PROJ-140', 'Lobby realtime v2', 'Story', null, true),
  issue('PROJ-142', 'Refactor lobby socket handlers', 'Sub-task', 'PROJ-140'),
  issue('PROJ-147', 'Migration bảng sessions', 'Sub-task', 'PROJ-140'),
  issue('PROJ-149', 'E2E test lobby', 'Sub-task', 'PROJ-140'),
  issue('PROJ-152', 'Chặn join khi phòng đầy', 'Sub-task', 'PROJ-140'),
  issue('PROJ-146', 'Màn hình kết quả ván chơi', 'Story', null, true),
  issue('PROJ-148', 'UI bảng kết quả cuối ván', 'Sub-task', 'PROJ-146'),
  issue('PROJ-154', 'API lưu kết quả ván', 'Sub-task', 'PROJ-146'),
  issue('PROJ-144', 'Thiết kế màn hình kết quả', 'Sub-task', 'PROJ-146', true),
  issue('PROJ-138', 'Fix reconnect khi mất mạng', 'Bug', null, true),
];

const pr = (
  number: number,
  ticket: string,
  ci: PullRequest['ci'],
  review: PullRequest['review'],
): PullRequest => ({
  number,
  title: '',
  repo: 'gameboard/gameboard-api',
  url: '',
  author: 'toi',
  branch: '',
  ticket,
  ci,
  review,
  mergedAt: null,
  meta: '',
});
const PRS = [
  pr(221, 'PROJ-142', 'run', 'draft'),
  pr(219, 'PROJ-149', 'fail', 'open'),
  pr(212, 'PROJ-138', 'pass', 'merged'),
];

const planned = (folder: string, ...names: string[]) =>
  names.map((name) => `E:/work/gameboard-api/.planning/${folder}/${name}`);
const file = (name: string, hour: number, minute: number, day = 20): PlanningFile => ({
  name,
  modifiedMs: new Date(2026, 10, day, hour, minute).getTime(),
});
const PLANNING: Record<string, PlanningFile[]> = {
  'PROJ-140': [file('requirement.md', 8, 0), file('tasks.md', 8, 10)],
  'PROJ-142': [file('design.md', 10, 0)],
  'PROJ-147': [file('design.md', 9, 0), file('migration-plan.md', 9, 3)],
  'PROJ-138': [file('tasks.md', 7, 45, 19)],
};

function designSessions(): SessionInfo[] {
  return [
    session('PROJ-140 · Team Lead', at(20, 7, 55), {
      ...usage(16, 120_000, 1.15, 21),
      written: planned('PROJ-140', 'requirement.md', 'tasks.md'),
    }),
    session('PROJ-142 · Design', at(20, 9, 42), {
      ...usage(22, 210_000, 2.05, 31),
      written: planned('PROJ-142', 'design.md'),
    }),
    session('PROJ-142 · Develop', at(20, 10, 5), { ...usage(18, 412_000, 3.84, 38), turn: 'running' }),
    session('PROJ-147 · Design', at(20, 8, 45), {
      ...usage(19, 168_000, 1.62, 27),
      notification: { type: 'idle_prompt', message: 'Claude is waiting for your input', at: at(20, 9, 5) },
    }),
    session('PROJ-149 · Develop', at(20, 8, 15), usage(26, 301_000, 1.71, 33)),
    session('PROJ-149 · QA', at(20, 9, 48), {
      ...usage(15, 233_000, 1.2, 27),
      turn: 'failed',
      error: 'rate_limit · 429 Too Many Requests',
    }),
    session('PROJ-146 · Team Lead', at(20, 9, 20), usage(12, 81_000, 0.78, 15)),
    session('PROJ-148 · Design', at(20, 9, 55), { ...usage(20, 150_000, 1.44, 22), turn: 'running' }),
    session('PROJ-138 · Team Lead', at(19, 7, 40), usage(9, 58_000, 0.55, 12)),
    session('PROJ-138 · Develop', at(19, 7, 50), {
      ...usage(31, 640_000, 5.95, 52),
      resumes: [at(19, 8, 31)],
    }),
    session('PROJ-138 · QA', at(19, 8, 22), {
      ...usage(12, 110_000, 0.64, 16),
      resumes: [at(19, 8, 45)],
      lastMessage: '2 test reconnect fail\nchi tiết bên dưới',
    }),
    session('Ghi chú cá nhân', at(20, 6, 0)),
    session('PROJ-999 · Reviewer', at(20, 6, 30)),
  ];
}

function build(sessions = designSessions(), reviews: Reviews = NO_REVIEWS): AgentRun[] {
  const runs = buildAiddRuns({
    sessions,
    teams: [GAME],
    issues: ISSUES,
    prs: PRS,
    planningFiles: (key) => PLANNING[key] ?? [],
    today: '2026-11-20',
    reviews,
  });
  return orderRuns(runs, []);
}
const runOf = (runs: AgentRun[], key: string): AgentRun => {
  const run = runs.find((candidate) => candidate.key === key);
  if (!run) throw new Error(`No run for ${key}`);
  return run;
};
const states = (run: AgentRun) => run.phases.map((phase) => phase.st);
const names = (run: AgentRun) => run.phases.map((phase) => phase.role.name);

describe('buildAiddRuns', () => {
  it('lists parent tickets with their sub-task runs, newest day first', () => {
    const runs = build();
    expect(runs.map((run) => [run.key, run.parent, run.date])).toEqual([
      ['PROJ-140', null, '2026-11-20'],
      ['PROJ-142', 'PROJ-140', '2026-11-20'],
      ['PROJ-147', 'PROJ-140', '2026-11-20'],
      ['PROJ-149', 'PROJ-140', '2026-11-20'],
      ['PROJ-152', 'PROJ-140', '2026-11-20'],
      ['PROJ-146', null, '2026-11-20'],
      ['PROJ-148', 'PROJ-146', '2026-11-20'],
      ['PROJ-154', 'PROJ-146', '2026-11-20'],
      ['PROJ-138', null, '2026-11-19'],
    ]);
    expect(runs.every((run) => run.team === 'Team Game' && run.plugin === 'aidd-game')).toBe(true);
    expect(runOf(runs, 'PROJ-142')).toMatchObject({
      title: 'Refactor lobby socket handlers',
      type: 'Sub-task',
    });
  });

  it('titles the run of a parent that is not on the board from the title its sub-tasks carry', () => {
    const child = (key: string, parentTitle: string | null): JiraIssue => ({
      ...issue(key, `Việc ${key}`, 'Sub-task', 'PROJ-146'),
      parentTitle,
    });
    const run = (issues: JiraIssue[]) =>
      runOf(
        buildAiddRuns({
          sessions: [
            session('PROJ-148 · Design', at(20, 9, 55)),
            session('PROJ-154 · Design', at(20, 9, 58)),
          ],
          teams: [GAME],
          issues,
          prs: [],
          planningFiles: () => [],
          today: '2026-11-20',
          reviews: NO_REVIEWS,
        }),
        'PROJ-146',
      );
    expect(run([child('PROJ-148', null), child('PROJ-154', 'Màn hình kết quả ván chơi')]).title).toBe(
      'Màn hình kết quả ván chơi',
    );
    expect(run([child('PROJ-148', null), child('PROJ-154', null)]).title).toBe('—');
  });

  it('runs Team Lead once on the parent and names the sub-tasks it split off', () => {
    const runs = build();
    const lead = runOf(runs, 'PROJ-140');
    expect(lead).toMatchObject({ lead: true, manual: 0, end: 'Rã thành 4 sub-task', doneAt: at(20, 8, 11) });
    expect(names(lead)).toEqual(['Team Lead']);
    expect(lead.phases[0]).toMatchObject({
      st: 'done',
      startedAt: at(20, 7, 55),
      durationMs: 16 * MINUTE,
      tokens: 120_000,
      costUsd: 1.15,
      contextPercent: 21,
      out: ['requirement.md', 'tasks.md', '4 sub-task Jira: PROJ-142, 147, 149, 152'],
    });
    expect(lead.phases[0]?.role).toMatchObject({ id: 'lead', model: 'Opus 5.5', color: '#7FB2FF' });

    const other = runOf(runs, 'PROJ-146');
    expect(other).toMatchObject({ lead: true, manual: 1, end: 'Rã thành 3 sub-task' });
    expect(other.phases[0]?.out).toEqual(['3 sub-task Jira: PROJ-148, 154, 144 (bạn làm)']);
    expect(runs.some((run) => run.key === 'PROJ-144')).toBe(false);
  });

  it('shows a sub-task whose Develop phase is running after Design handed over', () => {
    const run = runOf(build(), 'PROJ-142');
    expect(names(run)).toEqual(['Design', 'Develop', 'QA']);
    expect(states(run)).toEqual(['done', 'running', 'pending']);
    expect(run.handoffs).toEqual([
      { st: 'done', at: at(20, 10, 5), files: ['design.md'] },
      { st: 'pending', at: null, files: [] },
    ]);
    expect(run.phases[1]?.out).toEqual(['PR #221 (đang làm)']);
    expect(run.end).toBe('PR #221 · CI đang chạy');
    expect(currentPhaseLabel(run)).toBe('Develop · đang chạy');
  });

  it('waits for the user when the finished session asks for them before the next phase starts', () => {
    const run = runOf(build(), 'PROJ-147');
    expect(states(run)).toEqual(['waiting', 'pending', 'pending']);
    expect(run.handoffs[0]).toEqual({ st: 'waiting', at: null, files: ['design.md', 'migration-plan.md'] });
    expect(runStateOf(run)).toBe('waiting');
    expect(currentPhaseLabel(run)).toBe('Chờ xác nhận bàn giao → Develop');
    expect(run.end).toBe('Chưa có PR');
  });

  it('waits for the user at the last phase, and at a phase that hands over only while AIDD asks', () => {
    const qa = runOf(build([session('PROJ-150 · QA', at(20, 9, 0))]), 'PROJ-150');
    expect(states(qa)).toEqual(['skipped', 'skipped', 'skipped', 'waiting']);
    expect(currentPhaseLabel(qa)).toBe('QA xong · chờ bạn duyệt');
    const develop = runOf(build([session('PROJ-150 · Develop', at(20, 9, 0))]), 'PROJ-150');
    expect(states(develop)).toEqual(['skipped', 'skipped', 'done', 'pending']);
  });

  it('says where a run stopped when a phase is done and the next one has not started', () => {
    const run = runOf(build([session('PROJ-150 · Develop', at(20, 9, 0))]), 'PROJ-150');
    expect(runStateOf(run)).toBe('pending');
    expect(currentPhaseLabel(run)).toBe('Develop · hoàn tất');
  });

  it('accepts the last phase when a merged PR, a ticket done in Jira or a closed session says it is over', () => {
    const merged = build([session('PROJ-138 · QA', at(19, 8, 22))]);
    expect(states(runOf(merged, 'PROJ-138'))).toEqual(['skipped', 'skipped', 'skipped', 'done']);
    const closed = build([
      session('PROJ-150 · QA', at(20, 9, 0), { ended: true, endReason: 'prompt_input_exit' }),
    ]);
    expect(states(runOf(closed, 'PROJ-150'))).toEqual(['skipped', 'skipped', 'skipped', 'done']);
    const doneInJira = buildAiddRuns({
      sessions: [session('PROJ-150 · QA', at(20, 9, 0))],
      teams: [GAME],
      issues: [...ISSUES, { ...issue('PROJ-150', 'x', 'Task'), statusCategory: 'done' }],
      prs: [],
      planningFiles: () => [],
      today: '2026-11-20',
      reviews: NO_REVIEWS,
    });
    expect(states(runOf(doneInJira, 'PROJ-150'))).toEqual(['skipped', 'skipped', 'skipped', 'done']);
  });

  it('accepts the last phase once the user approved it after it stopped, and asks again when it stops again', () => {
    const qa = session('PROJ-150 · QA', at(20, 9, 0), { stoppedAt: at(20, 9, 30) });
    const approved = (when: string): Reviews => ({ approvals: new Map([[qa.id, when]]), since: null });
    expect(states(runOf(build([qa], approved(at(20, 9, 31))), 'PROJ-150'))[3]).toBe('done');
    expect(states(runOf(build([qa], approved(at(20, 9, 29))), 'PROJ-150'))[3]).toBe('waiting');
  });

  it('keeps a phase that stopped before reviews existed as done', () => {
    const qa = session('PROJ-150 · QA', at(20, 9, 0), { stoppedAt: at(20, 9, 30) });
    const run = runOf(build([qa], { approvals: new Map(), since: at(20, 10, 0) }), 'PROJ-150');
    expect(states(run)[3]).toBe('done');
  });

  it('is done at the last phase once another phase works on, and stays waiting after a resume only to look', () => {
    const working = session('PROJ-150 · Develop', at(20, 9, 0), { turn: 'running' });
    const qa = session('PROJ-150 · QA', at(20, 9, 20), { stoppedAt: at(20, 9, 30) });
    expect(states(runOf(build([working, qa]), 'PROJ-150'))).toEqual([
      'skipped',
      'skipped',
      'running',
      'done',
    ]);

    // The user only opened Develop with "Mở session": it resumed, but ran no turn after QA stopped.
    const looked = session('PROJ-150 · Develop', at(20, 9, 0), {
      stoppedAt: at(20, 9, 25),
      resumes: [at(20, 9, 40)],
    });
    expect(states(runOf(build([looked, qa]), 'PROJ-150'))).toEqual(['skipped', 'skipped', 'done', 'waiting']);
  });

  it('waits at the phase that stopped last after QA sent the work back to Develop', () => {
    const develop = session('PROJ-150 · Develop', at(20, 9, 0), { stoppedAt: at(20, 9, 50) });
    const qa = session('PROJ-150 · QA', at(20, 9, 20), { stoppedAt: at(20, 9, 30) });
    const run = runOf(build([develop, qa]), 'PROJ-150');
    expect(states(run)).toEqual(['skipped', 'skipped', 'waiting', 'done']);
    expect(runStateOf(run)).toBe('waiting');
    expect(currentPhaseLabel(run)).toBe('Develop xong · chờ bạn duyệt');
    expect(run.handoffs.map((handoff) => handoff.st)).toEqual(['skip', 'skip', 'done']);

    const approved: Reviews = { approvals: new Map([[develop.id, at(20, 9, 55)]]), since: null };
    expect(states(runOf(build([develop, qa], approved), 'PROJ-150'))).toEqual([
      'skipped',
      'skipped',
      'done',
      'done',
    ]);
    expect(activePhasesOf(build([develop, qa])).filter((phase) => phase.key === 'PROJ-150')).toMatchObject([
      { status: 'waiting', next: null, agent: 'Develop' },
    ]);
  });

  it('keeps a phase waiting for the confirmation AIDD asked for although another phase stopped after it', () => {
    const idle = { type: 'idle_prompt', message: '', at: at(20, 9, 5) };
    const lead = session('PROJ-150 · Team Lead', at(20, 8, 0), { stoppedAt: at(20, 9, 20) });
    const design = session('PROJ-150 · Design', at(20, 8, 30), {
      stoppedAt: at(20, 9, 5),
      notification: idle,
    });
    const run = runOf(build([lead, design]), 'PROJ-150');
    expect(states(run)).toEqual(['waiting', 'waiting', 'pending', 'pending']);
    expect(run.handoffs.map((handoff) => handoff.st)).toEqual(['done', 'waiting', 'pending']);
    expect(activePhasesOf([run]).map((phase) => [phase.agent, phase.next])).toEqual([
      ['Team Lead', null],
      ['Design', 'Develop'],
    ]);
    expect(summarizeRuns([run]).waitingPhases).toBe(2);

    // Once Develop has run since, the wait is over.
    const develop = session('PROJ-150 · Develop', at(20, 9, 30), { turn: 'running' });
    expect(states(runOf(build([lead, design, develop]), 'PROJ-150'))[1]).toBe('done');
  });

  it('does not offer a review for a phase whose later phases ran before it stopped', () => {
    const idle = { type: 'idle_prompt', message: '', at: at(20, 9, 30) };
    const develop = session('PROJ-150 · Develop', at(20, 9, 0), { stoppedAt: at(20, 9, 10) });
    const design = session('PROJ-150 · Design', at(20, 8, 30), {
      stoppedAt: at(20, 9, 30),
      notification: idle,
    });
    const lead = session('PROJ-150 · Team Lead', at(20, 8, 0), { stoppedAt: at(20, 9, 40) });
    const run = runOf(build([lead, design, develop]), 'PROJ-150');
    // The work was sent back to Design and the user then wrote to the Team Lead: only the Team Lead is to review.
    expect(states(run)).toEqual(['waiting', 'done', 'done', 'pending']);
    expect(run.handoffs.map((handoff) => handoff.st)).toEqual(['done', 'done', 'pending']);
  });

  it('counts a plain "Giao cho agent" session of a sub-task as the work of a Team Lead moving on', () => {
    const lead = session('PROJ-140 · Team Lead', at(20, 7, 55), { stoppedAt: at(20, 8, 11) });
    const after = session('PROJ-142', at(20, 9, 0));
    expect(states(runOf(build([lead, after]), 'PROJ-140'))).toEqual(['done']);
    const before = session('PROJ-142', at(20, 7, 0), { stoppedAt: at(20, 7, 30) });
    expect(states(runOf(build([lead, before]), 'PROJ-140'))).toEqual(['waiting']);
  });

  it('keeps a Team Lead waiting until a sub-task starts or the user approves', () => {
    const lead = session('PROJ-140 · Team Lead', at(20, 7, 55), { stoppedAt: at(20, 8, 11) });
    const alone = build([lead]);
    expect(states(runOf(alone, 'PROJ-140'))).toEqual(['waiting']);
    expect(runOf(alone, 'PROJ-140').doneAt).not.toBeNull();
    const approved: Reviews = { approvals: new Map([[lead.id, at(20, 8, 12)]]), since: null };
    expect(states(runOf(build([lead], approved), 'PROJ-140'))).toEqual(['done']);
    const started = build([lead, session('PROJ-142 · Design', at(20, 9, 0))]);
    expect(states(runOf(started, 'PROJ-140'))).toEqual(['done']);
  });

  it('marks a phase without a session as skipped once a later phase has one, and reports a failed turn', () => {
    const run = runOf(build(), 'PROJ-149');
    expect(states(run)).toEqual(['skipped', 'done', 'failed']);
    expect(run.handoffs).toEqual([
      { st: 'skip', at: null, files: [] },
      { st: 'done', at: at(20, 9, 48), files: ['PR #219'] },
    ]);
    expect(run.phases[2]).toMatchObject({ error: 'rate_limit · 429 Too Many Requests' });
    expect(run.end).toBe('PR #219 · CI lỗi');
  });

  it('lists a sub-task nobody started as a run that has not begun', () => {
    const run = runOf(build(), 'PROJ-152');
    expect(states(run)).toEqual(['pending', 'pending', 'pending']);
    expect(run.handoffs.map((handoff) => handoff.st)).toEqual(['pending', 'pending']);
    expect(run.phases.every((phase) => phase.sessionId === null && phase.durationMs === null)).toBe(true);
    expect(currentPhaseLabel(run)).toBe('Chưa bắt đầu');
  });

  it('runs all four phases on a ticket without sub-tasks and finds the loop back from QA', () => {
    const run = runOf(build(), 'PROJ-138');
    expect(run).toMatchObject({ lead: false, parent: null, type: 'Bug', end: 'PR #212 đã merge' });
    expect(names(run)).toEqual(['Team Lead', 'Design', 'Develop', 'QA']);
    expect(states(run)).toEqual(['done', 'skipped', 'done', 'done']);
    expect(run.phases.map((phase) => phase.rounds)).toEqual([1, 1, 2, 2]);
    expect(run.loops).toEqual([{ from: 3, to: 2, at: at(19, 8, 31), note: '2 test reconnect fail' }]);
    expect(run.handoffs).toEqual([
      { st: 'skip', at: null, files: [] },
      { st: 'done', at: at(19, 7, 50), files: ['tasks.md'] },
      { st: 'done', at: at(19, 8, 22), files: ['PR #212'] },
    ]);
    expect(runStateOf(run)).toBe('done');
  });

  it('ignores sessions that are not phases of a known team', () => {
    const runs = build();
    expect(runs.some((run) => run.key === 'PROJ-999')).toBe(false);
    expect(build([session('PROJ-150 · Develop', at(20, 9, 0))]).map((run) => run.key)).toEqual(['PROJ-150']);
    const unknown = build([session('PROJ-777 · Develop', at(20, 9, 0), { aiTitle: 'Tên do Claude đặt' })])[0];
    expect(unknown).toMatchObject({ title: 'Tên do Claude đặt', type: 'Task', end: 'Chưa có PR' });
    expect(build([session('PROJ-778 · Develop', at(20, 9, 0))])[0]?.title).toBe('—');
  });

  it('uses the latest session when a phase has several with the same name', () => {
    const run = build([
      session('PROJ-150 · Develop', at(20, 9, 0), { turn: 'failed', error: 'x' }),
      session('PROJ-150 · Develop', at(20, 9, 30), { turn: 'running' }),
    ])[0];
    expect(run?.phases.map((phase) => phase.st)).toEqual(['skipped', 'skipped', 'running', 'pending']);
  });
});

describe('buildSessionRuns', () => {
  // A session opened from "Giao cho agent" is a plain Claude Code session named after its ticket.
  const input = (sessions: SessionInfo[], reviews: Reviews = NO_REVIEWS) => ({
    sessions,
    teams: [GAME],
    issues: [...ISSUES, issue('KAN-4', 'Thêm trang cài đặt', 'Task', null, true)],
    prs: PRS,
    planningFiles: () => [],
    today: '2026-11-27',
    reviews,
  });

  it('shows a session named after a ticket as a run with one Claude Code phase', () => {
    const running = session('KAN-4', '2026-11-27T02:54:34.000Z', {
      model: 'claude-fable-5-2',
      turn: 'running',
      cwd: 'E:/Learning/Visualize-job-board',
      ...usage(12, 90_000, 1.5, 21),
    });
    const [run, ...rest] = buildSessionRuns(input([running]));

    expect(rest).toEqual([]);
    expect(run).toMatchObject({
      id: 'session:KAN-4',
      key: 'KAN-4',
      title: 'Thêm trang cài đặt',
      type: 'Task',
      team: 'Cá nhân',
      plugin: 'claude-code',
      parent: null,
      end: 'Chưa có PR',
      handoffs: [],
    });
    expect(run?.phases).toEqual([
      expect.objectContaining({
        role: expect.objectContaining({ id: 'claude-code', name: 'Claude Code', model: 'Fable 5.2' }),
        st: 'running',
        sessionId: running.id,
        tokens: 90_000,
        costUsd: 1.5,
        contextPercent: 21,
        rounds: 1,
      }),
    ]);
  });

  it('keeps the newest session of a ticket and counts the earlier ones as rounds', () => {
    const first = session('KAN-4', '2026-11-26T02:00:00.000Z');
    const second = session('KAN-4', '2026-11-27T02:00:00.000Z', { turn: 'failed', error: 'hết hạn mức' });
    const [run] = buildSessionRuns(input([first, second]));
    expect(run?.phases[0]).toMatchObject({
      sessionId: second.id,
      st: 'failed',
      error: 'hết hạn mức',
      rounds: 2,
    });
    expect(run?.date).toBe('2026-11-27');
  });

  it('leaves out sessions that belong to a team run, dashboard agents and sessions without a ticket', () => {
    const runs = buildSessionRuns(
      input([
        session('PROJ-142 · Develop', '2026-11-20T02:00:00.000Z'),
        session('ASSIST · Assistant', '2026-11-20T02:00:00.000Z'),
        session('hook-check', '2026-11-20T02:00:00.000Z'),
        session('refactor', '2026-11-20T02:00:00.000Z', { branch: 'feature/PROJ-150-x' }),
      ]),
    );
    expect(runs).toEqual([]);
  });

  it('names a PR session after its pull request', () => {
    const [run] = buildSessionRuns(input([session('PR #218', '2026-11-27T02:00:00.000Z')]));
    expect(run).toMatchObject({ id: 'session:PR #218', key: 'PR #218', type: 'PR' });
  });
});

describe('derived views', () => {
  it('summarises the runs as the KPI row of the design does', () => {
    expect(summarizeRuns(build())).toEqual({
      openRuns: 4,
      runningPhases: 2,
      waitingPhases: 1,
      failedPhases: 1,
    });
  });

  it('lists the phases that are running, waiting for the user or failed', () => {
    expect(
      activePhasesOf(build()).map((phase) => [
        phase.session,
        phase.status,
        phase.phaseIndex,
        phase.phaseCount,
        phase.next,
      ]),
    ).toEqual([
      ['PROJ-142 · Develop', 'running', 1, 3, null],
      ['PROJ-147 · Design', 'waiting', 0, 3, 'Develop'],
      ['PROJ-149 · QA', 'failed', 2, 3, null],
      ['PROJ-148 · Design', 'running', 0, 3, null],
    ]);
    expect(activePhasesOf(build())[0]).toMatchObject({
      key: 'PROJ-142',
      parent: 'PROJ-140',
      model: 'Sonnet 5.5',
      durationMs: 18 * MINUTE,
      costUsd: 3.84,
      contextPercent: 38,
    });
  });

  it('tells per ticket what the agents are doing', () => {
    const tickets = ticketStatusesOf(build());
    expect(tickets.find((ticket) => ticket.key === 'PROJ-140')).toEqual({
      key: 'PROJ-140',
      parent: null,
      status: 'done',
      label: 'Hoàn tất',
      end: 'Rã thành 4 sub-task',
      subtasks: { waiting: 1, failed: 1, running: 1, pending: 1, done: 0 },
    });
    expect(tickets.find((ticket) => ticket.key === 'PROJ-149')).toMatchObject({
      parent: 'PROJ-140',
      status: 'failed',
      label: 'QA · lỗi',
      subtasks: null,
    });
  });

  it('labels the END node from the pull request', () => {
    expect(prEndLabel(undefined)).toBe('Chưa có PR');
    expect(prEndLabel(pr(223, 'X-1', 'none', 'draft'))).toBe('PR #223 · nháp');
    expect(prEndLabel(pr(218, 'X-1', 'pass', 'open'))).toBe('PR #218 · CI pass');
    expect(prEndLabel(pr(7, 'X-1', 'none', 'open'))).toBe('PR #7');
  });

  it('builds the roster from the teams and the dashboard agents', () => {
    const roster = buildRoster(
      [GAME, { ...GAME, id: 'p', agents: [agent('QA', 'Haiku 5.5'), agent('Reviewer', 'Opus 5.5')] }],
      DEFAULT_SETTINGS,
    );
    expect(roster.map((role) => `${role.name} · ${role.model}`)).toEqual([
      'Team Lead · Opus 5.5',
      'Design · Opus 5.5',
      'Develop · Sonnet 5.5',
      'QA · Sonnet 5.5',
      'Reviewer · Opus 5.5',
      'Supervisor · Opus 5.5',
      'Scribe · Haiku 5.5',
      'Planner · Sonnet 5.5',
      'Assistant · Haiku 5.5',
    ]);
  });

  it('lists a last phase that waits for review on the Overview without a next agent', () => {
    const waiting = buildSessionRuns({
      sessions: [session('KAN-4', '2026-11-27T02:00:00.000Z')],
      teams: [GAME],
      issues: ISSUES,
      prs: [],
      planningFiles: () => [],
      today: '2026-11-27',
      reviews: NO_REVIEWS,
    });
    expect(activePhasesOf(waiting)).toMatchObject([
      { status: 'waiting', next: null, phaseIndex: 0, phaseCount: 1 },
    ]);
  });

  it('notices a last phase that finished as waiting for review, and stays quiet once it is approved', () => {
    const overview = (runs: AgentRun[]): AgentRunsOverview => ({
      runs,
      roster: [],
      today: { tokens: 0, costUsd: 0 },
      summary: summarizeRuns(runs),
      active: [],
      tickets: [],
    });
    const input = (turn: SessionInfo['turn'], reviews: Reviews = NO_REVIEWS) => {
      const entry = session('KAN-4', '2026-11-27T02:00:00.000Z', { turn });
      return {
        entry,
        runs: buildSessionRuns({
          sessions: [entry],
          teams: [GAME],
          issues: ISSUES,
          prs: [],
          planningFiles: () => [],
          today: '2026-11-27',
          reviews,
        }),
      };
    };
    const running = input('running');
    const stopped = input('stopped');
    expect(
      noticesBetween(overview(running.runs), overview(stopped.runs)).map((notice) => [
        notice.kind,
        notice.session,
        notice.next,
      ]),
    ).toEqual([['review', 'KAN-4 · Claude Code', null]]);
    const approved = input('stopped', {
      approvals: new Map([[stopped.entry.id, '2026-11-28T00:00:00.000Z']]),
      since: null,
    });
    expect(noticesBetween(overview(stopped.runs), overview(approved.runs))).toEqual([]);
  });

  it('notices a finished phase, a failed phase and a handoff that starts waiting', () => {
    const overview = (runs: AgentRun[]): AgentRunsOverview => ({
      runs,
      roster: [],
      today: { tokens: 0, costUsd: 0 },
      summary: summarizeRuns(runs),
      active: [],
      tickets: [],
    });
    const before = designSessions();
    const after = designSessions().map((entry) => {
      if (entry.title === 'PROJ-142 · Develop') return { ...entry, turn: 'stopped' as const };
      if (entry.title === 'PROJ-148 · Design') {
        return { ...entry, turn: 'failed' as const, error: 'server_error' };
      }
      if (entry.title === 'PROJ-149 · Develop') {
        return { ...entry, notification: { type: 'permission_prompt', message: '', at: at(20, 10, 0) } };
      }
      return entry;
    });
    const waiting = after.map((entry) =>
      entry.title === 'PROJ-142 · Develop'
        ? { ...entry, notification: { type: 'idle_prompt', message: '', at: at(20, 10, 30) } }
        : entry,
    );

    const first = noticesBetween(overview(build(before)), overview(build(after)));
    expect(
      first.map((notice: PhaseNotice) => [notice.kind, notice.session, notice.next, notice.error]),
    ).toEqual([
      ['done', 'PROJ-142 · Develop', 'QA', null],
      ['failed', 'PROJ-148 · Design', 'Develop', 'server_error'],
    ]);
    expect(first[0]?.files).toEqual(['PR #221']);

    const second = noticesBetween(overview(build(after)), overview(build(waiting)));
    expect(second.map((notice) => [notice.kind, notice.session, notice.next])).toEqual([
      ['waiting', 'PROJ-142 · Develop', 'QA'],
    ]);
    expect(noticesBetween(overview(build(waiting)), overview(build(waiting)))).toEqual([]);
    expect(noticesBetween(overview([]), overview(build(waiting)))).toEqual([]);
  });
});

describe('readPlanningFiles', () => {
  it('lists the files directly in .planning/<ticket>/ of every repository, oldest first', () => {
    const api = temp.create();
    const web = temp.create();
    mkdirSync(path.join(api, '.planning', 'PROJ-142', 'drafts'), { recursive: true });
    mkdirSync(path.join(web, '.planning', 'PROJ-142'), { recursive: true });
    writeFileSync(path.join(api, '.planning', 'PROJ-142', 'design.md'), 'a');
    writeFileSync(path.join(api, '.planning', 'PROJ-142', '.hidden'), 'a');
    writeFileSync(path.join(api, '.planning', 'PROJ-142', 'drafts', 'old.md'), 'a');
    writeFileSync(path.join(web, '.planning', 'PROJ-142', 'ui-notes.md'), 'a');
    writeFileSync(path.join(web, '.planning', 'PROJ-142', 'design.md'), 'duplicate name');

    expect(
      readPlanningFiles([api, web], 'PROJ-142')
        .map((entry) => entry.name)
        .sort(),
    ).toEqual(['design.md', 'ui-notes.md']);
    expect(readPlanningFiles([api, web], 'PROJ-143')).toEqual([]);
  });

  it('never leaves the planning folder: odd keys and links are not followed', () => {
    const repo = temp.create();
    const secret = temp.create();
    writeFileSync(path.join(secret, 'secret.md'), 'x');
    mkdirSync(path.join(repo, '.planning', 'PROJ-1'), { recursive: true });
    for (const key of ['..', '../..', 'PROJ-1/..', 'PROJ-1\\..\\..', 'proj-1', '']) {
      expect(readPlanningFiles([repo], key)).toEqual([]);
    }
    try {
      symlinkSync(secret, path.join(repo, '.planning', 'PROJ-2'), 'junction');
    } catch {
      return; // links cannot be created on this machine
    }
    expect(readPlanningFiles([repo], 'PROJ-2')).toEqual([]);
  });
});

// ---- Through the app --------------------------------------------------------------------------

interface Started {
  app: App;
  events: ServerEvent[];
  openTerminal: ReturnType<typeof vi.fn>;
  claudeHome: string;
}

async function start(options: { demo?: boolean; messenger?: SessionMessenger } = {}): Promise<Started> {
  const claudeHome = path.join(temp.create(), '.claude');
  mkdirSync(path.join(claudeHome, 'projects'), { recursive: true });
  const openTerminal = vi.fn(async () => undefined);
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: options.demo ?? false },
    system: { openTerminal },
    claudeHome,
    messenger: options.messenger ?? { send: async () => undefined },
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    openUrl: async () => undefined,
  });
  apps.push(app);
  const events: ServerEvent[] = [];
  app.bus.subscribe((event) => events.push(event));
  return { app, events, openTerminal, claudeHome };
}

const overviewOf = async (app: App) =>
  (await app.server.inject({ method: 'GET', url: '/api/agent-runs' })).json() as AgentRunsOverview;
const chatOf = async (app: App, runId: string, phase: number) =>
  (
    await app.server.inject({
      method: 'GET',
      url: `/api/agent-runs/${encodeURIComponent(runId)}/phases/${phase}/chat`,
    })
  ).json() as SessionChatMessage[];

describe('demo mode', () => {
  it('lists exactly the runs of the design, in its order', async () => {
    const { app } = await start({ demo: true });
    const overview = await overviewOf(app);

    expect(overview.runs.map((run) => run.id)).toEqual([
      'p140',
      'r1',
      'r2',
      'r3',
      'r11',
      'p146',
      'r4',
      'r12',
      'cc1',
      'pl3',
      'as1',
      'r5',
      'pl1',
      'pl2',
      'r6',
      'pl4',
      'pl5',
      'r7',
      'r8',
      'r9',
      'r10',
    ]);
    expect(overview.summary).toEqual({ openRuns: 7, runningPhases: 3, waitingPhases: 3, failedPhases: 1 });
    expect(overview.today).toEqual({ tokens: 2_410_000, costUsd: 15.52 });
    expect(overview.roster.map((role) => `${role.name} · ${role.model}`)).toEqual([
      'Team Lead · Opus 5.5',
      'Design · Opus 5.5',
      'Develop · Sonnet 5.5',
      'QA · Sonnet 5.5',
      'Supervisor · Opus 5.5',
      'Scribe · Haiku 5.5',
      'Planner · Sonnet 5.5',
      'Assistant · Haiku 5.5',
    ]);
    expect(overview.runs.map((run) => currentPhaseLabel(run))).toEqual([
      'Hoàn tất',
      'Develop · đang chạy',
      'Chờ xác nhận bàn giao → Develop',
      'QA · lỗi',
      'Chưa bắt đầu',
      'Hoàn tất',
      'Design · đang chạy',
      'Develop · đang chạy',
      'Claude Code xong · chờ bạn duyệt',
      'Planner xong · chờ bạn duyệt',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
      'Hoàn tất',
    ]);
    expect(overview.active.map((phase) => [phase.session, phase.status])).toEqual([
      ['PROJ-142 · Develop', 'running'],
      ['PROJ-147 · Design', 'waiting'],
      ['PROJ-149 · QA', 'failed'],
      ['PROJ-148 · Design', 'running'],
      ['PROJ-154 · Develop', 'running'],
      ['PROJ-151 · Claude Code', 'waiting'],
      ['Onboarding 2 bạn mới tháng 12 · Planner', 'waiting'],
    ]);
  });

  it('shows the dashboard agents with the data of their runs', async () => {
    const { app } = await start({ demo: true });
    const runs = (await overviewOf(app)).runs;
    expect(runs.find((run) => run.id === 'pl1')).toMatchObject({
      team: 'Cá nhân',
      plugin: 'dev-cockpit',
      key: 'PLAN',
      job: 'Giảm thời gian vào lobby dưới 1 giây',
      type: 'Plan',
      date: '2026-11-19',
      end: 'Bạn đã duyệt · plan v14',
      handoffs: [],
    });
    expect(runs.find((run) => run.id === 'pl1')?.phases[0]).toMatchObject({ st: 'done' });
    expect(runs.find((run) => run.id === 'pl2')).toMatchObject({ end: 'Bạn đã duyệt · plan v6' });
    expect(runs.find((run) => run.id === 'r6')?.phases[0]).toMatchObject({
      st: 'done',
      tokens: 880_000,
      costUsd: 9.4,
      contextPercent: 44,
      durationMs: 19 * MINUTE,
      out: ['grade_eval_FY2026_2nd_toi_20261118.md'],
    });
    expect(runs.find((run) => run.id === 'r6')?.phases[0]?.role).toMatchObject({
      name: 'Supervisor',
      model: 'Opus 5.5',
      color: '#E89BD8',
      task: 'đánh giá grade roles',
    });
  });

  it('serves the sample conversation of each phase', async () => {
    const { app } = await start({ demo: true });
    expect(await chatOf(app, 'r1', 1)).toEqual([
      { kind: 'from', text: 'Nhận bàn giao: design.md' },
      { kind: 'assistant', text: 'Mình là agent Develop, nhiệm vụ implement theo design cho PROJ-142.' },
      { kind: 'tool', text: 'Read .planning/PROJ-142/design.md' },
      { kind: 'tool', text: 'Write PR #221 (đang làm)' },
      { kind: 'assistant', text: 'Đang làm… (18m, 412k token)' },
    ]);
    expect(await chatOf(app, 'r1', 0)).toEqual([
      {
        kind: 'from',
        text: 'Sub-task PROJ-142: Refactor lobby socket handlers · nhận bàn giao từ PROJ-140 · Team Lead: requirement.md, tasks.md',
      },
      { kind: 'assistant', text: 'Mình là agent Design, nhiệm vụ thiết kế giải pháp cho PROJ-142.' },
      { kind: 'tool', text: 'Read Jira PROJ-142' },
      { kind: 'tool', text: 'Write .planning/PROJ-142/design.md' },
      { kind: 'result', text: 'Đã xong phase Design. Bàn giao: design.md' },
    ]);
    expect((await chatOf(app, 'r3', 2)).at(-1)).toEqual({
      kind: 'error',
      text: 'test-report.md (3/24 fail)',
    });
    expect((await chatOf(app, 'r5', 2)).map((message) => message.kind)).toEqual([
      'from',
      'assistant',
      'tool',
      'tool',
      'from',
      'result',
    ]);
    expect((await chatOf(app, 'r6', 0))[0]).toEqual({
      kind: 'from',
      text: 'Ticket GRADE: Đánh giá grade roles FY2026_2nd · lần #3',
    });
    expect(await chatOf(app, 'r1', 2)).toEqual([]);
    expect(
      (await app.server.inject({ method: 'GET', url: '/api/agent-runs/nope/phases/0/chat' })).statusCode,
    ).toBe(404);
    expect(
      (await app.server.inject({ method: 'GET', url: '/api/agent-runs/r1/phases/9/chat' })).statusCode,
    ).toBe(404);
  });

  it('appends a sent message the way the prototype does, without calling Claude or opening a terminal', async () => {
    const { app, openTerminal } = await start({ demo: true });
    const response = await app.server.inject({
      method: 'POST',
      url: '/api/agent-runs/r1/phases/1/messages',
      payload: { text: ' chạy lại test reconnect ' },
    });
    expect((response.json() as SessionChatMessage[]).slice(-2)).toEqual([
      { kind: 'user', text: 'chạy lại test reconnect' },
      { kind: 'assistant', text: 'Đã nhận. Mình sẽ xử lý trong session PROJ-142 · Develop.' },
    ]);
    expect(await chatOf(app, 'r1', 1)).toHaveLength(7);
    expect(await chatOf(app, 'r1', 0)).toHaveLength(5);

    const planner = await app.server.inject({
      method: 'POST',
      url: '/api/agent-runs/pl1/phases/0/messages',
      payload: { text: 'ok' },
    });
    expect((planner.json() as SessionChatMessage[]).at(-1)?.text).toBe(
      'Đã nhận. Mình sẽ xử lý trong session Giảm thời gian vào lobby dưới 1 giây · Planner.',
    );

    const opened = await app.server.inject({
      method: 'POST',
      url: '/api/agent-runs/r1/phases/1/open-session',
    });
    expect(opened.statusCode).toBe(200);
    expect(openTerminal).not.toHaveBeenCalled();
    expect(
      (
        await app.server.inject({
          method: 'POST',
          url: '/api/agent-runs/r1/phases/1/messages',
          payload: { text: '' },
        })
      ).statusCode,
    ).toBe(400);
  });
});

describe('real data', () => {
  const DESIGN = '11111111-0000-4000-8000-000000000001';
  const DEVELOP = '11111111-0000-4000-8000-000000000002';

  async function withTeam() {
    const workspace = temp.create();
    const repo = path.join(workspace, 'gameboard-api');
    mkdirSync(path.join(repo, '.git'), { recursive: true });
    mkdirSync(path.join(repo, '.planning', 'PROJ-142'), { recursive: true });
    const design = path.join(repo, '.planning', 'PROJ-142', 'design.md');
    writeFileSync(design, '# design');
    utimesSync(design, new Date(2026, 10, 20, 10, 0), new Date(2026, 10, 20, 10, 0));

    const started = await start();
    const { app } = started;
    await app.server.inject({
      method: 'POST',
      url: '/api/storage/change-folder',
      payload: { target: 'workspace', folder: workspace },
    });
    app.teams.insert({ ...GAME, pluginDir: path.join(workspace, 'aidd-game') });
    app.jira.replace(ISSUES, new Date());
    app.prs.replace(PRS);
    const hook = (id: string, name: string, extra: object = {}) =>
      app.server.inject({
        method: 'POST',
        url: '/hooks/claude',
        payload: { session_id: id, hook_event_name: name, cwd: repo, ...extra },
      });
    return { ...started, repo, hook };
  }

  it('is empty before any session, and lists the runs of the dashboard agents', async () => {
    const { app } = await start();
    expect(await overviewOf(app)).toMatchObject({
      runs: [],
      today: { tokens: 0, costUsd: 0 },
      summary: { openRuns: 0, runningPhases: 0, waitingPhases: 0, failedPhases: 0 },
      active: [],
      tickets: [],
    });

    const run = app.ownRuns.start({
      agent: 'scribe',
      kind: 'log',
      title: 'Log họp · Daily',
      model: 'Haiku 5.5',
      effort: 'low',
      startedAt: new Date(),
    });
    const overview = await overviewOf(app);
    expect(overview.runs.map((entry) => [entry.id, entry.key, entry.type, entry.end])).toEqual([
      [run.id, 'LOG', 'Log', '—'],
    ]);
    expect(overview.summary.runningPhases).toBe(1);
  });

  it('turns hook events into a run, live, with handoff files from .planning/', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 42));
    const { app, events, hook } = await withTeam();
    await overviewOf(app);
    const published = (): number => events.filter((event) => event.type === 'agent-runs.changed').length;
    const before = published();

    await hook(DESIGN, 'SessionStart', { source: 'startup', session_title: 'PROJ-142 · Design' });
    expect(published()).toBe(before + 1);

    let overview = await overviewOf(app);
    expect(overview.runs.map((run) => [run.key, run.lead, run.parent])).toEqual([
      ['PROJ-140', true, null],
      ['PROJ-142', false, 'PROJ-140'],
      ['PROJ-147', false, 'PROJ-140'],
      ['PROJ-149', false, 'PROJ-140'],
      ['PROJ-152', false, 'PROJ-140'],
    ]);
    expect(states(runOf(overview.runs, 'PROJ-140'))).toEqual(['pending']);
    expect(states(runOf(overview.runs, 'PROJ-142'))).toEqual(['running', 'pending', 'pending']);
    expect(overview.summary.runningPhases).toBe(1);

    vi.setSystemTime(new Date(2026, 10, 20, 10, 4));
    await hook(DESIGN, 'Stop', { last_assistant_message: 'Đã viết design.md' });
    vi.setSystemTime(new Date(2026, 10, 20, 10, 5));
    await hook(DESIGN, 'Notification', { notification_type: 'idle_prompt', message: 'Claude is waiting' });
    overview = await overviewOf(app);
    let run = runOf(overview.runs, 'PROJ-142');
    expect(states(run)).toEqual(['waiting', 'pending', 'pending']);
    expect(run.phases[0]).toMatchObject({ out: ['design.md'], durationMs: 23 * MINUTE, sessionId: DESIGN });
    expect(run.handoffs[0]).toEqual({ st: 'waiting', at: null, files: ['design.md'] });

    vi.setSystemTime(new Date(2026, 10, 20, 10, 6));
    await hook(DEVELOP, 'SessionStart', { source: 'startup', session_title: 'PROJ-142 · Develop' });
    run = runOf((await overviewOf(app)).runs, 'PROJ-142');
    expect(states(run)).toEqual(['done', 'running', 'pending']);
    expect(run.handoffs[0]).toEqual({
      st: 'done',
      at: new Date(2026, 10, 20, 10, 6).toISOString(),
      files: ['design.md'],
    });
    expect(run.phases[1]?.out).toEqual(['PR #221 (đang làm)']);

    const notices = events
      .filter((event) => event.type === 'agent-runs.notice')
      .map((event) => event.payload as PhaseNotice);
    expect(notices.map((notice) => [notice.kind, notice.session, notice.next])).toEqual([
      ['done', 'PROJ-142 · Design', 'Develop'],
      ['waiting', 'PROJ-142 · Design', 'Develop'],
    ]);
  });

  it('shows a waiting phase on the Overview and announces it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 42));
    const { app, hook } = await withTeam();
    await overviewOf(app);

    await hook(DESIGN, 'SessionStart', { source: 'startup', session_title: 'PROJ-142 · Design' });
    expect(app.overview.get().phases).toMatchObject([
      {
        name: 'PROJ-142 · Design',
        model: 'Opus 5.5 · sub-task của PROJ-140',
        task: 'PROJ-142',
        title: 'Refactor lobby socket handlers',
        status: 'running',
        progress: 33,
        step: 'Phase 1/3 · đang chạy',
      },
    ]);
    expect(app.overview.get().kpis).toMatchObject({ runningPhases: 1, waitingConfirm: 0 });

    vi.setSystemTime(new Date(2026, 10, 20, 10, 4));
    await hook(DESIGN, 'Stop', { last_assistant_message: 'Đã viết design.md' });
    await hook(DESIGN, 'Notification', { notification_type: 'idle_prompt', message: 'Claude is waiting' });
    vi.setSystemTime(new Date(2026, 10, 20, 10, 7));

    const overview = app.overview.get();
    expect(overview.phases).toMatchObject([
      { status: 'waiting', step: 'Xong · chờ bạn xác nhận bàn giao → Develop', time: '22m' },
    ]);
    expect(overview.attention).toEqual([
      {
        // The end of the phase is part of the id: if it stops again later, that is a new item.
        id: expect.stringMatching(/^approve:.+:0:2026-11-20T[\d:.]+Z$/),
        kind: 'approve',
        when: '3 phút trước',
        title: 'PROJ-142 · Design xong, chờ bạn xác nhận bàn giao → Develop',
        action: { label: 'Mở session', link: '/agents' },
      },
    ]);
    const board = overview.jira.columns.flatMap((column) => column.tickets);
    const story = board.find((ticket) => ticket.key === 'PROJ-140');
    expect(story?.subtasks.find((sub) => sub.key === 'PROJ-142')).toMatchObject({
      status: 'waiting',
      text: 'Chờ bạn xác nhận → Develop',
    });
    expect(app.notifications.state().items.map((item) => [item.rule, item.title, item.body])).toEqual([
      ['nConfirm', 'AIDD chờ bạn xác nhận', 'PROJ-142 · Design xong, chờ bạn xác nhận bàn giao → Develop'],
      ['nDone', 'Phase hoàn thành', 'PROJ-142 · Design xong · bàn giao design.md'],
    ]);
  });

  it('approves the phase that stopped last but refuses the one AIDD waits on in its session', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 8, 0));
    const { app, hook } = await withTeam();
    const LEAD = '11111111-0000-4000-8000-000000000009';
    const base = '/api/agent-runs/aidd%3APROJ-160/phases';
    await hook(DESIGN, 'SessionStart', { source: 'startup', session_title: 'PROJ-160 · Design' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 5));
    await hook(DESIGN, 'Stop', { last_assistant_message: 'Xong' });
    await hook(DESIGN, 'Notification', { notification_type: 'idle_prompt', message: 'Claude is waiting' });
    await hook(LEAD, 'SessionStart', { source: 'startup', session_title: 'PROJ-160 · Team Lead' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 20));
    await hook(LEAD, 'Stop', { last_assistant_message: 'Đã rã việc' });

    const run = runOf((await overviewOf(app)).runs, 'PROJ-160');
    expect(states(run)).toEqual(['waiting', 'waiting', 'pending', 'pending']);

    // The Design phase waits for AIDD's confirmation in its session.
    const refused = await app.server.inject({ method: 'POST', url: `${base}/1/approve` });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({
      error: { message: 'AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận' },
    });
    // The Team Lead stopped last: its result is the one to review.
    vi.setSystemTime(new Date(2026, 10, 20, 9, 30));
    const approved = await app.server.inject({ method: 'POST', url: `${base}/0/approve` });
    expect(approved.statusCode).toBe(200);
    expect(states(runOf((approved.json() as AgentRunsOverview).runs, 'PROJ-160'))).toEqual([
      'done',
      'waiting',
      'pending',
      'pending',
    ]);
  });

  it('opens the session of a phase and sends it a message', async () => {
    const { app, hook, openTerminal, repo, claudeHome } = await withTeam();
    // Claude Code resumes a session from its transcript, so the session must have one.
    const transcript = path.join(claudeHome, 'projects', 'gameboard-api', `${DEVELOP}.jsonl`);
    mkdirSync(path.dirname(transcript), { recursive: true });
    writeFileSync(transcript, '');
    await hook(DEVELOP, 'SessionStart', {
      source: 'startup',
      session_title: 'PROJ-142 · Develop',
      transcript_path: transcript,
    });
    const run = runOf((await overviewOf(app)).runs, 'PROJ-142');
    const base = `/api/agent-runs/${encodeURIComponent(run.id)}/phases`;

    expect((await app.server.inject({ method: 'POST', url: `${base}/1/open-session` })).statusCode).toBe(200);
    expect(openTerminal).toHaveBeenCalledExactlyOnceWith(path.resolve(repo), ['claude', '--resume', DEVELOP]);

    const sent = await app.server.inject({
      method: 'POST',
      url: `${base}/1/messages`,
      payload: { text: 'tiếp tục' },
    });
    expect(sent.statusCode).toBe(200);
    expect((sent.json() as SessionChatMessage[]).at(-1)).toEqual({ kind: 'user', text: 'tiếp tục' });

    // A phase that has not started has no session to open or to write to.
    expect((await app.server.inject({ method: 'POST', url: `${base}/2/open-session` })).statusCode).toBe(400);
    expect(
      (await app.server.inject({ method: 'POST', url: `${base}/2/messages`, payload: { text: 'x' } }))
        .statusCode,
    ).toBe(400);
    expect(await chatOf(app, run.id, 2)).toEqual([]);
  });

  it('shows no AIDD runs while "Plugin AIDD" is switched off', async () => {
    const { app, hook } = await withTeam();
    await hook(DEVELOP, 'SessionStart', { source: 'startup', session_title: 'PROJ-142 · Develop' });
    expect((await overviewOf(app)).runs).not.toHaveLength(0);
    app.settings.update({ on: { aidd: false } });
    expect((await overviewOf(app)).runs).toEqual([]);
  });
});

describe('review of a stopped session', () => {
  const SESSION = '11111111-0000-4000-8000-000000000003';

  async function startAt(hour: number, minute: number) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, hour, minute));
    const started = await start();
    started.app.jira.replace([issue('KAN-4', 'Thêm trang cài đặt', 'Task', null, true)], new Date());
    const hook = (name: string, extra: object = {}) =>
      started.app.server.inject({
        method: 'POST',
        url: '/hooks/claude',
        payload: {
          session_id: SESSION,
          hook_event_name: name,
          cwd: temp.create(),
          ...extra,
        },
      });
    const approve = (runId = 'session:KAN-4') =>
      started.app.server.inject({
        method: 'POST',
        url: `/api/agent-runs/${encodeURIComponent(runId)}/phases/0/approve`,
      });
    return { ...started, hook, approve };
  }

  const runOfSession = async (app: App): Promise<AgentRun> =>
    (await overviewOf(app)).runs.find((candidate) => candidate.id === 'session:KAN-4') as AgentRun;

  it('waits for your review until you approve it, and again when the agent stops once more', async () => {
    const { app, events, hook, approve } = await startAt(9, 0);
    await overviewOf(app);
    await hook('SessionStart', { source: 'startup', session_title: 'KAN-4' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 20));
    await hook('Stop', { last_assistant_message: 'Xong' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 30));

    const waiting = await runOfSession(app);
    expect(states(waiting)).toEqual(['waiting']);
    expect(currentPhaseLabel(waiting)).toBe('Claude Code xong · chờ bạn duyệt');
    expect(app.overview.get().phases).toMatchObject([
      { name: 'KAN-4 · Claude Code', status: 'waiting', step: 'Xong · chờ bạn duyệt kết quả', progress: 100 },
    ]);
    expect(app.overview.get().attention).toEqual([
      {
        id: expect.stringMatching(/^approve:session:KAN-4:0:/),
        kind: 'approve',
        when: '10 phút trước',
        title: 'KAN-4 · Claude Code xong, chờ bạn duyệt kết quả',
        action: { label: 'Xem kết quả', link: '/agents' },
      },
    ]);
    const board = app.overview.get().jira.columns.flatMap((column) => column.tickets);
    expect(board.find((ticket) => ticket.key === 'KAN-4')).toMatchObject({
      status: 'waiting',
      text: 'Claude Code xong · chờ bạn duyệt',
    });
    expect(app.notifications.state().items.map((item) => [item.rule, item.title, item.body])).toEqual([
      ['nDone', 'Agent xong, chờ bạn duyệt', 'KAN-4 · Claude Code xong'],
    ]);

    const approved = await approve();
    expect(approved.statusCode).toBe(200);
    expect(
      states((approved.json() as AgentRunsOverview).runs.find((r) => r.id === 'session:KAN-4') as AgentRun),
    ).toEqual(['done']);
    // The Overview shares one build of the runs within a request.
    await new Promise((resolve) => setImmediate(resolve));
    expect(app.overview.get().attention).toEqual([]);
    const changed = events.filter((event) => event.type === 'agent-runs.changed').at(-1);
    expect(
      (changed?.payload as AgentRunsOverview).runs.find((entry) => entry.id === 'session:KAN-4')?.phases[0]
        ?.st,
    ).toBe('done');
    expect((await approve()).statusCode).toBe(400);

    vi.setSystemTime(new Date(2026, 10, 20, 9, 40));
    await hook('UserPromptSubmit', { prompt: 'sửa thêm' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 45));
    await hook('Stop', { last_assistant_message: 'Đã sửa' });
    expect(states(await runOfSession(app))).toEqual(['waiting']);
  });

  it('keeps a phase that stopped before the dashboard knew about reviews as done', async () => {
    const { app, hook } = await startAt(9, 0);
    // The server started at 09:00; this session stopped earlier than that.
    vi.setSystemTime(new Date(2026, 10, 20, 8, 0));
    await hook('SessionStart', { source: 'startup', session_title: 'KAN-4' });
    await hook('Stop', { last_assistant_message: 'Xong' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 30));
    expect(states(await runOfSession(app))).toEqual(['done']);
  });

  it('refuses to approve a phase that does not wait for review', async () => {
    const { app } = await start({ demo: true });
    const approve = (target: string) =>
      app.server.inject({ method: 'POST', url: `/api/agent-runs/${target}/approve` });
    const handoff = await approve('r2/phases/0');
    expect(handoff.statusCode).toBe(400);
    expect(handoff.json()).toMatchObject({
      error: { message: 'AIDD đang chờ bạn xác nhận trong session, mở session để xác nhận' },
    });
    expect((await approve('r1/phases/1')).statusCode).toBe(400);
    expect((await approve('nope/phases/0')).statusCode).toBe(404);

    const approved = await approve('cc1/phases/0');
    expect(approved.statusCode).toBe(200);
    const overview = approved.json() as AgentRunsOverview;
    expect(overview.runs.find((run) => run.id === 'cc1')?.phases[0]?.st).toBe('done');
    expect(overview.summary.waitingPhases).toBe(2);
  });

  it('leaves the proposal of a dashboard agent to its own screen', async () => {
    const { app } = await start();
    const run = app.ownRuns.start({
      agent: 'planner',
      kind: 'plan',
      title: 'Giảm thời gian vào lobby · đề xuất từ nhật ký 20/11',
      model: 'Sonnet 5.5',
      effort: 'medium',
      startedAt: new Date(),
    });
    app.ownRuns.finish(
      run.id,
      { durationMs: 1, tokens: 1, costUsd: 0, contextPercent: 1, sessionId: null, end: 'Chờ bạn duyệt' },
      'waiting',
    );
    const refused = await app.server.inject({
      method: 'POST',
      url: `/api/agent-runs/${run.id}/phases/0/approve`,
    });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({
      error: { message: 'Đề xuất của agent này được duyệt ở màn Việc cá nhân hoặc Grade' },
    });
    expect(app.ownRuns.get(run.id)?.status).toBe('waiting');
  });
});

describe('review and "Nhắn cho agent"', () => {
  const SESSION = '11111111-0000-4000-8000-000000000004';

  /** A messenger that behaves like the headless resume: it fires the dashboard's own hooks, then exits. */
  async function startMessaging(
    hooksOfTurn: (hook: (name: string, extra?: object) => Promise<unknown>) => Promise<void>,
  ) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 0));
    let app: App | null = null;
    const hook = (name: string, extra: object = {}) =>
      (app as App).server.inject({
        method: 'POST',
        url: '/hooks/claude',
        payload: { session_id: SESSION, hook_event_name: name, cwd: workDir, ...extra },
      });
    let answered = 0;
    const workDir = temp.create();
    const started = await start({
      messenger: {
        send: async () => {
          vi.setSystemTime(new Date(2026, 10, 20, 9, 40));
          try {
            await hooksOfTurn(hook);
          } finally {
            answered += 1;
          }
        },
      },
    });
    app = started.app;
    app.jira.replace([issue('KAN-4', 'Thêm trang cài đặt', 'Task', null, true)], new Date());
    const transcript = path.join(started.claudeHome, 'projects', 'work', `${SESSION}.jsonl`);
    mkdirSync(path.dirname(transcript), { recursive: true });
    writeFileSync(transcript, '');
    await hook('SessionStart', { source: 'startup', session_title: 'KAN-4', transcript_path: transcript });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 20));
    await hook('Stop', { last_assistant_message: 'Xong' });
    vi.setSystemTime(new Date(2026, 10, 20, 9, 30));
    const approved = await app.server.inject({
      method: 'POST',
      url: '/api/agent-runs/session%3AKAN-4/phases/0/approve',
    });
    expect(approved.statusCode).toBe(200);
    const stateNow = async () =>
      ((await overviewOf(app as App)).runs.find((run) => run.id === 'session:KAN-4') as AgentRun).phases[0]
        ?.st;
    expect(await stateNow()).toBe('done');
    const send = async () => {
      const turns = answered + 1;
      const response = await (app as App).server.inject({
        method: 'POST',
        url: '/api/agent-runs/session%3AKAN-4/phases/0/messages',
        payload: { text: 'sửa thêm' },
      });
      expect(response.statusCode).toBe(200);
      // The answer (or the failure) has been taken in once the messenger is done with the turn.
      await vi.waitFor(() => expect(answered).toBe(turns));
      await new Promise((resolve) => setImmediate(resolve));
    };
    return { app: app as App, stateNow, send };
  }

  it('asks for review again after a message, although the headless resume ends the session as "other"', async () => {
    const { stateNow, send } = await startMessaging(async (hook) => {
      await hook('SessionStart', { source: 'resume' });
      await hook('UserPromptSubmit', { prompt: 'sửa thêm' });
      vi.setSystemTime(new Date(2026, 10, 20, 9, 41));
      await hook('Stop', { last_assistant_message: 'Đã sửa' });
      await hook('SessionEnd', { reason: 'other' });
    });
    await send();
    expect(await stateNow()).toBe('waiting');
  });

  it('asks for review again after a message even when no hook of that turn reached the dashboard', async () => {
    const { stateNow, send } = await startMessaging(async () => undefined);
    await send();
    expect(await stateNow()).toBe('waiting');
  });

  it('does not ask for review again when the message could not be delivered', async () => {
    const { app, stateNow, send } = await startMessaging(async () => {
      throw new Error('Chưa đăng nhập Claude Code');
    });
    const announced = () => app.notifications.state().items.length;
    const before = announced();
    await send();
    expect(await stateNow()).toBe('done');
    // The stop of the first turn was announced once; the failed message adds nothing.
    expect(announced()).toBe(before);
  });

  it('takes the session as accepted when the user really closes it', async () => {
    const { stateNow, send } = await startMessaging(async (hook) => {
      await hook('SessionStart', { source: 'resume' });
      await hook('UserPromptSubmit', { prompt: 'sửa thêm' });
      vi.setSystemTime(new Date(2026, 10, 20, 9, 41));
      await hook('Stop', { last_assistant_message: 'Đã sửa' });
      await hook('SessionEnd', { reason: 'prompt_input_exit' });
    });
    await send();
    expect(await stateNow()).toBe('done');
  });
});

describe('what Overview shows of the runs', () => {
  const noon = { now: () => new Date(2026, 10, 20, 12, 0) };
  const partOf = (runs: AgentRun[], clock: { now: () => Date } = noon) =>
    agentRunsOverviewPart(
      {
        overview: (): AgentRunsOverview => ({
          runs,
          roster: [],
          today: { tokens: 0, costUsd: 0 },
          summary: summarizeRuns(runs),
          active: activePhasesOf(runs),
          tickets: ticketStatusesOf(runs),
        }),
      } as unknown as AgentRunsService,
      clock,
    );
  const ownRun = (kind: 'plan' | 'grade'): AgentRun =>
    ownRunToAgentRun({
      id: `own-${kind}`,
      agent: kind === 'plan' ? 'planner' : 'supervisor',
      kind,
      key: kind === 'plan' ? 'PLAN' : 'GRADE',
      title: kind === 'plan' ? 'Giảm thời gian vào lobby' : 'Đánh giá grade roles',
      job: null,
      status: 'waiting',
      model: 'Sonnet 5.5',
      effort: 'medium',
      startedAt: at(20, 11, 0),
      durationMs: 4 * MINUTE,
      tokens: 1000,
      costUsd: 0.1,
      contextPercent: 5,
      sessionId: null,
      outputs: [],
      end: 'Chờ bạn duyệt',
      error: null,
    });

  it('shows a ticket whose phase is done and next one has not started as the run list does', () => {
    const runs = build([session('PROJ-150 · Develop', at(20, 9, 0))]);
    const work = partOf(runs).ticketWork();
    expect(work.get('PROJ-150')).toEqual({ status: 'idle', text: 'Develop · hoàn tất' });
    // Nothing started: still no agent line.
    expect(work.has('PROJ-152')).toBe(false);
  });

  it('sends the result of a PLAN run to Việc cá nhân and of a GRADE run to Grade', () => {
    const runs = [ownRun('plan'), ownRun('grade'), ...build([session('PROJ-150 · QA', at(20, 9, 0))])];
    const attention = partOf(runs).agentAttention();
    expect(attention.map((item) => [item.title, item.action.label, item.action.link])).toEqual([
      ['PLAN · Planner xong, chờ bạn duyệt kết quả', 'Xem kết quả', '/tasks'],
      ['GRADE · Supervisor xong, chờ bạn duyệt kết quả', 'Xem kết quả', '/grade'],
      ['PROJ-150 · QA xong, chờ bạn duyệt kết quả', 'Xem kết quả', '/agents'],
    ]);
  });

  it('counts only handoffs of AIDD as waiting for confirmation, not results waiting for review', () => {
    const runs = [ownRun('plan'), ...build()];
    const cards = partOf(runs).phases();
    expect(
      cards.filter((card) => card.status === 'waiting').map((card) => [card.name, card.handoff]),
    ).toEqual([
      ['PLAN · Planner', false],
      ['PROJ-147 · Design', true],
    ]);
  });

  it('counts a ticket done by an agent on the day it was approved, not the day the agent stopped', () => {
    const late = session('PROJ-150 · QA', at(19, 22, 0));
    const approvedToday: Reviews = { approvals: new Map([[late.id, at(20, 8, 0)]]), since: null };
    expect(partOf(build([late], approvedToday)).doneByAgentToday()).toBe(1);

    // Stopped and accepted yesterday: not today's.
    const yesterday = session('PROJ-151 · QA', at(19, 22, 0));
    const before: Reviews = { approvals: new Map(), since: at(20, 0, 0) };
    expect(partOf(build([yesterday], before)).doneByAgentToday()).toBe(0);

    // Stopped today and already accepted: today's.
    const today = session('PROJ-152 · QA', at(20, 7, 0));
    expect(partOf(build([today], { approvals: new Map(), since: at(20, 9, 0) })).doneByAgentToday()).toBe(1);
  });

  it('counts the run on the day its last stopped phase was approved, after a loop back to Develop', () => {
    const develop = session('PROJ-150 · Develop', at(19, 20, 0), { stoppedAt: at(19, 22, 0) });
    const qa = session('PROJ-150 · QA', at(19, 20, 30), { stoppedAt: at(19, 21, 0) });
    const approvedToday: Reviews = { approvals: new Map([[develop.id, at(20, 8, 0)]]), since: null };
    const runs = build([develop, qa], approvedToday);
    expect(partOf(runs).doneByAgentToday()).toBe(1);
    expect(partOf(runs, { now: () => new Date(2026, 10, 19, 23, 0) }).doneByAgentToday()).toBe(0);
  });

  it('counts the run on the day the user approved it, not the day the agent stopped', () => {
    const qa = session('PROJ-150 · QA', at(19, 22, 0));
    const approved: Reviews = { approvals: new Map([[qa.id, at(20, 8, 0)]]), since: null };
    const runs = build([qa], approved);
    expect(partOf(runs).doneByAgentToday()).toBe(1);
    expect(partOf(runs, { now: () => new Date(2026, 10, 19, 23, 0) }).doneByAgentToday()).toBe(0);
  });

  it('counts the run on the day its PR was merged, when that is later than the stop', () => {
    const qa = session('PROJ-150 · QA', at(19, 20, 0), { stoppedAt: at(19, 22, 0) });
    const runs = orderRuns(
      buildAiddRuns({
        sessions: [qa],
        teams: [GAME],
        issues: ISSUES,
        prs: [{ ...pr(230, 'PROJ-150', 'pass', 'merged'), mergedAt: at(20, 9, 0) }],
        planningFiles: () => [],
        today: '2026-11-20',
        reviews: NO_REVIEWS,
      }),
      [],
    );
    expect(partOf(runs).doneByAgentToday()).toBe(1);
    expect(partOf(runs, { now: () => new Date(2026, 10, 19, 23, 0) }).doneByAgentToday()).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import {
  assignHandoffFiles,
  detectRounds,
  identifySession,
  isManualSubtask,
  isSameAgent,
  orderPhases,
  phaseStateOf,
  phasesFor,
  planningFileNameOf,
  roleKindOf,
  teamIndexOf,
  waitsForUser,
} from './aidd-conventions.js';

const iso = (hour: number, minute: number): string => new Date(2026, 10, 20, hour, minute).toISOString();
const named = (title: string | null, agentType: string | null = null, branch: string | null = null) =>
  identifySession({ title, agentType, branch });

describe('identifySession', () => {
  it('reads `<công việc> · <agent>` from the session name', () => {
    expect(named('PROJ-142 · Develop')).toEqual({ work: 'PROJ-142', agent: 'Develop', plugin: null });
    expect(named('PROJ-140 · Team Lead', 'aidd-game:team-lead')).toEqual({
      work: 'PROJ-140',
      agent: 'Team Lead',
      plugin: 'aidd-game',
    });
    expect(named('PROJ-9 - QA')).toMatchObject({ work: 'PROJ-9', agent: 'QA' });
  });

  it('falls back to the agent of the session and to the ticket key in the title or branch', () => {
    expect(named('PROJ-150 rate limit', 'aidd-game:develop')).toEqual({
      work: 'PROJ-150',
      agent: 'develop',
      plugin: 'aidd-game',
    });
    expect(named(null, 'qa', 'feature/PROJ-150-rate-limit')).toEqual({
      work: 'PROJ-150',
      agent: 'qa',
      plugin: null,
    });
  });

  it('does not take other sessions for AIDD phases', () => {
    expect(named('Sửa lỗi build · ghi chú')).toBeNull();
    expect(named('PROJ-150 rate limit')).toBeNull();
    expect(named(null, 'aidd-game:develop', 'main')).toBeNull();
    expect(named(null)).toBeNull();
  });
});

describe('roles and phase order', () => {
  it('recognises the four roles of the design by name', () => {
    expect(['Team Lead', 'team-lead', 'lead', 'TL'].map(roleKindOf)).toEqual([
      'lead',
      'lead',
      'lead',
      'lead',
    ]);
    expect(['Design', 'designer', 'architect'].map(roleKindOf)).toEqual(['design', 'design', 'design']);
    expect(['Develop', 'dev', 'Developer'].map(roleKindOf)).toEqual(['dev', 'dev', 'dev']);
    expect(['QA', 'tester', 'Test'].map(roleKindOf)).toEqual(['qa', 'qa', 'qa']);
    expect(roleKindOf('Reviewer')).toBeNull();
    expect(isSameAgent('develop', 'Develop')).toBe(true);
    expect(isSameAgent('dev', 'Develop')).toBe(true);
    expect(isSameAgent('Reviewer', 'reviewer')).toBe(true);
    expect(isSameAgent('Reviewer', 'QA')).toBe(false);
  });

  it('orders agents Team Lead → Design → Develop → QA whatever the file order, unknown ones last', () => {
    const scanned = ['Design', 'Develop', 'QA', 'Reviewer', 'Team Lead'].map((name) => ({ name }));
    expect(orderPhases(scanned).map((agent) => agent.name)).toEqual([
      'Team Lead',
      'Design',
      'Develop',
      'QA',
      'Reviewer',
    ]);
  });

  it('gives a parent ticket the Team Lead, a sub-task everyone else, a single ticket all of them', () => {
    const agents = ['Team Lead', 'Design', 'Develop', 'QA'].map((name) => ({ name }));
    const names = (shape: 'parent' | 'subtask' | 'single') =>
      phasesFor(agents, shape).map((agent) => agent.name);
    expect(names('parent')).toEqual(['Team Lead']);
    expect(names('subtask')).toEqual(['Design', 'Develop', 'QA']);
    expect(names('single')).toEqual(['Team Lead', 'Design', 'Develop', 'QA']);
  });

  it('counts a sub-task of the user without a session as done by hand', () => {
    expect(isManualSubtask({ mine: true }, false)).toBe(true);
    expect(isManualSubtask({ mine: true }, true)).toBe(false);
    expect(isManualSubtask({ mine: false }, false)).toBe(false);
  });
});

describe('states', () => {
  const session = (turn: 'running' | 'stopped' | 'failed', type: string | null = null, ended = false) => ({
    turn,
    ended,
    endReason: ended ? 'prompt_input_exit' : null,
    notification: type ? { type, message: '', at: iso(10, 0) } : null,
  });

  it('derives the phase state from the session', () => {
    expect(phaseStateOf(null, false, true)).toBe('pending');
    expect(phaseStateOf(null, true, true)).toBe('skipped');
    expect(phaseStateOf(session('running'), false, false)).toBe('running');
    expect(phaseStateOf(session('stopped'), false, true)).toBe('done');
    expect(phaseStateOf(session('stopped'), false, false)).toBe('waiting');
    expect(phaseStateOf(session('stopped'), true, false)).toBe('done');
    expect(phaseStateOf(session('failed'), true, false)).toBe('failed');
  });

  it('waits for the user only when a finished, open session raised a notification that asks for them', () => {
    expect(waitsForUser(session('stopped', 'idle_prompt'))).toBe(true);
    expect(waitsForUser(session('stopped', 'permission_prompt'))).toBe(true);
    expect(waitsForUser(session('stopped', 'auth_success'))).toBe(false);
    expect(waitsForUser(session('stopped'))).toBe(false);
    expect(waitsForUser(session('running', 'permission_prompt'))).toBe(false);
    expect(waitsForUser(session('stopped', 'idle_prompt', true))).toBe(false);
    // The exit of a headless resume is not the user closing the session.
    expect(waitsForUser({ ...session('stopped', 'idle_prompt', true), endReason: 'other' })).toBe(true);
  });
});

describe('handoff files', () => {
  it('recognises a path that points directly into the ticket folder', () => {
    expect(planningFileNameOf('E:\\work\\api\\.planning\\PROJ-142\\design.md', 'PROJ-142')).toBe('design.md');
    expect(planningFileNameOf('/work/api/.planning/PROJ-142/design.md', 'PROJ-142')).toBe('design.md');
    expect(planningFileNameOf('/work/api/.planning/PROJ-147/design.md', 'PROJ-142')).toBeNull();
    expect(planningFileNameOf('/work/api/.planning/PROJ-142/sub/design.md', 'PROJ-142')).toBeNull();
    expect(planningFileNameOf('/work/api/src/PROJ-142/design.md', 'PROJ-142')).toBeNull();
  });

  it('gives a file to the phase that wrote it, else to the phase running when it was last changed', () => {
    const at = (hour: number, minute: number) => new Date(2026, 10, 20, hour, minute).getTime();
    const files = [
      { name: 'design.md', modifiedMs: at(11, 0) },
      { name: 'migration-plan.md', modifiedMs: at(9, 0) },
      { name: 'test-report.md', modifiedMs: at(10, 30) },
      { name: 'old-notes.md', modifiedMs: at(7, 0) },
    ];
    const phases = [
      { startedAt: iso(8, 45), written: ['E:/work/api/.planning/PROJ-147/design.md'] },
      { startedAt: null, written: [] },
      { startedAt: iso(10, 5), written: [] },
    ];
    expect(assignHandoffFiles('PROJ-147', files, phases)).toEqual([
      ['design.md', 'migration-plan.md'],
      [],
      ['test-report.md'],
    ]);
  });
});

describe('detectRounds', () => {
  it('counts one round when every phase ran once', () => {
    const result = detectRounds([
      { startedAt: iso(7, 40), resumes: [] },
      { startedAt: null, resumes: [] },
      { startedAt: iso(7, 50), resumes: [] },
      { startedAt: iso(8, 22), resumes: [] },
    ]);
    expect(result).toEqual({ rounds: [1, 1, 1, 1], loops: [] });
  });

  it('finds QA sending the work back to Develop, who reuses its session', () => {
    const result = detectRounds([
      { startedAt: iso(7, 40), resumes: [] },
      { startedAt: null, resumes: [] },
      { startedAt: iso(7, 50), resumes: [iso(8, 31)] },
      { startedAt: iso(8, 22), resumes: [iso(8, 45)] },
    ]);
    expect(result.rounds).toEqual([1, 1, 2, 2]);
    expect(result.loops).toEqual([{ from: 3, to: 2, at: iso(8, 31) }]);
  });

  it('does not count a session that is resumed while no other phase was active', () => {
    const result = detectRounds([
      { startedAt: iso(9, 0), resumes: [iso(9, 10), iso(9, 20)] },
      { startedAt: iso(9, 30), resumes: [] },
    ]);
    expect(result).toEqual({ rounds: [1, 1], loops: [] });
  });
});

describe('teamIndexOf', () => {
  const teams = [
    {
      plugin: 'aidd-game',
      repos: ['gameboard-api', 'gameboard-web'],
      agents: [{ name: 'Develop' }, { name: 'QA' }],
    },
    { plugin: 'aidd-platform', repos: ['platform-infra'], agents: [{ name: 'Develop' }] },
  ];
  const identity = (agent: string, plugin: string | null = null) => ({ work: 'PROJ-1', agent, plugin });

  it('prefers the plugin named by the agent, then the repository of the folder, then the first team', () => {
    expect(teamIndexOf(identity('develop', 'aidd-platform'), 'E:/work/gameboard-api', teams)).toBe(1);
    expect(teamIndexOf(identity('Develop'), 'E:\\work\\platform-infra', teams)).toBe(1);
    expect(teamIndexOf(identity('Develop'), 'E:/somewhere/else', teams)).toBe(0);
    expect(teamIndexOf(identity('QA'), 'E:/work/platform-infra', teams)).toBe(0);
    expect(teamIndexOf(identity('Reviewer'), null, teams)).toBe(-1);
  });
});

import { describe, expect, it } from 'vitest';
import { chibiOfPhase, chibiRoleOf, chibiRoleOfName, formatElapsed } from './agent-look';

const NOW = new Date('2026-11-20T10:15:00');
const minutesAgo = (minutes: number): string => new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe('chibiRoleOf', () => {
  it('knows the AIDD roles and the dashboard agents, and draws any other agent as a developer', () => {
    expect(chibiRoleOf('lead')).toBe('lead');
    expect(chibiRoleOf('qa')).toBe('qa');
    expect(chibiRoleOf('supervisor')).toBe('supervisor');
    expect(chibiRoleOf('claude-code')).toBe('dev');
  });
});

describe('chibiRoleOfName', () => {
  it('reads the agent from the name shown on screen', () => {
    expect(chibiRoleOfName('PROJ-142 · Develop')).toBe('dev');
    expect(chibiRoleOfName('PROJ-140 · Team Lead')).toBe('lead');
    expect(chibiRoleOfName('GRADE · Supervisor')).toBe('supervisor');
    expect(chibiRoleOfName('Claude Code')).toBe('dev');
  });
});

describe('chibiOfPhase', () => {
  it('turns the phase state into a mood', () => {
    const of = (st: Parameters<typeof chibiOfPhase>[0]['st']) =>
      chibiOfPhase({ roleId: 'dev', st, startedAt: null }, NOW).mood;
    expect(of('running')).toBe('working');
    expect(of('failed')).toBe('error');
    expect(of('done')).toBe('done');
    expect(of('pending')).toBe('idle');
    expect(of('skipped')).toBe('sleep');
    expect(of('waiting')).toBe('waiting');
  });

  it('waits for you when the work handed to it needs your approval', () => {
    expect(
      chibiOfPhase({ roleId: 'dev', st: 'pending', startedAt: null, waitingForYou: true }, NOW).mood,
    ).toBe('waiting');
  });

  it('acts out the scene of its role only while running', () => {
    expect(chibiOfPhase({ roleId: 'qa', st: 'running', startedAt: minutesAgo(5) }, NOW).scene).toBe('test');
    expect(chibiOfPhase({ roleId: 'design', st: 'running', startedAt: minutesAgo(5) }, NOW).scene).toBe(
      'design',
    );
    expect(chibiOfPhase({ roleId: 'qa', st: 'done', startedAt: minutesAgo(5) }, NOW).scene).toBeNull();
  });

  it('gets tired only after more than 90 minutes of running', () => {
    const at = (minutes: number) =>
      chibiOfPhase({ roleId: 'dev', st: 'running', startedAt: minutesAgo(minutes) }, NOW);
    expect(at(89).tired).toBe(false);
    expect(at(90).tired).toBe(false);
    expect(at(91)).toMatchObject({ tired: true, elapsed: '1 giờ 31 phút' });
    expect(chibiOfPhase({ roleId: 'dev', st: 'done', startedAt: minutesAgo(200) }, NOW).tired).toBe(false);
  });
});

describe('formatElapsed', () => {
  it('reads like the design', () => {
    expect(formatElapsed(102 * 60_000)).toBe('1 giờ 42 phút');
    expect(formatElapsed(45 * 60_000)).toBe('45 phút');
    expect(formatElapsed(120 * 60_000)).toBe('2 giờ');
  });
});

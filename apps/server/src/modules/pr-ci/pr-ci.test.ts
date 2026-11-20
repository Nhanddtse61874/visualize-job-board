import type { IntegrationStatus, PullRequest } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { Poller } from '../../background/poller.js';
import { makeTempHome } from '../../test/temp-home.js';
import { GhPrSource, PrSourceError, ciStateOf, ticketOf, type GhExec, type PrSource } from './pr-source.js';

const temp = makeTempHome();
const apps: App[] = [];

async function start(options: { prSource?: PrSource; demo?: boolean; home?: string } = {}): Promise<App> {
  const app = await createApp({
    config: { port: 4000, home: options.home ?? temp.create(), demo: options.demo ?? false },
    system: { pickFolder: async () => null, openTerminal: async () => undefined },
    prSource: options.prSource,
  });
  apps.push(app);
  return app;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const samplePr: PullRequest = {
  number: 218,
  title: 'Thông báo realtime',
  repo: 'acme/api',
  url: 'https://github.com/acme/api/pull/218',
  author: 'quanghuy',
  branch: 'feature/PROJ-145',
  ticket: 'PROJ-145',
  ci: 'pass',
  review: 'mine',
  mergedAt: null,
  meta: 'PROJ-145 · của quanghuy',
};

describe('ciStateOf', () => {
  it('is none without checks, fail if any failed, run if any is unfinished, else pass', () => {
    expect(ciStateOf([])).toBe('none');
    expect(ciStateOf([{ status: 'COMPLETED', conclusion: 'SUCCESS' }, { state: 'SUCCESS' }])).toBe('pass');
    expect(ciStateOf([{ status: 'COMPLETED', conclusion: 'SKIPPED' }])).toBe('pass');
    expect(ciStateOf([{ status: 'IN_PROGRESS', conclusion: '' }, { conclusion: 'SUCCESS' }])).toBe('run');
    expect(ciStateOf([{ state: 'PENDING' }])).toBe('run');
    expect(ciStateOf([{ conclusion: 'SUCCESS' }, { conclusion: 'FAILURE' }, { status: 'QUEUED' }])).toBe(
      'fail',
    );
    expect(ciStateOf([{ state: 'ERROR' }])).toBe('fail');
  });
});

describe('ticketOf', () => {
  it('finds a Jira key in the title or the branch', () => {
    expect(ticketOf('PROJ-142 Refactor lobby', '')).toBe('PROJ-142');
    expect(ticketOf('Refactor lobby', 'feature/PROJ-150-rate-limit')).toBe('PROJ-150');
    expect(ticketOf('Refactor lobby', 'main')).toBeNull();
  });
});

describe('GhPrSource', () => {
  const item = (number: number, extra: object = {}) => ({
    number,
    title: `PR ${number}`,
    repository: { nameWithOwner: 'acme/api' },
    author: { login: 'me' },
    isDraft: false,
    url: `https://github.com/acme/api/pull/${number}`,
    state: 'open',
    closedAt: null,
    ...extra,
  });

  function fakeGh(): { exec: GhExec; calls: string[][] } {
    const calls: string[][] = [];
    const exec: GhExec = async (args) => {
      calls.push([...args]);
      if (args[0] === 'pr') {
        const failing = String(args[2]).endsWith('/3');
        return JSON.stringify({
          headRefName: failing ? 'feature/PROJ-149-e2e' : 'feature/x',
          statusCheckRollup: failing ? [{ conclusion: 'FAILURE' }] : [{ conclusion: 'SUCCESS' }],
        });
      }
      if (args.includes('--review-requested=@me')) {
        return JSON.stringify([item(1, { title: 'PROJ-145 Thông báo', author: { login: 'quanghuy' } })]);
      }
      if (args.includes('--merged')) {
        return JSON.stringify([
          item(9, { state: 'merged', closedAt: new Date(2026, 10, 19, 9).toISOString() }),
        ]);
      }
      return JSON.stringify([item(1), item(2, { isDraft: true }), item(3)]);
    };
    return { exec, calls };
  }

  it('lists PRs to review, own open PRs and recently merged ones, each once', async () => {
    const { exec, calls } = fakeGh();
    const prs = await new GhPrSource(exec).list(new Date(2026, 10, 20, 10, 15));

    expect(prs.map((pr) => [pr.number, pr.review, pr.ci])).toEqual([
      [1, 'mine', 'pass'],
      [2, 'draft', 'pass'],
      [3, 'open', 'fail'],
      [9, 'merged', 'pass'],
    ]);
    expect(prs[0]).toMatchObject({ ticket: 'PROJ-145', meta: 'PROJ-145 · của quanghuy', repo: 'acme/api' });
    expect(prs[2]).toMatchObject({ ticket: 'PROJ-149', meta: 'PROJ-149 · feature/PROJ-149-e2e' });
    expect(prs[3]).toMatchObject({ meta: 'acme/api · merge 19/11', mergedAt: expect.any(String) });

    const merged = calls.find((call) => call.includes('--merged'));
    expect(merged).toContain('>=2026-11-13');
    expect(calls.filter((call) => call[0] === 'pr')).toHaveLength(3);
  });

  it('reports unreadable output as an error', async () => {
    const source = new GhPrSource(async () => 'not json');
    await expect(source.list(new Date())).rejects.toBeInstanceOf(PrSourceError);
  });
});

describe('PrsService', () => {
  it('caches the list, tells clients and survives a restart', async () => {
    const home = temp.create();
    const first = await start({ home, prSource: { list: async () => [samplePr] } });
    const events: string[] = [];
    first.bus.subscribe((event) => events.push(event.type));

    const response = await first.server.inject({ method: 'POST', url: '/api/prs/refresh' });
    expect(response.json()).toEqual([samplePr]);
    expect(events).toContain('prs.changed');
    expect(first.integrations.list()).toContainEqual({ id: 'git', state: 'ok' });
    await first.server.close();
    apps.length = 0;

    const second = await start({ home, prSource: { list: async () => [] } });
    expect((await second.server.inject({ method: 'GET', url: '/api/prs' })).json()).toEqual([samplePr]);
  });

  it('keeps the last list and flags the source when GitHub CLI is not signed in', async () => {
    let fail = false;
    const app = await start({
      prSource: {
        list: async () => {
          if (fail) throw new PrSourceError('unconfigured', 'Chưa đăng nhập GitHub CLI · chạy gh auth login');
          return [samplePr];
        },
      },
    });
    await app.prs.refresh();
    fail = true;

    expect(await app.prs.refresh()).toEqual([samplePr]);
    const status = app.integrations.list().find((entry: IntegrationStatus) => entry.id === 'git');
    expect(status).toEqual({
      id: 'git',
      state: 'unconfigured',
      detail: 'Chưa đăng nhập GitHub CLI · chạy gh auth login',
    });
  });

  it('does not read GitHub while "PR & CI" is switched off', async () => {
    const list = vi.fn(async () => [samplePr]);
    const app = await start({ prSource: { list } });
    app.settings.update({ on: { git: false } });

    expect(await app.prs.refresh()).toEqual([]);
    expect(list).not.toHaveBeenCalled();
  });

  it('demo mode shows the five pull requests of the design and never calls GitHub', async () => {
    const app = await start({ demo: true });
    const prs = (await app.server.inject({ method: 'GET', url: '/api/prs' })).json() as PullRequest[];
    expect(prs.map((pr) => [pr.number, pr.ci, pr.review])).toEqual([
      [218, 'pass', 'mine'],
      [221, 'run', 'draft'],
      [219, 'fail', 'open'],
      [223, 'none', 'draft'],
      [212, 'pass', 'merged'],
    ]);
    expect(prs[0]?.meta).toBe('PROJ-145 · của Quang Huy · hạn review 15:00');
    expect(await app.prs.refresh()).toEqual(prs);
  });
});

describe('Poller', () => {
  it('never runs the task twice at the same time and survives a failing run', async () => {
    let release: () => void = () => undefined;
    let runs = 0;
    const poller = new Poller(async () => {
      runs++;
      if (runs === 2) throw new Error('boom');
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    }, 60_000);

    const first = poller.tick();
    await poller.tick();
    expect(runs).toBe(1);
    release();
    await first;

    await poller.tick();
    expect(runs).toBe(2);
    const third = poller.tick();
    expect(runs).toBe(3);
    release();
    await third;
  });
});

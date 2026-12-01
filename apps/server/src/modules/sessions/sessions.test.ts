import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { IntegrationStatus, ServerEvent, SessionChatMessage, SessionInfo } from '@dev-cockpit/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../app.js';
import { makeTempHome } from '../../test/temp-home.js';
import { isSessionId, safeTranscriptPath } from './claude-home.js';
import { installHooks } from './hooks-install.js';
import type { SessionMessage, SessionMessenger } from './session-messenger.js';

const temp = makeTempHome();
const apps: App[] = [];

const ID = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-2222-4333-8444-555555555555';

function fakeMessenger() {
  const sent: SessionMessage[] = [];
  let settle: { resolve: () => void; reject: (error: Error) => void } | null = null;
  const messenger: SessionMessenger = {
    send: (message) => {
      sent.push(message);
      return new Promise<void>((resolve, reject) => {
        settle = { resolve, reject };
      });
    },
  };
  return {
    messenger,
    sent,
    async finish(error?: Error): Promise<void> {
      if (error) settle?.reject(error);
      else settle?.resolve();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

interface Started {
  app: App;
  claudeHome: string;
  openTerminal: ReturnType<typeof vi.fn>;
  events: ServerEvent[];
}

async function start(options: { demo?: boolean; messenger?: SessionMessenger } = {}): Promise<Started> {
  const claudeHome = path.join(temp.create(), '.claude');
  mkdirSync(path.join(claudeHome, 'projects'), { recursive: true });
  const openTerminal = vi.fn(async () => undefined);
  const app = await createApp({
    config: { port: 4000, home: temp.create(), demo: options.demo ?? false },
    system: { openTerminal },
    claudeHome,
    // Without a fake, sending is switched off: no test ever reaches the real Claude.
    messenger: options.messenger ?? null,
    // The background jobs also poll these; they must never reach GitHub, Atlassian or a browser.
    prSource: { list: async () => [] },
    jiraSource: { listMyIssues: async () => [] },
    openUrl: async () => undefined,
  });
  apps.push(app);
  const events: ServerEvent[] = [];
  app.bus.subscribe((event) => events.push(event));
  return { app, claudeHome, openTerminal, events };
}

afterEach(async () => {
  vi.useRealTimers();
  for (const app of apps.splice(0)) await app.server.close();
  temp.cleanup();
});

const hook = (app: App, payload: object) =>
  app.server.inject({ method: 'POST', url: '/hooks/claude', payload });
const sessionsOf = async (app: App) =>
  (await app.server.inject({ method: 'GET', url: '/api/sessions' })).json() as SessionInfo[];

/** A transcript with one finished turn, at the place Claude Code would write it. */
function writeTranscript(claudeHome: string, id: string, cwd: string, title?: string): string {
  const dir = path.join(claudeHome, 'projects', 'E--work-gameboard-api');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${id}.jsonl`);
  const lines = [
    ...(title ? [{ type: 'custom-title', customTitle: title, sessionId: id }] : []),
    {
      type: 'user',
      timestamp: '2026-11-20T02:05:00.000Z',
      cwd,
      gitBranch: 'feature/PROJ-142',
      message: { role: 'user', content: 'Nhận bàn giao: design.md' },
    },
    {
      type: 'assistant',
      timestamp: '2026-11-20T02:23:00.000Z',
      cwd,
      message: {
        id: 'msg_1',
        role: 'assistant',
        model: 'claude-sonnet-5-5',
        stop_reason: 'end_turn',
        content: [{ type: 'text', text: 'Đã xong phase Develop.' }],
        usage: { input_tokens: 100_000, output_tokens: 12_000, cache_read_input_tokens: 300_000 },
      },
    },
  ];
  writeFileSync(file, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
  return file;
}

describe('POST /hooks/claude', () => {
  it('stores the session, tells the clients and reports the hooks source as live', async () => {
    const { app, events } = await start();
    expect(app.sync.list()).toContainEqual({
      id: 'hooks',
      label: 'Claude hooks',
      lastSyncAt: null,
      realtime: true,
    });

    const response = await hook(app, {
      session_id: ID,
      hook_event_name: 'SessionStart',
      transcript_path: 'C:/elsewhere/x.jsonl',
      cwd: 'E:/work/gameboard-api',
      source: 'startup',
      model: 'claude-sonnet-5-5',
      session_title: 'PROJ-142 · Develop',
      agent_type: 'aidd-game:develop',
      some_future_field: { nested: true },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true, stored: true });

    const [session] = await sessionsOf(app);
    expect(session).toMatchObject({
      id: ID,
      title: 'PROJ-142 · Develop',
      agentType: 'aidd-game:develop',
      model: 'claude-sonnet-5-5',
      turn: 'running',
      ended: false,
      notification: null,
      hasTranscript: false,
      usage: null,
    });
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(['sessions.changed', 'sync.changed', 'integrations.changed']),
    );
    expect(app.integrations.list()).toContainEqual({ id: 'hooks', state: 'ok' });
    expect(app.sync.list().find((source) => source.id === 'hooks')?.lastSyncAt).not.toBeNull();
  });

  it('follows a turn: prompt, notification, stop, failure, end', async () => {
    const { app } = await start();
    const send = (name: string, extra: object = {}) =>
      hook(app, { session_id: ID, hook_event_name: name, cwd: 'E:/work/api', ...extra });
    const current = async () => (await sessionsOf(app))[0];

    await send('SessionStart', { source: 'startup' });
    await send('Notification', {
      notification_type: 'permission_prompt',
      message: 'Claude needs your permission',
    });
    expect(await current()).toMatchObject({
      turn: 'running',
      notification: { type: 'permission_prompt', message: 'Claude needs your permission' },
    });

    await send('UserPromptSubmit', { prompt: 'never stored' });
    expect(await current()).toMatchObject({ turn: 'running', notification: null });

    await send('Stop', { stop_hook_active: false, last_assistant_message: 'x'.repeat(5000) });
    const stopped = await current();
    expect(stopped).toMatchObject({ turn: 'stopped', error: null });
    expect(stopped?.stoppedAt).not.toBeNull();
    expect(stopped?.lastMessage).toHaveLength(2000);

    await send('SessionStart', { source: 'resume' });
    expect((await current())?.resumes).toHaveLength(1);
    expect((await current())?.turn).toBe('stopped');

    await send('UserPromptSubmit');
    await send('StopFailure', { error: 'rate_limit', error_details: '429 Too Many Requests' });
    expect(await current()).toMatchObject({ turn: 'failed', error: 'rate_limit · 429 Too Many Requests' });

    await send('UserPromptSubmit');
    await send('SessionEnd', { reason: 'other' });
    expect(await current()).toMatchObject({ turn: 'stopped', ended: true, endReason: 'other', error: null });
    await send('UserPromptSubmit');
    expect(await current()).toMatchObject({ ended: false, endReason: null });
    await send('SessionEnd', { reason: 'prompt_input_exit' });
    expect(await current()).toMatchObject({ ended: true, endReason: 'prompt_input_exit' });
    await send('SessionEnd');
    expect((await current())?.endReason).toBeNull();
    expect(JSON.stringify(await current())).not.toContain('never stored');
  });

  it('ignores what a subagent reports about its own turn', async () => {
    const { app } = await start();
    await hook(app, { session_id: ID, hook_event_name: 'SessionStart', source: 'startup' });
    await hook(app, {
      session_id: ID,
      hook_event_name: 'SubagentStart',
      agent_id: 'a1',
      agent_type: 'Explore',
    });
    await hook(app, { session_id: ID, hook_event_name: 'Stop', agent_id: 'a1', agent_type: 'Explore' });
    await hook(app, {
      session_id: ID,
      hook_event_name: 'SubagentStop',
      agent_id: 'a1',
      agent_type: 'Explore',
    });
    expect((await sessionsOf(app))[0]).toMatchObject({ turn: 'running', agentType: null });
  });

  it('accepts event names it does not know and rejects what is not a hook event', async () => {
    const { app } = await start();
    expect((await hook(app, { session_id: ID, hook_event_name: 'SomethingNew', extra: 1 })).statusCode).toBe(
      200,
    );
    expect(await sessionsOf(app)).toHaveLength(1);

    for (const payload of [
      {},
      { session_id: 'abc123', hook_event_name: 'Stop' },
      { session_id: `${ID}; rm -rf /`, hook_event_name: 'Stop' },
      { session_id: ID },
    ]) {
      const response = await hook(app, payload);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('invalid_request');
    }
    expect(await sessionsOf(app)).toHaveLength(1);
  });

  it('refuses an oversized body', async () => {
    const { app } = await start();
    const response = await hook(app, {
      session_id: ID,
      hook_event_name: 'Stop',
      padding: 'x'.repeat(300_000),
    });
    expect(response.statusCode).toBe(413);
    expect(await sessionsOf(app)).toEqual([]);
  });

  it('only reads a transcript that lies inside the Claude projects folder', async () => {
    const { app, claudeHome } = await start();
    const outside = path.join(temp.create(), `${ID}.jsonl`);
    writeFileSync(outside, '{"type":"custom-title","customTitle":"SECRET"}\n');

    await hook(app, { session_id: ID, hook_event_name: 'Stop', transcript_path: outside });
    await hook(app, {
      session_id: ID,
      hook_event_name: 'Stop',
      transcript_path: path.join(claudeHome, 'projects', '..', '..', path.basename(outside)),
    });
    expect((await sessionsOf(app))[0]).toMatchObject({ hasTranscript: false, title: null, usage: null });

    const cwd = temp.create();
    const inside = writeTranscript(claudeHome, ID, cwd, 'PROJ-142 · Develop');
    await hook(app, { session_id: ID, hook_event_name: 'Stop', transcript_path: inside });
    const session = (await sessionsOf(app))[0];
    expect(session).toMatchObject({
      hasTranscript: true,
      title: 'PROJ-142 · Develop',
      model: 'claude-sonnet-5-5',
      branch: 'feature/PROJ-142',
      cwd: path.resolve(cwd),
      startedAt: '2026-11-20T02:05:00.000Z',
    });
    expect(session?.usage).toEqual({
      tokens: 412_000,
      // 100k input + 12k output + 300k cache reads at Sonnet prices: 0.2 + 0.12 + 0.06
      costUsd: 0.38,
      contextPercent: 40,
      durationMs: 18 * 60_000,
    });
  });

  it('stores nothing while "Claude Code hooks" is switched off, nor in demo mode', async () => {
    const { app } = await start();
    app.settings.update({ on: { hooks: false } });
    const response = await hook(app, { session_id: ID, hook_event_name: 'SessionStart' });
    expect(response.json()).toEqual({ ok: true, stored: false });
    expect(await sessionsOf(app)).toEqual([]);

    const demo = await start({ demo: true });
    await hook(demo.app, { session_id: ID, hook_event_name: 'SessionStart' });
    expect(await sessionsOf(demo.app)).toEqual([]);
  });
});

describe('transcripts', () => {
  it('recognises a session from its transcript alone and serves its chat', async () => {
    const { app, claudeHome, events } = await start();
    const file = writeTranscript(claudeHome, ID, temp.create(), 'PROJ-142 · Develop');

    expect(app.sessions.ingestTranscriptFile(file)).toBe(true);
    expect(app.sessions.ingestTranscriptFile(file)).toBe(false);
    expect(events.filter((event) => event.type === 'sessions.changed')).toHaveLength(1);
    expect((await sessionsOf(app))[0]).toMatchObject({
      id: ID,
      title: 'PROJ-142 · Develop',
      turn: 'stopped',
    });

    const chat = await app.server.inject({ method: 'GET', url: `/api/sessions/${ID}/chat` });
    expect(chat.json()).toEqual([
      { kind: 'from', text: 'Nhận bàn giao: design.md' },
      { kind: 'result', text: 'Đã xong phase Develop.' },
    ]);
  });

  it('learns from the transcript that a turn ended when the Stop hook was missed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T02:00:00.000Z'));
    const { app, claudeHome } = await start();
    await hook(app, { session_id: ID, hook_event_name: 'UserPromptSubmit' });
    expect((await sessionsOf(app))[0]?.turn).toBe('running');

    // The dashboard heard nothing more, but the transcript shows the turn finished at 02:23.
    const file = writeTranscript(claudeHome, ID, temp.create());
    expect(app.sessions.ingestTranscriptFile(file)).toBe(true);
    expect((await sessionsOf(app))[0]).toMatchObject({
      turn: 'stopped',
      stoppedAt: '2026-11-20T02:23:00.000Z',
      updatedAt: '2026-11-20T02:23:00.000Z',
    });
  });

  it('treats a session that claims to be working but went silent as stopped', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T02:00:00.000Z'));
    const { app } = await start();
    await hook(app, { session_id: ID, hook_event_name: 'UserPromptSubmit' });
    vi.setSystemTime(new Date('2026-11-20T13:59:00.000Z'));
    expect((await sessionsOf(app))[0]?.turn).toBe('running');
    vi.setSystemTime(new Date('2026-11-20T14:01:00.000Z'));
    expect((await sessionsOf(app))[0]).toMatchObject({
      turn: 'stopped',
      stoppedAt: '2026-11-20T02:00:00.000Z',
    });
  });

  it('skips files that are not session transcripts of the projects folder', async () => {
    const { app, claudeHome } = await start();
    const project = path.join(claudeHome, 'projects', 'p');
    mkdirSync(path.join(project, ID, 'subagents'), { recursive: true });
    const nested = path.join(project, ID, 'subagents', `${OTHER}.jsonl`);
    writeFileSync(
      nested,
      '{"type":"user","timestamp":"2026-11-20T02:05:00.000Z","message":{"role":"user","content":"x"}}\n',
    );
    const misnamed = path.join(project, 'notes.jsonl');
    writeFileSync(misnamed, '{}\n');
    const empty = path.join(project, `${OTHER}.jsonl`);
    writeFileSync(empty, '{"type":"session-owner"}\n');

    for (const file of [nested, misnamed, empty, path.join(temp.create(), `${ID}.jsonl`)]) {
      expect(app.sessions.ingestTranscriptFile(file)).toBe(false);
    }
    expect(await sessionsOf(app)).toEqual([]);
  });

  it('scans the projects folder, and reads nothing while transcripts are switched off', async () => {
    const { app, claudeHome } = await start();
    writeTranscript(claudeHome, ID, temp.create());
    app.settings.update({ on: { sessions: false } });
    await app.sessions.scanTranscripts();
    expect(await sessionsOf(app)).toEqual([]);

    app.settings.update({ on: { sessions: true } });
    await app.sessions.scanTranscripts();
    expect((await sessionsOf(app)).map((session) => session.id)).toEqual([ID]);
  });
});

describe('opening a session and sending a message', () => {
  async function withSession(messenger?: SessionMessenger) {
    const started = await start({ messenger });
    const cwd = temp.create();
    const file = writeTranscript(started.claudeHome, ID, cwd);
    await hook(started.app, { session_id: ID, hook_event_name: 'Stop', transcript_path: file, cwd });
    return { ...started, cwd: path.resolve(cwd) };
  }

  it('opens a terminal that resumes the session in its folder', async () => {
    const { app, openTerminal, cwd } = await withSession();
    const response = await app.server.inject({ method: 'POST', url: `/api/sessions/${ID}/open` });
    expect(response.statusCode).toBe(200);
    expect(openTerminal).toHaveBeenCalledExactlyOnceWith(cwd, ['claude', '--resume', ID]);
  });

  it('answers 404 for an unknown session, 400 for a bad id or a folder that is gone', async () => {
    const { app, openTerminal } = await start();
    expect((await app.server.inject({ method: 'POST', url: `/api/sessions/${OTHER}/open` })).statusCode).toBe(
      404,
    );
    expect(
      (await app.server.inject({ method: 'POST', url: '/api/sessions/not-a-uuid/open' })).statusCode,
    ).toBe(400);

    await hook(app, { session_id: ID, hook_event_name: 'Stop', cwd: 'Z:/does/not/exist' });
    expect((await app.server.inject({ method: 'POST', url: `/api/sessions/${ID}/open` })).statusCode).toBe(
      400,
    );
    expect(openTerminal).not.toHaveBeenCalled();
  });

  it('sends the message through the messenger and shows it in the chat right away', async () => {
    const fake = fakeMessenger();
    const { app, cwd } = await withSession(fake.messenger);

    const response = await app.server.inject({
      method: 'POST',
      url: `/api/sessions/${ID}/messages`,
      payload: { text: '  chạy lại test reconnect  ' },
    });
    expect(response.statusCode).toBe(200);
    expect(fake.sent).toEqual([{ sessionId: ID, cwd, text: 'chạy lại test reconnect' }]);
    expect((response.json() as SessionChatMessage[]).at(-1)).toEqual({
      kind: 'user',
      text: 'chạy lại test reconnect',
    });

    const again = await app.server.inject({
      method: 'POST',
      url: `/api/sessions/${ID}/messages`,
      payload: { text: 'thêm nữa' },
    });
    expect(again.statusCode).toBe(400);

    await fake.finish();
    expect(app.sessions.chat(ID).some((message) => message.text === 'chạy lại test reconnect')).toBe(false);
  });

  it('shows why a message could not be delivered', async () => {
    const fake = fakeMessenger();
    const { app } = await withSession(fake.messenger);
    app.sessions.send(ID, 'xin chào');
    await fake.finish(new Error('Claude Code chưa đăng nhập'));

    expect(app.sessions.chat(ID).slice(-2)).toEqual([
      { kind: 'user', text: 'xin chào' },
      { kind: 'error', text: 'Không gửi được tin nhắn: Claude Code chưa đăng nhập' },
    ]);
  });

  it('refuses to send to, or open, a session whose conversation Claude Code did not keep', async () => {
    const fake = fakeMessenger();
    const { app, claudeHome, openTerminal } = await start({ messenger: fake.messenger });
    const cwd = temp.create();
    // Claude Code reports where the transcript would be, but never wrote it.
    const missing = path.join(claudeHome, 'projects', 'E--repo', `${ID}.jsonl`);
    await hook(app, { session_id: ID, hook_event_name: 'Stop', transcript_path: missing, cwd });

    const message = 'Claude Code không lưu cuộc hội thoại của session này nên không tiếp tục được';
    const sent = await app.server.inject({
      method: 'POST',
      url: `/api/sessions/${ID}/messages`,
      payload: { text: 'xin chào' },
    });
    expect(sent.statusCode).toBe(400);
    expect(sent.json().error.message).toBe(message);
    expect(fake.sent).toEqual([]);

    const opened = await app.server.inject({ method: 'POST', url: `/api/sessions/${ID}/open` });
    expect(opened.statusCode).toBe(400);
    expect(opened.json().error.message).toBe(message);
    expect(openTerminal).not.toHaveBeenCalled();
  });

  it('refuses to send when no messenger is available', async () => {
    const { app } = await withSession();
    const response = await app.server.inject({
      method: 'POST',
      url: `/api/sessions/${ID}/messages`,
      payload: { text: 'xin chào' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.message).toBe('Không gửi được tin nhắn ở chế độ này');
  });

  it('opens a session the user had closed again when its message is answered without hooks', async () => {
    const fake = fakeMessenger();
    const { app } = await withSession(fake.messenger);
    await hook(app, { session_id: ID, hook_event_name: 'SessionEnd', reason: 'prompt_input_exit' });
    expect(app.sessions.get(ID)).toMatchObject({ ended: true, endReason: 'prompt_input_exit' });

    await app.server.inject({
      method: 'POST',
      url: `/api/sessions/${ID}/messages`,
      payload: { text: 'sửa thêm' },
    });
    await fake.finish();
    expect(app.sessions.get(ID)).toMatchObject({ turn: 'stopped', ended: false, endReason: null });
  });

  it('keeps the stop time when a message is not delivered, and takes a new one when it is answered', async () => {
    const fake = fakeMessenger();
    const { app } = await withSession(fake.messenger);
    const stoppedAt = app.sessions.get(ID)?.stoppedAt;
    expect(stoppedAt).not.toBeNull();
    const send = () =>
      app.server.inject({
        method: 'POST',
        url: `/api/sessions/${ID}/messages`,
        payload: { text: 'sửa thêm' },
      });

    await send();
    await fake.finish(new Error('Chưa đăng nhập Claude Code'));
    // No turn took place: the session is as it was.
    expect(app.sessions.get(ID)).toMatchObject({ turn: 'stopped', stoppedAt });

    await new Promise((resolve) => setTimeout(resolve, 5));
    await send();
    await fake.finish();
    const answered = app.sessions.get(ID);
    expect(answered?.turn).toBe('stopped');
    expect(Date.parse(answered?.stoppedAt ?? '')).toBeGreaterThan(Date.parse(stoppedAt ?? ''));
  });

  it('rejects an empty or oversized message', async () => {
    const fake = fakeMessenger();
    const { app } = await withSession(fake.messenger);
    for (const text of ['   ', 'x'.repeat(4001)]) {
      const response = await app.server.inject({
        method: 'POST',
        url: `/api/sessions/${ID}/messages`,
        payload: { text },
      });
      expect(response.statusCode).toBe(400);
    }
    expect(fake.sent).toEqual([]);
  });
});

describe('hook installation status', () => {
  it('reports the hooks as not installed until they are, and never by itself', async () => {
    const { app, claudeHome } = await start();
    const hooksStatus = (): IntegrationStatus | undefined =>
      app.integrations.list().find((status) => status.id === 'hooks');
    expect(hooksStatus()).toBeUndefined();

    app.sessions.checkHooks();
    expect(hooksStatus()).toEqual({
      id: 'hooks',
      state: 'unconfigured',
      detail: 'Chưa cài hook · chạy npm run hooks:install',
    });

    installHooks({ claudeHome, port: 4000, scriptPath: 'E:/apps/dev-cockpit/scripts/dev-cockpit-hook.mjs' });
    app.sessions.checkHooks();
    expect(hooksStatus()).toEqual({ id: 'hooks', state: 'ok' });
  });

  it('says nothing while the hooks source is switched off', async () => {
    const { app } = await start();
    app.settings.update({ on: { hooks: false } });
    app.sessions.checkHooks();
    expect(app.integrations.list().find((status) => status.id === 'hooks')).toBeUndefined();
  });
});

describe('background jobs', () => {
  it('do not start with the app; once started they check the hooks and follow the transcript files', async () => {
    const { app, claudeHome } = await start();
    const early = writeTranscript(claudeHome, ID, temp.create(), 'PROJ-142 · Develop');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await sessionsOf(app)).toEqual([]);
    expect(app.integrations.list()).toEqual([]);

    app.startBackground();
    expect(app.integrations.list()).toContainEqual({
      id: 'hooks',
      state: 'unconfigured',
      detail: 'Chưa cài hook · chạy npm run hooks:install',
    });
    // The scan of existing transcripts finds the session written before the start…
    await vi.waitFor(async () => expect((await sessionsOf(app)).map((session) => session.id)).toEqual([ID]), {
      timeout: 5000,
    });
    // …and the watcher notices a new one.
    writeTranscript(claudeHome, OTHER, temp.create(), 'PROJ-147 · Design');
    await vi.waitFor(async () => expect(await sessionsOf(app)).toHaveLength(2), { timeout: 5000 });
    expect(early).toContain(ID);
  });

  it('stop reading transcripts when "Đọc transcript session" is switched off', async () => {
    const { app, claudeHome } = await start();
    app.settings.update({ on: { sessions: false } });
    app.startBackground();
    writeTranscript(claudeHome, ID, temp.create());
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(await sessionsOf(app)).toEqual([]);
  });
});

describe('path and id checks', () => {
  it('accepts only UUIDs as session ids', () => {
    expect(isSessionId(ID)).toBe(true);
    for (const value of ['abc123', `${ID} --dangerously-skip-permissions`, `${ID}\n`, '', null, 42]) {
      expect(isSessionId(value)).toBe(false);
    }
  });

  it('accepts only the session file inside the projects folder as a transcript', () => {
    const home = path.join(temp.create(), '.claude');
    const good = path.join(home, 'projects', 'p', `${ID}.jsonl`);
    expect(safeTranscriptPath(home, good, ID)).toBe(good);
    for (const candidate of [
      path.join(home, 'projects', 'p', `${OTHER}.jsonl`),
      path.join(home, 'settings.json'),
      path.join(home, 'projects', '..', '..', `${ID}.jsonl`),
      `projects/p/${ID}.jsonl`,
      `${good}\0.txt`,
      '',
      undefined,
      { path: good },
    ]) {
      expect(safeTranscriptPath(home, candidate, ID)).toBeNull();
    }
  });
});

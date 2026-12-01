import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { registerLocalOnlyGuard } from './local-only.js';

const servers: FastifyInstance[] = [];

async function status(headers: Record<string, string>, devOrigin?: string): Promise<number> {
  const server = Fastify();
  servers.push(server);
  registerLocalOnlyGuard(server, { devOrigin });
  server.get('/ping', async () => ({ ok: true }));
  return (await server.inject({ method: 'GET', url: '/ping', headers })).statusCode;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

describe('local-only guard', () => {
  it('accepts an Origin on the same port as the Host', async () => {
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://127.0.0.1:4000' })).toBe(200);
    expect(await status({ host: 'localhost:4000', origin: 'http://127.0.0.1:4000' })).toBe(200);
    expect(await status({ host: '[::1]:4000', origin: 'http://[::1]:4000' })).toBe(200);
  });

  it('accepts the Vite dev server only when the server was told its origin', async () => {
    const dev = 'http://127.0.0.1:5173';
    for (const origin of ['http://127.0.0.1:5173', 'http://localhost:5173']) {
      expect(await status({ host: '127.0.0.1:4000', origin }, dev)).toBe(200);
    }
    // npm start and tests name no dev origin, so an unrelated app on port 5173 is refused.
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://127.0.0.1:5173' })).toBe(403);
    // Naming the dev origin does not open the door to other ports.
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://127.0.0.1:5174' }, dev)).toBe(403);
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://evil.example:5173' }, dev)).toBe(403);
  });

  it('compares the whole dev origin, not only its port', async () => {
    const dev = 'http://127.0.0.1:5173';
    for (const origin of [
      'https://127.0.0.1:5173',
      'http://[::1]:5173',
      'http://localhost:5173.evil.example',
    ]) {
      expect(await status({ host: '127.0.0.1:4000', origin }, dev), origin).toBe(403);
    }
    // A dev origin written with [::1] is trusted as written and not under another spelling.
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://[::1]:5173' }, 'http://[::1]:5173')).toBe(
      200,
    );
    expect(
      await status({ host: '127.0.0.1:4000', origin: 'http://127.0.0.1:5173' }, 'http://[::1]:5173'),
    ).toBe(403);
  });

  it('accepts a request without an Origin', async () => {
    expect(await status({ host: '127.0.0.1:4000' })).toBe(200);
  });

  it('rejects another local app on a different port with 403', async () => {
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://localhost:3000' })).toBe(403);
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://localhost' })).toBe(403);
    expect(await status({ host: '127.0.0.1:4000', origin: 'null' })).toBe(403);
  });

  it('rejects a foreign Origin or Host with 403', async () => {
    expect(await status({ host: '127.0.0.1:4000', origin: 'https://evil.example' })).toBe(403);
    expect(await status({ host: 'evil.example:4000' })).toBe(403);
    expect(await status({ host: 'evil.example:4000', origin: 'http://evil.example:4000' })).toBe(403);
    expect(await status({ host: '127.0.0.1.evil.example' })).toBe(403);
  });
});

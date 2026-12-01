import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { registerLocalOnlyGuard } from './local-only.js';

const servers: FastifyInstance[] = [];

async function status(headers: Record<string, string>): Promise<number> {
  const server = Fastify();
  servers.push(server);
  registerLocalOnlyGuard(server);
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

  it('accepts the Vite dev server on port 5173', async () => {
    expect(await status({ host: '127.0.0.1:4000', origin: 'http://localhost:5173' })).toBe(200);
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

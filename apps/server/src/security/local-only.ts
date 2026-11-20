import type { FastifyInstance } from 'fastify';

const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

function hostnameOf(hostHeader: string): string {
  // "[::1]:4000" → "[::1]", "localhost:4000" → "localhost"
  const end = hostHeader.startsWith('[') ? hostHeader.indexOf(']') + 1 : hostHeader.indexOf(':');
  return (end > 0 ? hostHeader.slice(0, end) : hostHeader).toLowerCase();
}

function isLocalOrigin(origin: string): boolean {
  try {
    return LOCAL_HOSTNAMES.has(new URL(origin).hostname.toLowerCase().replace(/^::1$/, '[::1]'));
  } catch {
    return false;
  }
}

/**
 * Rejects requests that did not start on this machine's own pages.
 * Binding to 127.0.0.1 keeps other machines out; this keeps other *websites* out: a page on the
 * internet can make the browser call http://127.0.0.1 (CSRF) or point its own domain at 127.0.0.1
 * (DNS rebinding). Both are stopped by checking the Origin and Host headers.
 */
export function registerLocalOnlyGuard(server: FastifyInstance): void {
  server.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host;
    const origin = request.headers.origin;
    const hostOk = typeof host === 'string' && LOCAL_HOSTNAMES.has(hostnameOf(host));
    const originOk = origin === undefined || isLocalOrigin(origin);
    if (hostOk && originOk) return;
    return reply
      .status(403)
      .send({ error: { code: 'forbidden_origin', message: 'Chỉ nhận yêu cầu từ máy này' } });
  });
}

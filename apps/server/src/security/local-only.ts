import type { FastifyInstance } from 'fastify';

const LOCAL_HOSTNAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);

function hostnameOf(hostHeader: string): string {
  // "[::1]:4000" → "[::1]", "localhost:4000" → "localhost"
  const end = hostHeader.startsWith('[') ? hostHeader.indexOf(']') + 1 : hostHeader.indexOf(':');
  return (end > 0 ? hostHeader.slice(0, end) : hostHeader).toLowerCase();
}

/** The port a Host header names; a header without one means the default port of http. */
function portOfHost(hostHeader: string): string {
  const afterHost = hostHeader.startsWith('[')
    ? hostHeader.slice(hostHeader.indexOf(']') + 1)
    : hostHeader.slice(hostHeader.indexOf(':'));
  return afterHost.startsWith(':') && afterHost.length > 1 ? afterHost.slice(1) : '80';
}

const portOf = (url: URL): string => url.port || (url.protocol === 'https:' ? '443' : '80');

/** The port of the configured dev origin, or null when there is none (or it is not a local address). */
function devPortOf(devOrigin: string | undefined): string | null {
  if (!devOrigin) return null;
  try {
    const url = new URL(devOrigin);
    return LOCAL_HOSTNAMES.has(url.hostname.toLowerCase().replace(/^::1$/, '[::1]')) ? portOf(url) : null;
  } catch {
    return null;
  }
}

/** An Origin is accepted when it is this server's own page, or the configured dev server's. */
function isOwnOrigin(origin: string, hostHeader: string, devPort: string | null): boolean {
  try {
    const url = new URL(origin);
    if (!LOCAL_HOSTNAMES.has(url.hostname.toLowerCase().replace(/^::1$/, '[::1]'))) return false;
    const port = portOf(url);
    return port === portOfHost(hostHeader) || port === devPort;
  } catch {
    return false;
  }
}

/**
 * Rejects requests that did not start on this machine's own pages.
 * Binding to 127.0.0.1 keeps other machines out; this keeps other *websites* out: a page on the
 * internet can make the browser call http://127.0.0.1 (CSRF) or point its own domain at 127.0.0.1
 * (DNS rebinding). Both are stopped by checking the Origin and Host headers. The Origin must be the
 * dashboard itself: the same port as the Host, or the port of `options.devOrigin` (the Vite dev server,
 * only when `npm run dev` named it), so another app on localhost cannot call the API either.
 */
export function registerLocalOnlyGuard(server: FastifyInstance, options: { devOrigin?: string } = {}): void {
  const devPort = devPortOf(options.devOrigin);
  server.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host;
    const origin = request.headers.origin;
    const hostOk = typeof host === 'string' && LOCAL_HOSTNAMES.has(hostnameOf(host));
    const originOk = origin === undefined || (typeof host === 'string' && isOwnOrigin(origin, host, devPort));
    if (hostOk && originOk) return;
    return reply
      .status(403)
      .send({ error: { code: 'forbidden_origin', message: 'Chỉ nhận yêu cầu từ máy này' } });
  });
}

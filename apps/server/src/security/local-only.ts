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

/**
 * The origins of the configured dev server: exactly that origin, and the other local spelling
 * (`localhost` / `127.0.0.1`) of it with the same scheme and port. Nothing when none is configured
 * or it is not a local address.
 */
function devOriginsOf(devOrigin: string | undefined): Set<string> {
  const origins = new Set<string>();
  if (!devOrigin) return origins;
  try {
    const url = new URL(devOrigin);
    if (!LOCAL_HOSTNAMES.has(url.hostname.toLowerCase().replace(/^::1$/, '[::1]'))) return origins;
    origins.add(url.origin);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
      for (const name of ['localhost', '127.0.0.1']) {
        const spelling = new URL(url.origin);
        spelling.hostname = name;
        origins.add(spelling.origin);
      }
    }
  } catch {
    // not a URL: no dev origin
  }
  return origins;
}

/** An Origin is accepted when it is this server's own page (same port as the Host), or the dev server's. */
function isOwnOrigin(origin: string, hostHeader: string, devOrigins: Set<string>): boolean {
  try {
    const url = new URL(origin);
    if (!LOCAL_HOSTNAMES.has(url.hostname.toLowerCase().replace(/^::1$/, '[::1]'))) return false;
    return portOf(url) === portOfHost(hostHeader) || devOrigins.has(url.origin);
  } catch {
    return false;
  }
}

/**
 * Rejects requests that did not start on this machine's own pages.
 * Binding to 127.0.0.1 keeps other machines out; this keeps other *websites* out: a page on the
 * internet can make the browser call http://127.0.0.1 (CSRF) or point its own domain at 127.0.0.1
 * (DNS rebinding). Both are stopped by checking the Origin and Host headers. The Origin must be the
 * dashboard itself: the same port as the Host, or exactly `options.devOrigin` (the Vite dev server,
 * only when `npm run dev` named it), so another app on localhost cannot call the API either.
 */
export function registerLocalOnlyGuard(server: FastifyInstance, options: { devOrigin?: string } = {}): void {
  const devOrigins = devOriginsOf(options.devOrigin);
  server.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host;
    const origin = request.headers.origin;
    const hostOk = typeof host === 'string' && LOCAL_HOSTNAMES.has(hostnameOf(host));
    const originOk =
      origin === undefined || (typeof host === 'string' && isOwnOrigin(origin, host, devOrigins));
    if (hostOk && originOk) return;
    return reply
      .status(403)
      .send({ error: { code: 'forbidden_origin', message: 'Chỉ nhận yêu cầu từ máy này' } });
  });
}

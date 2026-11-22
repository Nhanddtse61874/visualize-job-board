import type { FastifyServerOptions } from 'fastify';

/**
 * The URL as it may appear in the request log: path only. Query strings can carry secrets
 * (the Atlassian sign-in callback receives `code` and `state`), so they are never logged.
 */
export function loggedUrl(url: string): string {
  const query = url.indexOf('?');
  return query === -1 ? url : `${url.slice(0, query)}?…`;
}

interface LoggedRequest {
  method: string;
  url: string;
  host?: string;
  ip?: string;
}

/** Logger options of the server: off, or on with request URLs stripped of their query string. */
export function loggerOptions(enabled: boolean): FastifyServerOptions['logger'] {
  if (!enabled) return false;
  return {
    serializers: {
      req: (request: LoggedRequest) => ({
        method: request.method,
        url: loggedUrl(request.url),
        host: request.host,
        remoteAddress: request.ip,
      }),
    },
  };
}

import { describe, expect, it } from 'vitest';
import { loggedUrl, loggerOptions } from './logging.js';

describe('request log', () => {
  it('never logs a query string', () => {
    expect(loggedUrl('/api/jira/oauth/callback?state=abc&code=secret')).toBe('/api/jira/oauth/callback?…');
    expect(loggedUrl('/api/jira')).toBe('/api/jira');
  });

  it('logs the request without its query string when logging is on', () => {
    const options = loggerOptions(true);
    expect(loggerOptions(false)).toBe(false);
    const serialize = (options as { serializers: { req: (request: object) => object } }).serializers.req;
    const logged = serialize({
      method: 'GET',
      url: '/api/jira/oauth/callback?state=abc&code=secret',
      host: 'localhost:4000',
      ip: '127.0.0.1',
    });
    expect(logged).toEqual({
      method: 'GET',
      url: '/api/jira/oauth/callback?…',
      host: 'localhost:4000',
      remoteAddress: '127.0.0.1',
    });
    expect(JSON.stringify(logged)).not.toContain('secret');
  });
});

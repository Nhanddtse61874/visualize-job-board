// Claude Code runs this for every hook event the dashboard subscribed to (npm run hooks:install).
// It forwards the event (JSON on stdin) to the local dashboard and never fails, prints nothing and
// never waits long: Claude Code must not notice whether the dashboard is running.
// Usage: node dev-cockpit-hook.mjs <port>
import { Buffer } from 'node:buffer';
import http from 'node:http';
import process from 'node:process';

const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 2000;
const port = Number(process.argv[2]) || 4000;

const chunks = [];
let size = 0;
process.stdin.on('data', (chunk) => {
  size += chunk.length;
  if (size <= MAX_BYTES) chunks.push(chunk);
});
process.stdin.on('error', () => process.exit(0));
process.stdin.on('end', () => {
  if (size === 0 || size > MAX_BYTES) process.exit(0);
  const body = Buffer.concat(chunks);
  const request = http.request(
    {
      host: '127.0.0.1',
      port,
      path: '/hooks/claude',
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': body.length },
    },
    (response) => {
      response.resume();
      response.on('end', () => process.exit(0));
    },
  );
  request.setTimeout(TIMEOUT_MS, () => {
    request.destroy();
    process.exit(0);
  });
  request.on('error', () => process.exit(0));
  request.end(body);
});

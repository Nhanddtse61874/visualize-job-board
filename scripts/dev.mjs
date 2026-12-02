// Runs the local server and the Vite dev server together; stops both when either exits.
import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
// The server trusts the Vite dev page (port 5173, vite.config.ts) as an Origin only when started from here.
const env = { ...process.env, DEV_COCKPIT_DEV_ORIGIN: 'http://127.0.0.1:5173' };
const children = ['@dev-cockpit/server', '@dev-cockpit/web'].map((workspace) =>
  spawn(npm, ['run', 'dev', '-w', workspace], { stdio: 'inherit', shell: process.platform === 'win32', env }),
);

function stopAll(code) {
  for (const child of children) child.kill();
  process.exit(code ?? 0);
}

for (const child of children) child.on('exit', (code) => stopAll(code));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

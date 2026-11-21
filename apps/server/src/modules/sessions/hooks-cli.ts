import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HOOK_SCRIPT_NAME, HookInstallError, installHooks, uninstallHooks } from './hooks-install.js';

/**
 * `npm run hooks:install` / `npm run hooks:uninstall`.
 * Only ever runs when the user asks for it. Optional flags: `--claude-home <folder>`, `--port <number>`.
 */

const repoRoot = path.resolve(import.meta.dirname, '../../../../..');

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function main(): void {
  const action = process.argv[2];
  if (action !== 'install' && action !== 'uninstall') {
    console.error('Cách dùng: npm run hooks:install | npm run hooks:uninstall');
    process.exit(2);
  }

  const envFile = path.join(repoRoot, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  const claudeHome = path.resolve(
    flag('claude-home') ?? (process.env.CLAUDE_CONFIG_DIR?.trim() || path.join(os.homedir(), '.claude')),
  );
  const port = Number(flag('port') ?? (process.env.PORT?.trim() || 4000));

  const result =
    action === 'install'
      ? installHooks({ claudeHome, port, scriptPath: path.join(repoRoot, 'scripts', HOOK_SCRIPT_NAME) })
      : uninstallHooks({ claudeHome });

  if (!result.changed) {
    console.log(
      action === 'install'
        ? `Hook của Dev Cockpit đã có sẵn trong ${result.settingsFile} · không thay đổi gì.`
        : `Không có hook nào của Dev Cockpit trong ${result.settingsFile} · không thay đổi gì.`,
    );
    return;
  }
  console.log(
    action === 'install'
      ? `Đã thêm hook của Dev Cockpit vào ${result.settingsFile} · gửi sự kiện tới http://127.0.0.1:${port}/hooks/claude`
      : `Đã gỡ hook của Dev Cockpit khỏi ${result.settingsFile}.`,
  );
  if (result.backupFile) console.log(`Bản sao trước khi sửa: ${result.backupFile}`);
  console.log('Session Claude Code đang mở cần khởi động lại để nhận thay đổi.');
}

try {
  main();
} catch (error) {
  console.error(error instanceof HookInstallError ? error.message : error);
  process.exit(1);
}

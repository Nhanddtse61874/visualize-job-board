import os from 'node:os';
import path from 'node:path';
import type { TeamAgent } from '@dev-cockpit/shared';
import type { TeamsService } from './teams.service.js';

const agent = (name: string, model: string, role: string, file: string): TeamAgent => ({
  name,
  model,
  role,
  file,
});
const pluginDir = (plugin: string): string => path.join(os.homedir(), '.claude', 'plugins', plugin);

/** The two teams shown in design/prototype/Settings.dc.html. */
export function seedDemoTeams(teams: TeamsService): void {
  teams.insert({
    id: 'game',
    name: 'Team Game',
    plugin: 'aidd-game',
    pluginDir: pluginDir('aidd-game'),
    repos: ['gameboard-api', 'gameboard-web'],
    flow: 'Ticket có sub-task: Team Lead chạy 1 lần trên ticket cha → mỗi sub-task Design → Develop → QA · ticket lẻ chạy đủ 4 phase · plugin quyết định bỏ Design',
    agents: [
      agent('Team Lead', 'Opus 5.5', 'Phân tích requirement, rã task', 'agents/team-lead.md'),
      agent('Design', 'Opus 5.5', 'Thiết kế giải pháp', 'agents/design.md'),
      agent('Develop', 'Sonnet 5.5', 'Implement theo design', 'agents/develop.md'),
      agent('QA', 'Sonnet 5.5', 'Viết UT, ST và chạy test', 'agents/qa.md'),
    ],
    scannedAt: new Date(2026, 10, 20, 9, 2).toISOString(),
  });
  teams.insert({
    id: 'platform',
    name: 'Team Platform',
    plugin: 'aidd-platform',
    pluginDir: pluginDir('aidd-platform'),
    repos: ['platform-infra'],
    flow: 'Team Lead trên ticket cha → mỗi sub-task Develop → QA',
    agents: [
      agent('Team Lead', 'Opus 5.5', 'Phân tích và rã task hạ tầng', 'agents/lead.md'),
      agent('Develop', 'Sonnet 5.5', 'Implement IaC và script', 'agents/dev.md'),
      agent('QA', 'Haiku 5.5', 'Chạy kiểm thử hạ tầng', 'agents/qa.md'),
    ],
    scannedAt: new Date(2026, 10, 18, 17, 40).toISOString(),
  });
}

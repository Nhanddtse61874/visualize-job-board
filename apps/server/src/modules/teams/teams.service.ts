import type { Team, TeamAgent } from '@dev-cockpit/shared';
import type { Clock } from '../../clock.js';
import type { DbHandle, Migration } from '../../db/database.js';
import type { EventBus } from '../../realtime/event-bus.js';
import { toDisplayPath } from '../../storage/display.js';
import { FolderError, requireDirectory, resolveFolderInput } from '../../storage/folder-path.js';
import type { SystemBridge } from '../../system/system.js';
import { scanPlugin, toAgentDisplayName } from './plugin-scan.js';

export const teamsMigrations: Migration[] = [
  {
    id: '0002_teams',
    sql: `CREATE TABLE teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      plugin TEXT NOT NULL,
      plugin_dir TEXT NOT NULL,
      repos TEXT NOT NULL,
      flow TEXT NOT NULL,
      agents TEXT NOT NULL,
      scanned_at TEXT,
      position INTEGER NOT NULL
    )`,
  },
];

interface TeamRow {
  id: string;
  name: string;
  plugin: string;
  plugin_dir: string;
  repos: string;
  flow: string;
  agents: string;
  scanned_at: string | null;
}

/** A team as stored: `pluginDir` is the real folder, `path` in the API is its display form. */
export interface StoredTeam extends Omit<Team, 'path'> {
  pluginDir: string;
}

export class TeamNotFoundError extends Error {
  readonly statusCode = 404;
  constructor() {
    super('Không tìm thấy team');
  }
}

/** "aidd-game" → "Team Game". */
function teamNameOf(plugin: string): string {
  return `Team ${toAgentDisplayName(plugin.replace(/^aidd[-_]/i, ''))}`;
}

function slugOf(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'team'
  );
}

/** Teams and the AIDD plugin each one works with. The agent list comes from scanning the plugin. */
export class TeamsService {
  constructor(
    private readonly db: DbHandle,
    private readonly bus: EventBus,
    private readonly system: SystemBridge,
    private readonly clock: Clock,
  ) {}

  private rows(): StoredTeam[] {
    const rows = this.db.get().prepare('SELECT * FROM teams ORDER BY position').all() as TeamRow[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      plugin: row.plugin,
      pluginDir: row.plugin_dir,
      repos: JSON.parse(row.repos) as string[],
      flow: row.flow,
      agents: JSON.parse(row.agents) as TeamAgent[],
      scannedAt: row.scanned_at,
    }));
  }

  list(): Team[] {
    return this.rows().map(({ pluginDir, ...team }) => ({ ...team, path: toDisplayPath(pluginDir) }));
  }

  insert(team: StoredTeam): void {
    const position = (this.db.get().prepare('SELECT COUNT(*) AS n FROM teams').get() as { n: number }).n;
    this.db
      .get()
      .prepare(
        `INSERT INTO teams (id, name, plugin, plugin_dir, repos, flow, agents, scanned_at, position)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        team.id,
        team.name,
        team.plugin,
        team.pluginDir,
        JSON.stringify(team.repos),
        team.flow,
        JSON.stringify(team.agents),
        team.scannedAt,
        position,
      );
  }

  /** "+ Thêm team": the plugin folder the user chose in the folder picker; the team is named after the plugin. */
  add(input: string): Team[] {
    const pluginDir = resolveFolderInput(input);
    requireDirectory(pluginDir);
    const scan = scanPlugin(pluginDir);
    // The design asks for the plugin root, "nơi có thư mục agents/"; a folder without agents is no team.
    if (scan.agents.length === 0) {
      throw new FolderError(
        'Thư mục này không có agent nào (agents/*.md). Chọn thư mục gốc của plugin, nơi có thư mục agents/.',
      );
    }

    const taken = new Set(this.rows().map((team) => team.id));
    const base = slugOf(scan.plugin);
    let id = base;
    for (let suffix = 2; taken.has(id); suffix++) id = `${base}-${suffix}`;

    this.insert({
      id,
      name: teamNameOf(scan.plugin),
      plugin: scan.plugin,
      pluginDir,
      repos: [],
      flow: scan.flow,
      agents: scan.agents,
      scannedAt: this.clock.now().toISOString(),
    });
    return this.changed();
  }

  /** "Quét lại plugin": reads the plugin folder again. */
  rescan(id: string, now: Date = this.clock.now()): Team[] {
    const team = this.find(id);
    const scan = scanPlugin(team.pluginDir);
    this.db
      .get()
      .prepare('UPDATE teams SET plugin = ?, flow = ?, agents = ?, scanned_at = ? WHERE id = ?')
      .run(scan.plugin, scan.flow || team.flow, JSON.stringify(scan.agents), now.toISOString(), id);
    return this.changed();
  }

  /** Only stamps the scan time; used in demo mode, where the plugin folders do not exist. */
  touch(id: string, now: Date): Team[] {
    this.find(id);
    this.db.get().prepare('UPDATE teams SET scanned_at = ? WHERE id = ?').run(now.toISOString(), id);
    return this.changed();
  }

  /** "Mở session để chỉnh": a new Claude Code session in the plugin folder. */
  async openSession(id: string): Promise<void> {
    await this.system.openTerminal(this.find(id).pluginDir, ['claude']);
  }

  private find(id: string): StoredTeam {
    const team = this.rows().find((candidate) => candidate.id === id);
    if (!team) throw new TeamNotFoundError();
    return team;
  }

  private changed(): Team[] {
    const teams = this.list();
    this.bus.publish('teams.changed', teams);
    return teams;
  }
}

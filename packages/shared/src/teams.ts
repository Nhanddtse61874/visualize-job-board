/** One agent defined by a team's AIDD plugin (`agents/*.md`). */
export interface TeamAgent {
  name: string;
  model: string;
  role: string;
  /** Path of the agent file inside the plugin, e.g. `agents/design.md`. */
  file: string;
}

/** A team and the AIDD plugin it works with. */
export interface Team {
  id: string;
  name: string;
  plugin: string;
  /** Display path of the plugin folder. */
  path: string;
  repos: string[];
  /** Human description of the phase flow, as provided by the plugin. */
  flow: string;
  agents: TeamAgent[];
  /** ISO timestamp of the last plugin scan. */
  scannedAt: string | null;
}

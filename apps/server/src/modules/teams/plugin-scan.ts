import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { TeamAgent } from '@dev-cockpit/shared';

export interface PluginScan {
  plugin: string;
  flow: string;
  agents: TeamAgent[];
}

const MODEL_NAMES: [RegExp, string][] = [
  [/fable/i, 'Fable 5.2'],
  [/opus/i, 'Opus 5.5'],
  [/sonnet/i, 'Sonnet 5.5'],
  [/haiku/i, 'Haiku 5.5'],
];

/** Reads the `key: value` lines between the leading `---` markers of a markdown file. */
export function parseFrontmatter(markdown: string): Record<string, string> {
  const text = markdown.charCodeAt(0) === 0xfeff ? markdown.slice(1) : markdown;
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match?.[1]) return {};
  const fields: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0 || /^\s/.test(line)) continue;
    const value = line
      .slice(colon + 1)
      .trim()
      .replace(/^(['"])(.*)\1$/, '$2');
    fields[line.slice(0, colon).trim()] = value;
  }
  return fields;
}

/** "team-lead" → "Team Lead", "qa" → "QA". */
export function toAgentDisplayName(id: string): string {
  return id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => (word.length <= 2 ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

/** "claude-sonnet-5-5" or "sonnet" → "Sonnet 5.5". Unknown values are shown as written. */
export function toModelDisplayName(model: string | undefined): string {
  if (!model) return '—';
  return MODEL_NAMES.find(([pattern]) => pattern.test(model))?.[1] ?? model;
}

/** Reads a Claude Code plugin folder: its name, description and the agents in `agents/*.md`. */
export function scanPlugin(dir: string): PluginScan {
  let manifest: { name?: unknown; description?: unknown } = {};
  try {
    manifest = JSON.parse(
      readFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), 'utf8'),
    ) as typeof manifest;
  } catch {
    // a plugin without a manifest is identified by its folder name
  }

  const agentsDir = path.join(dir, 'agents');
  const files = existsSync(agentsDir)
    ? readdirSync(agentsDir)
        .filter((name) => name.toLowerCase().endsWith('.md'))
        .sort()
    : [];
  const agents = files.map((file): TeamAgent => {
    const fields = parseFrontmatter(readFileSync(path.join(agentsDir, file), 'utf8'));
    return {
      name: toAgentDisplayName(fields.name || path.basename(file, path.extname(file))),
      model: toModelDisplayName(fields.model),
      role: fields.description ?? '',
      file: `agents/${file}`,
    };
  });

  return {
    plugin: typeof manifest.name === 'string' && manifest.name ? manifest.name : path.basename(dir),
    flow: typeof manifest.description === 'string' ? manifest.description : '',
    agents,
  };
}

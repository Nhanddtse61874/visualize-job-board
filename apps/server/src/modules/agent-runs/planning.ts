import { lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { isInside } from '../../storage/display.js';
import { jiraKeyIn, planningFolderOf, type PlanningFile } from './aidd-conventions.js';

const MAX_FILES = 50;
const MAX_NAME = 120;

/**
 * Names of the handoff files of a ticket: the regular files directly inside
 * `<repo>/.planning/<ticket key>/` of every workspace repository. Read-only; the folder belongs to
 * the plugin. The key is checked before it becomes part of a path, links are not followed, and the
 * list is bounded.
 */
export function readPlanningFiles(repos: readonly string[], workKey: string): PlanningFile[] {
  if (jiraKeyIn(workKey) !== workKey) return [];
  const found = new Map<string, PlanningFile>();
  for (const repo of repos) {
    const folder = path.join(repo, ...planningFolderOf(workKey).split('/'));
    if (!isInside(folder, repo)) continue;
    let names: string[];
    try {
      if (!lstatSync(folder).isDirectory()) continue;
      names = readdirSync(folder).sort();
    } catch {
      continue;
    }
    for (const name of names) {
      if (found.size >= MAX_FILES) break;
      if (name.startsWith('.') || name.length > MAX_NAME || found.has(name)) continue;
      try {
        const stat = lstatSync(path.join(folder, name));
        if (stat.isFile()) found.set(name, { name, modifiedMs: stat.mtimeMs });
      } catch {
        // the file vanished between listing and reading; skip it
      }
    }
  }
  return [...found.values()].sort((a, b) => a.modifiedMs - b.modifiedMs || a.name.localeCompare(b.name));
}

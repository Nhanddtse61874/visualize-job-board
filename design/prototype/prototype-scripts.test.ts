import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const dir = path.dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((name) => name.endsWith('.dc.html'));

/** Inline scripts of a prototype: every `<script>` without `src`, whatever its `type`. */
function inlineScripts(html: string): string[] {
  const found: string[] = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc\s*=/.test(match[1] ?? '')) found.push(match[2] ?? '');
  }
  return found;
}

describe('design prototypes', () => {
  it('has prototypes to check', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('%s: every inline script parses', (file) => {
    const scripts = inlineScripts(readFileSync(path.join(dir, file), 'utf8'));
    scripts.forEach((code, index) => {
      try {
        new vm.Script(code, { filename: `${file} script #${index}` });
      } catch (error) {
        throw new Error(`${file} script #${index}: ${(error as Error).message}`, { cause: error });
      }
    });
  });
});

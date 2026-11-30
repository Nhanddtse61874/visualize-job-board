import type { CSSProperties } from 'react';

const cache = new Map<string, CSSProperties>();

function toPropertyName(name: string): string {
  if (name.startsWith('--')) return name;
  const camel = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
  // "-webkit-x" becomes "WebkitX", which is what React expects; "-ms-x" must stay lower-case "msX".
  return name.startsWith('-ms-') ? camel.charAt(0).toLowerCase() + camel.slice(1) : camel;
}

function splitDeclarations(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (char === ';' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

const HEX = /#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b/g;
const RGBA = /rgba?\(([^()]*)\)/g;

/** `rgba(91, 155, 255, 0.16)` → `rgba-91-155-255-0p16` (custom property names cannot hold dots). */
function rgbaName(args: string): string {
  return `rgba-${args.replace(/\s+/g, '').replaceAll(',', '-').replaceAll('.', 'p')}`;
}

/**
 * Writes the colours, fonts and radii of a value as CSS variables whose fallback is the value itself,
 * so a theme can replace them while the default theme, which defines none, renders as before
 * (spec/SPEC-chibi-theme.md). Colours become `--dc-<hex>` / `--dc-rgba-…`, fonts `--dc-font-body` or
 * `--dc-font-mono`, radii `--dc-radius-<value>`.
 */
function themeable(name: string, value: string): string {
  if (name.startsWith('--') || value.includes('var(')) return value;
  if (name === 'font-family') {
    return `var(--dc-font-${/JetBrains|monospace/.test(value) ? 'mono' : 'body'}, ${value})`;
  }
  if (name === 'border-radius') {
    const key = value.replaceAll('%', 'pct').replace(/\s+/g, '_').replaceAll('.', 'p');
    return `var(--dc-radius-${key}, ${value})`;
  }
  return value
    .replace(RGBA, (match, args: string) => `var(--dc-${rgbaName(args)}, ${match})`)
    .replace(HEX, (match, hex: string) => `var(--dc-${hex.toUpperCase()}, ${match})`);
}

/**
 * Turns a CSS declaration string into a React style object.
 * The prototype in design/prototype keeps every style inline; this lets the app reuse those strings verbatim.
 */
export function css(text: string): CSSProperties {
  return parse(text, cache, themeable);
}

const rawCache = new Map<string, CSSProperties>();

/**
 * Like css(), but the values stay as written whatever the theme: for the few things that must show
 * fixed colours, such as the small picture of each theme in "Giao diện".
 */
export function cssRaw(text: string): CSSProperties {
  return parse(text, rawCache, (_name, value) => value);
}

function parse(
  text: string,
  store: Map<string, CSSProperties>,
  toValue: (name: string, value: string) => string,
): CSSProperties {
  const cached = store.get(text);
  if (cached) return cached;
  const style: Record<string, string> = {};
  for (const declaration of splitDeclarations(text)) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const name = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (name && value) style[toPropertyName(name)] = toValue(name, value);
  }
  const frozen = Object.freeze(style) as CSSProperties;
  store.set(text, frozen);
  return frozen;
}

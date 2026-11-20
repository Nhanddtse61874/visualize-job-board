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

/**
 * Turns a CSS declaration string into a React style object.
 * The prototype in design/prototype keeps every style inline; this lets the app reuse those strings verbatim.
 */
export function css(text: string): CSSProperties {
  const cached = cache.get(text);
  if (cached) return cached;
  const style: Record<string, string> = {};
  for (const declaration of splitDeclarations(text)) {
    const colon = declaration.indexOf(':');
    if (colon < 0) continue;
    const name = declaration.slice(0, colon).trim();
    const value = declaration.slice(colon + 1).trim();
    if (name && value) style[toPropertyName(name)] = value;
  }
  const frozen = Object.freeze(style) as CSSProperties;
  cache.set(text, frozen);
  return frozen;
}

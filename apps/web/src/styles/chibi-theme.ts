/**
 * The Chibi theme (spec/SPEC-chibi-theme.md, design/prototype/ModulesMock.dc.html with theme="chibi").
 *
 * css() writes every colour, font and radius of the design as `var(--dc-…, <design value>)`. This
 * module gives those variables their Chibi values under `:root[data-theme="chibi"]`: a few key
 * colours are chosen by hand (OVERRIDES), the rest follow one rule so that no colour is missed:
 * dark grounds become light pastel, light text becomes dark ink, and accents are darkened until they
 * read on white (contrast 4.5:1). The default theme defines no variable and keeps the design values.
 */

const WHITE = '#FFFFFF';
const PAGE = '#F4F0FC';
const INK = '#3B3355';

/** Hand-picked replacements for the colours that shape the screens, keyed by the design colour. */
const OVERRIDES: Record<string, string> = {
  // grounds
  '0E1014': PAGE,
  '0B0D11': PAGE,
  '12141A': WHITE,
  '0D0F13': '#F8F5FE',
  '14161D': '#FCFAFF',
  '171A22': WHITE,
  '1E2330': '#EDE6FF',
  '161920': WHITE,
  // lines
  '232731': '#EEE7FA',
  '262A33': '#E3DAF6',
  '2A2F3A': '#E3DAF6',
  '343A47': '#D7CCF0',
  '262B36': '#F1ECFB',
  // text
  E7E9EE: INK,
  C9CED8: '#4E4670',
  A0A8B6: '#625A82',
  '8A93A2': '#6E6690',
  // accents
  '5B9BFF': '#7357DE',
  '7FB2FF': '#5A3FC4',
  '9CC2FF': '#4F5FC0',
};

const FONT_BODY = 'Nunito, system-ui, sans-serif';

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(rgb: Rgb): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast ratio of two hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [luminance(hexToRgb(a)), luminance(hexToRgb(b))].sort((x, y) => y - x) as [number, number];
  return (la + 0.05) / (lb + 0.05);
}

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === rn
      ? ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6
      : max === gn
        ? ((bn - rn) / d + 2) / 6
        : ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number): number => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255];
}

/** The Chibi replacement of a design colour (hex, 3 or 6 digits). */
export function chibiColor(hex: string): string {
  const rgb = hexToRgb(hex);
  const key = rgbToHex(rgb).slice(1);
  const chosen = OVERRIDES[key];
  if (chosen) return chosen;
  if (key === 'FFFFFF') return WHITE;
  const [h, s, l] = rgbToHsl(rgb);
  if (s < 0.25 || l < 0.3) {
    // Greys and the near-black grounds: dark becomes light, light becomes ink.
    if (l < 0.3 && s >= 0.25) return rgbToHex(hslToRgb(h, Math.min(s, 0.7), 0.95));
    if (l < 0.1) return PAGE;
    if (l < 0.14) return WHITE;
    if (l < 0.19) return '#FBF9FF';
    if (l < 0.25) return '#E7DFF7';
    if (l < 0.33) return '#D7CCF0';
    if (l < 0.45) return '#A89FC6';
    if (l < 0.6) return '#6E6690';
    if (l < 0.75) return '#625A82';
    if (l < 0.85) return '#4E4670';
    return INK;
  }
  // Accents keep their hue and are darkened until they read on white.
  let light = l;
  let out = rgbToHex(hslToRgb(h, s, light));
  while (contrastRatio(out, WHITE) < 4.5 && light > 0.05) {
    light -= 0.02;
    out = rgbToHex(hslToRgb(h, s, light));
  }
  return out;
}

/** The Chibi replacement of an rgba() colour: shadows soften, white glows turn lavender, tints stay. */
function chibiRgba(r: number, g: number, b: number, a: number): string {
  const round = (x: number): number => Math.round(x * 1000) / 1000;
  if (Math.max(r, g, b) < 60)
    return `rgba(59,51,85,${a > 0.5 && Math.max(r, g, b) > 0 ? 0.38 : round(Math.min(a * 0.25, 0.18))})`;
  if (Math.min(r, g, b) > 200) return `rgba(108,79,216,${round(Math.min(a * 1.5, 0.2))})`;
  if (r === 91 && g === 155 && b === 255) return `rgba(115,87,222,${a})`;
  return `rgba(${r},${g},${b},${a})`;
}

/** Radii grow by half, so cards and buttons look softer; pills and circles stay. */
function chibiRadius(value: string): string {
  return value
    .split(' ')
    .map((part) => {
      const px = /^(\d+(?:\.\d+)?)px$/.exec(part);
      if (!px) return part;
      const n = Number(px[1]);
      if (n === 0 || n >= 100) return part;
      return `${n <= 4 ? n + 2 : Math.min(Math.round(n * 1.5 + 1), 28)}px`;
    })
    .join(' ');
}

/** The Chibi value of a variable written by css(), or null where the design value stays. */
export function chibiValueFor(name: string): string | null {
  const hex = /^--dc-([0-9A-F]{6}|[0-9A-F]{3})$/.exec(name);
  if (hex?.[1]) return chibiColor(`#${hex[1]}`);
  const rgba = /^--dc-rgba-(\d+)-(\d+)-(\d+)(?:-([\dp]+))?$/.exec(name);
  if (rgba) {
    const alpha = rgba[4] === undefined ? 1 : Number(rgba[4].replace('p', '.'));
    return chibiRgba(Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), alpha);
  }
  const radius = /^--dc-radius-(.+)$/.exec(name);
  if (radius?.[1]) {
    return chibiRadius(
      radius[1]
        .replaceAll('_', ' ')
        .replaceAll('pct', '%')
        .replace(/(\d)d(\d)/g, '$1.$2'),
    );
  }
  if (name === '--dc-font-body') return FONT_BODY;
  return null;
}

const defined = new Set<string>();
let sheet: CSSStyleSheet | null = null;

/**
 * Gives a variable written by css() its Chibi value, once. Rules go into one style element in the
 * page; outside a browser (server-side code, some tests) nothing happens.
 */
export function defineChibiVar(name: string): void {
  if (defined.has(name) || typeof document === 'undefined') return;
  defined.add(name);
  const value = chibiValueFor(name);
  if (value === null) return;
  if (!sheet) {
    const element = document.createElement('style');
    element.id = 'dc-chibi-vars';
    document.head.append(element);
    sheet = element.sheet;
  }
  sheet?.insertRule(`:root[data-theme="chibi"]{${name}:${value}}`, sheet.cssRules.length);
}

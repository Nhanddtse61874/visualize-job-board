import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { chibiColor, chibiValueFor, contrastRatio } from './chibi-theme';

const WHITE = '#FFFFFF';
const PAGE = '#F4F0FC';

/** Every hex colour written in the web app's sources. */
function colorsInSources(): string[] {
  const root = path.resolve(import.meta.dirname, '..');
  const found = new Set<string>();
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name);
      if (statSync(file).isDirectory()) walk(file);
      else if (/\.(ts|tsx)$/.test(name) && !name.includes('.test.')) {
        for (const match of readFileSync(file, 'utf8').matchAll(/#[0-9A-Fa-f]{6}\b/g)) {
          found.add(match[0].toUpperCase());
        }
      }
    }
  };
  walk(root);
  return [...found];
}

function lightness(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
}

describe('Chibi palette', () => {
  it('turns the dark grounds of the design into light pastel ones', () => {
    expect(chibiColor('#0E1014')).toBe(PAGE);
    expect(chibiColor('#12141A')).toBe(WHITE);
    for (const dark of ['#0B0D11', '#14161D', '#171A22', '#232731', '#262A33']) {
      expect(lightness(chibiColor(dark))).toBeGreaterThan(0.8);
    }
  });

  it('turns the light text of the design into dark ink that reads on white and on the page', () => {
    for (const text of ['#E7E9EE', '#C9CED8', '#A0A8B6', '#8A93A2']) {
      const mapped = chibiColor(text);
      expect(contrastRatio(mapped, WHITE)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(mapped, PAGE)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps every bright colour of the app readable as text on white', () => {
    const bright = colorsInSources().filter((hex) => lightness(hex) >= 0.45 && hex !== WHITE);
    expect(bright.length).toBeGreaterThan(20);
    for (const hex of bright) {
      expect(contrastRatio(chibiColor(hex), WHITE), `${hex} → ${chibiColor(hex)}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('keeps pure white, so knobs and light text on coloured buttons stay white', () => {
    expect(chibiColor('#FFFFFF')).toBe(WHITE);
    expect(chibiColor('#FFF')).toBe(WHITE);
  });
});

describe('chibiValueFor', () => {
  it('reads the colour, rgba, radius and font variables css() writes', () => {
    expect(chibiValueFor('--dc-0E1014')).toBe(PAGE);
    expect(chibiValueFor('--dc-rgba-0-0-0-0p9')).toMatch(/^rgba\(59,51,85,0\.\d+\)$/);
    expect(chibiValueFor('--dc-rgba-91-155-255-0p16')).toMatch(/^rgba\(\d+,\d+,\d+,0\.16\)$/);
    expect(chibiValueFor('--dc-radius-14px')).toBe('22px');
    expect(chibiValueFor('--dc-radius-0_28px_28px_0')).toBe('0 28px 28px 0');
    expect(chibiValueFor('--dc-radius-999px')).toBe('999px');
    expect(chibiValueFor('--dc-radius-50pct')).toBe('50%');
    expect(chibiValueFor('--dc-font-body')).toBe('Nunito, system-ui, sans-serif');
    expect(chibiValueFor('--dc-font-mono')).toBeNull();
    expect(chibiValueFor('--something-else')).toBeNull();
  });

  it('darkens the backdrop of dialogs less than other black shadows', () => {
    const backdrop = chibiValueFor('--dc-rgba-6-7-10-0p72');
    const shadow = chibiValueFor('--dc-rgba-0-0-0-0p35');
    expect(backdrop).toBe('rgba(59,51,85,0.38)');
    expect(shadow).not.toBe(backdrop);
  });
});

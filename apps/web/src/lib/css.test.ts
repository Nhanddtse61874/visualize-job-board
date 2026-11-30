import { describe, expect, it } from 'vitest';
import { css, cssRaw } from './css';

describe('css', () => {
  it('converts declarations to camelCase properties', () => {
    expect(css('display: flex; align-items:center;font-size: 12px')).toEqual({
      display: 'flex',
      alignItems: 'center',
      fontSize: '12px',
    });
  });

  it('keeps values that contain colons, commas and semicolons inside parentheses', () => {
    expect(css('background: url(data:image/png;base64,AA==)')).toEqual({
      background: 'url(data:image/png;base64,AA==)',
    });
    expect(css('transition: left 0.15s ease, top 0.2s').transition).toBe('left 0.15s ease, top 0.2s');
  });

  it('handles vendor prefixes and custom properties', () => {
    expect(css('-webkit-line-clamp: 2; --gap: 4px; color-scheme: dark')).toEqual({
      WebkitLineClamp: '2',
      '--gap': '4px',
      colorScheme: 'dark',
    });
  });

  it('ignores empty and malformed declarations', () => {
    expect(css(';; color: red;; broken ;')).toEqual({ color: 'red' });
    expect(css('')).toEqual({});
  });

  it('returns the same object for the same string', () => {
    expect(css('color: red')).toBe(css('color: red'));
  });
});

/*
 * A second theme replaces the design's colours, fonts and radii without touching the style strings of
 * the prototype: each one becomes a CSS variable whose fallback is the original value, so the default
 * theme (which sets no variable) renders exactly as before (spec/SPEC-chibi-theme.md).
 */
describe('css: theme variables', () => {
  it('turns hex colours into variables named after the colour', () => {
    expect(css('color: #8A93A2; background: #0d0f13')).toEqual({
      color: 'var(--dc-8A93A2, #8A93A2)',
      background: 'var(--dc-0D0F13, #0d0f13)',
    });
  });

  it('turns rgba() colours into variables, whatever the spacing', () => {
    expect(css('background: rgba(91,155,255,0.16)').background).toBe(
      'var(--dc-rgba-91-155-255-0p16, rgba(91,155,255,0.16))',
    );
    expect(css('background: rgba(91, 155, 255, 0.16)').background).toBe(
      'var(--dc-rgba-91-155-255-0p16, rgba(91, 155, 255, 0.16))',
    );
  });

  it('replaces every colour inside gradients, shadows and borders', () => {
    expect(css('background: linear-gradient(180deg, #171A22 0%, #14161D 100%)').background).toBe(
      'linear-gradient(180deg, var(--dc-171A22, #171A22) 0%, var(--dc-14161D, #14161D) 100%)',
    );
    expect(css('box-shadow: 0 0 0 3px rgba(76,195,138,0.14), 0 16px 36px -14px #000000').boxShadow).toBe(
      '0 0 0 3px var(--dc-rgba-76-195-138-0p14, rgba(76,195,138,0.14)), 0 16px 36px -14px var(--dc-000000, #000000)',
    );
    expect(css('border: 1px dashed #343A47').border).toBe('1px dashed var(--dc-343A47, #343A47)');
  });

  it('turns font families into the body or the mono font variable', () => {
    expect(css('font-family: Inter, system-ui, sans-serif').fontFamily).toBe(
      'var(--dc-font-body, Inter, system-ui, sans-serif)',
    );
    expect(css("font-family: 'JetBrains Mono', monospace").fontFamily).toBe(
      "var(--dc-font-mono, 'JetBrains Mono', monospace)",
    );
  });

  it('turns radii into variables named after the radius', () => {
    expect(css('border-radius: 14px').borderRadius).toBe('var(--dc-radius-14px, 14px)');
    expect(css('border-radius: 50%').borderRadius).toBe('var(--dc-radius-50pct, 50%)');
    expect(css('border-radius: 0 28px 28px 0').borderRadius).toBe(
      'var(--dc-radius-0_28px_28px_0, 0 28px 28px 0)',
    );
  });

  it('keeps the values as written in cssRaw()', () => {
    expect(cssRaw('background: #0E1014; border-radius: 6px')).toEqual({
      background: '#0E1014',
      borderRadius: '6px',
    });
  });

  it('leaves custom properties, existing variables and keywords alone', () => {
    expect(
      css('--accent: #5B9BFF; color: var(--x, #fff); background: transparent; color-scheme: dark'),
    ).toEqual({
      '--accent': '#5B9BFF',
      color: 'var(--x, #fff)',
      background: 'transparent',
      colorScheme: 'dark',
    });
  });
});

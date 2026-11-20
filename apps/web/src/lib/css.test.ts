import { describe, expect, it } from 'vitest';
import { css } from './css';

describe('css', () => {
  it('converts declarations to camelCase properties', () => {
    expect(css('display: flex; align-items:center;font-size: 12px')).toEqual({
      display: 'flex',
      alignItems: 'center',
      fontSize: '12px',
    });
  });

  it('keeps values that contain colons, commas and semicolons inside parentheses', () => {
    expect(css('background: linear-gradient(180deg,#1E222C 0%,#181B23 100%); color: #fff')).toEqual({
      background: 'linear-gradient(180deg,#1E222C 0%,#181B23 100%)',
      color: '#fff',
    });
    expect(css('background: url(data:image/png;base64,AA==)')).toEqual({
      background: 'url(data:image/png;base64,AA==)',
    });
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

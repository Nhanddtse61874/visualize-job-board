import { describe, expect, it } from 'vitest';
import { formatRelative } from './relative-time';

const now = new Date('2026-11-20T10:15:00.000Z');
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();

describe('formatRelative', () => {
  it('formats minutes, hours and days', () => {
    expect(formatRelative(ago(2 * 60_000), now)).toBe('2 phút trước');
    expect(formatRelative(ago(59 * 60_000 + 59_000), now)).toBe('59 phút trước');
    expect(formatRelative(ago(3 * 3_600_000), now)).toBe('3 giờ trước');
    expect(formatRelative(ago(2 * 86_400_000), now)).toBe('2 ngày trước');
  });

  it('says "vừa xong" under a minute and for timestamps in the future', () => {
    expect(formatRelative(ago(59_000), now)).toBe('vừa xong');
    expect(formatRelative(ago(-5_000), now)).toBe('vừa xong');
  });
});

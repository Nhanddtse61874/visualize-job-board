import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chibi } from './Chibi';
import { buildChibi } from './chibi-parts';

function preferReducedMotion(reduce: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('buildChibi', () => {
  it('names who the character is and how it is doing', () => {
    expect(buildChibi({ role: 'dev', mood: 'working' }).label).toBe('Develop đang làm');
    expect(buildChibi({ role: 'qa', mood: 'error' }).label).toBe('QA gặp lỗi');
    expect(buildChibi({ role: 'dev', mood: 'working', tired: true }).label).toBe(
      'Develop đang làm, mệt sau phiên dài',
    );
  });

  it('adds dark circles and slows the nod when tired', () => {
    const fresh = buildChibi({ role: 'dev', mood: 'working' });
    const tired = buildChibi({ role: 'dev', mood: 'working', tired: true });
    expect(tired.layers.some((layer) => layer.fill === 'rgba(110,80,150,0.38)')).toBe(true);
    expect(fresh.layers.some((layer) => layer.fill === 'rgba(110,80,150,0.38)')).toBe(false);
    expect(tired.motion.dur).toBe('2.4s');
  });

  it('waves one arm while waiting and holds the tool of its role while drawing', () => {
    expect(buildChibi({ role: 'planner', mood: 'waiting' }).arm?.values).toBe('0 46 96;-14 46 96;0 46 96');
    expect(buildChibi({ role: 'design', mood: 'working', pose: 'draw' }).arm?.toolFill).toBe('#F27BA8');
    expect(buildChibi({ role: 'lead', mood: 'working', pose: 'draw' }).arm?.toolFill).toBe('#FFE8A3');
    expect(buildChibi({ role: 'dev', mood: 'idle' }).arm).toBeNull();
  });

  it('draws every role in every mood', () => {
    for (const role of [
      'supervisor',
      'scribe',
      'planner',
      'assistant',
      'lead',
      'design',
      'dev',
      'qa',
    ] as const) {
      for (const mood of ['idle', 'working', 'waiting', 'error', 'done', 'sleep'] as const) {
        const drawing = buildChibi({ role, mood });
        expect(drawing.layers.length).toBeGreaterThan(15);
        expect(drawing.layers.every((layer) => layer.d.length > 0)).toBe(true);
      }
    }
  });
});

describe('Chibi', () => {
  it('is an image with a Vietnamese label', () => {
    preferReducedMotion(false);
    render(<Chibi role="scribe" mood="done" size={80} />);
    const image = screen.getByRole('img', { name: 'Scribe đã xong' });
    expect(image).toHaveAttribute('width', '80');
    expect(image).toHaveAttribute('height', '93');
  });

  it('moves unless the system asks for reduced motion', () => {
    preferReducedMotion(false);
    const { container, unmount } = render(<Chibi role="planner" mood="waiting" />);
    expect(container.querySelectorAll('animateTransform')).toHaveLength(2);
    unmount();

    preferReducedMotion(true);
    const still = render(<Chibi role="planner" mood="waiting" />);
    expect(still.container.querySelectorAll('animateTransform')).toHaveLength(0);
    expect(screen.getByRole('img', { name: 'Planner chờ bạn' })).toBeInTheDocument();
  });
});

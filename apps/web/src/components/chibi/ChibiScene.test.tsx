import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChibiScene, type SceneActivity } from './ChibiScene';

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

const ACTIVITIES: [SceneActivity, string][] = [
  ['code', 'Develop đang code'],
  ['plan', 'Planner đang vẽ kế hoạch lên bảng'],
  ['write', 'Scribe đang ghi chép'],
  ['test', 'QA đang chạy test'],
  ['grade', 'Supervisor đang chấm grade'],
  ['sort', 'Assistant đang phân loại file inbox'],
  ['breakdown', 'Team Lead đang rã task'],
  ['design', 'Design đang thiết kế giải pháp'],
];

describe('ChibiScene', () => {
  it.each(ACTIVITIES)('draws "%s" as one labelled image with a hidden character', (activity, label) => {
    preferReducedMotion(false);
    const { container } = render(<ChibiScene activity={activity} width={240} />);
    const scene = screen.getByRole('img', { name: label });
    expect(scene).toHaveStyle({ width: '240px', height: '160px' });
    expect(container.querySelector('svg[aria-hidden="true"] path')).not.toBeNull();
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });

  it('shows coffee and the time run so far when tired', () => {
    preferReducedMotion(false);
    render(<ChibiScene activity="code" tired elapsed="1 giờ 42 phút" />);
    expect(
      screen.getByRole('img', { name: 'Develop đang code, đã làm 1 giờ 42 phút, có vẻ mệt' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 giờ 42 phút')).toBeInTheDocument();
  });

  it('lets another role act out an activity', () => {
    preferReducedMotion(false);
    render(<ChibiScene activity="plan" role="design" />);
    expect(screen.getByRole('img', { name: 'Design đang vẽ kế hoạch lên bảng' })).toBeInTheDocument();
  });

  it('stands still, showing the finished drawing, when the system asks for reduced motion', () => {
    preferReducedMotion(false);
    const moving = render(<ChibiScene activity="plan" />);
    expect(
      moving.container.querySelectorAll('animate, animateTransform, animateMotion').length,
    ).toBeGreaterThan(0);
    moving.unmount();

    preferReducedMotion(true);
    const { container } = render(<ChibiScene activity="plan" />);
    expect(container.querySelectorAll('animate, animateTransform, animateMotion')).toHaveLength(0);
    const lines = [...container.querySelectorAll('path[stroke-dasharray]')];
    expect(lines.length).toBe(3);
    expect(lines.every((line) => line.getAttribute('stroke-dashoffset') === '0')).toBe(true);
  });
});

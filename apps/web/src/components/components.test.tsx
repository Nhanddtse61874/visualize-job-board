import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pageInfo, paginate } from '../lib/paginate';
import { DATE_ORDER_OPTIONS } from '../lib/sort';
import { DateRangeFilter, type QuickRange } from './DateRangeFilter';
import { JumpNav } from './JumpNav';
import { PagerButtons } from './Pager';
import { SortSelect } from './SortSelect';
import { StatusPill } from './Status';
import { Tabs } from './Tabs';
import { Toggle } from './Toggle';

describe('paginate', () => {
  it('describes the visible range', () => {
    expect(paginate(12, 0, 5)).toMatchObject({
      start: 0,
      end: 5,
      pages: 3,
      show: true,
      info: 'Hiển thị 1–5 / 12',
    });
    expect(paginate(12, 2, 5)).toMatchObject({ start: 10, end: 12, info: 'Hiển thị 11–12 / 12' });
  });

  it('clamps the page and hides the pager when everything fits', () => {
    expect(paginate(12, 9, 5).page).toBe(2);
    expect(paginate(12, -1, 5).page).toBe(0);
    expect(paginate(5, 0, 5).show).toBe(false);
    expect(paginate(0, 0, 5)).toMatchObject({ pages: 1, info: 'Hiển thị 0–0 / 0', show: false });
  });
});

describe('pageInfo', () => {
  it('describes a page cut by someone else', () => {
    expect(pageInfo({ page: 3, pages: 4, start: 21, end: 29 }, 29)).toMatchObject({
      show: true,
      info: 'Hiển thị 22–29 / 29',
    });
    expect(pageInfo({ page: 0, pages: 1, start: 0, end: 0 }, 0)).toMatchObject({
      show: false,
      info: 'Hiển thị 0–0 / 0',
    });
  });
});

describe('SortSelect', () => {
  it('shows the choices under "Sắp xếp" and reports the picked value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<SortSelect value="desc" options={DATE_ORDER_OPTIONS} onChange={onChange} />);
    const select = screen.getByLabelText(/Sắp xếp/);
    expect(select).toHaveValue('desc');
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Mới nhất trước', 'Cũ nhất trước']);
    expect(select).toHaveStyle({ height: '32px' });
    await user.selectOptions(select, 'asc');
    expect(onChange).toHaveBeenCalledWith('asc');
    rerender(<SortSelect value="desc" options={DATE_ORDER_OPTIONS} onChange={onChange} size="regular" />);
    expect(screen.getByLabelText(/Sắp xếp/)).toHaveStyle({ height: '36px' });
  });
});

describe('SortSelect names', () => {
  it('can carry a distinct accessible name that still contains the visible text', () => {
    render(
      <>
        <SortSelect ariaLabel="Sắp xếp task" value="desc" options={DATE_ORDER_OPTIONS} onChange={vi.fn()} />
        <SortSelect
          ariaLabel="Sắp xếp nhật ký"
          value="desc"
          options={DATE_ORDER_OPTIONS}
          onChange={vi.fn()}
        />
      </>,
    );
    expect(screen.getByRole('combobox', { name: 'Sắp xếp task' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Sắp xếp nhật ký' })).toBeInTheDocument();
  });
});

describe('PagerButtons', () => {
  it('moves between pages and stops at both ends', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn();
    const { rerender } = render(<PagerButtons info={paginate(12, 0, 5)} onPage={onPage} />);

    expect(screen.getByRole('button', { name: 'Trang 1' })).toHaveAttribute('aria-current', 'page');
    await user.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onPage).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPage).toHaveBeenLastCalledWith(1);
    await user.click(screen.getByRole('button', { name: 'Trang 3' }));
    expect(onPage).toHaveBeenLastCalledWith(2);

    onPage.mockClear();
    rerender(<PagerButtons info={paginate(12, 2, 5)} onPage={onPage} />);
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPage).not.toHaveBeenCalled();
  });
});

describe('Toggle', () => {
  it('reports its state and toggles with mouse and keyboard', async () => {
    const user = userEvent.setup();
    function Host() {
      const [on, setOn] = useState(true);
      return <Toggle on={on} label="Jira" onToggle={() => setOn(!on)} />;
    }
    render(<Host />);

    const toggle = screen.getByRole('button', { name: 'Tắt Jira' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Bật Jira' })).toHaveAttribute('aria-pressed', 'false');

    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Tắt Jira' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('StatusPill', () => {
  it('uses the status name from the design unless given other text', () => {
    render(
      <>
        <StatusPill status="waiting" />
        <StatusPill status="failed">3/24 test fail</StatusPill>
      </>,
    );
    // Styles are theme variables with the design colour as fallback (jsdom does not resolve var()).
    expect(screen.getByText('Chờ bạn').getAttribute('style')).toContain('#F2B33D');
    expect(screen.getByText('3/24 test fail').getAttribute('style')).toContain('#FF8F8F');
  });
});

describe('DateRangeFilter', () => {
  const quick: QuickRange[] = [
    { label: 'Hôm nay', from: '2026-11-20', to: '2026-11-20' },
    { label: 'Tất cả', from: '', to: '' },
  ];

  function Host({ onChange }: { onChange: (from: string, to: string) => void }) {
    const [range, setRange] = useState({ from: '', to: '' });
    return (
      <DateRangeFilter
        from={range.from}
        to={range.to}
        quick={quick}
        onChange={(from, to) => {
          setRange({ from, to });
          onChange(from, to);
        }}
      />
    );
  }

  it('marks the quick range that matches and applies one on click', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);

    expect(screen.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Hôm nay' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-11-20', '2026-11-20');
    expect(screen.getByRole('button', { name: 'Hôm nay' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Từ ngày')).toHaveValue('2026-11-20');
  });

  it('changes one bound and keeps the other', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Host onChange={onChange} />);

    await user.type(screen.getByLabelText('Đến ngày'), '2026-11-30');
    expect(onChange).toHaveBeenLastCalledWith('', '2026-11-30');
    await user.type(screen.getByLabelText('Từ ngày'), '2026-11-01');
    expect(onChange).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30');
  });
});

describe('Tabs', () => {
  function Host() {
    const [tab, setTab] = useState<'chat' | 'handoff' | 'info'>('chat');
    return (
      <Tabs
        label="Chế độ xem"
        items={[
          { id: 'chat', label: 'Chat' },
          { id: 'handoff', label: 'Bàn giao' },
          { id: 'info', label: 'Thông tin' },
        ]}
        value={tab}
        onChange={setTab}
        listStyle="display:flex"
        tabStyle={(selected) => (selected ? 'color:#E7E9EE' : 'color:#A0A8B6')}
      />
    );
  }

  it('selects on click and with arrow keys, wrapping around', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const tabs = within(screen.getByRole('tablist', { name: 'Chế độ xem' }));
    const selected = () => tabs.getByRole('tab', { selected: true }).textContent;

    await user.click(tabs.getByRole('tab', { name: 'Bàn giao' }));
    expect(selected()).toBe('Bàn giao');

    await user.keyboard('{ArrowRight}');
    expect(selected()).toBe('Thông tin');
    expect(tabs.getByRole('tab', { name: 'Thông tin' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(selected()).toBe('Chat');
    await user.keyboard('{ArrowLeft}');
    expect(selected()).toBe('Thông tin');
    await user.keyboard('{Home}');
    expect(selected()).toBe('Chat');
  });
});

describe('JumpNav', () => {
  const targets = [
    { id: 'sec-kpi', label: 'Chỉ số chính', color: '#C9CED8' },
    { id: 'jira-title', label: 'Task Jira', color: '#9CC2FF' },
  ];

  it('opens the section list and closes it after picking a section', async () => {
    const user = userEvent.setup();
    render(<JumpNav targets={targets} />);
    const button = screen.getByRole('button', { name: 'Đi tới mục trên trang' });

    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: 'Đi tới mục' })).not.toBeInTheDocument();

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const list = within(screen.getByRole('navigation', { name: 'Đi tới mục' }));
    expect(list.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '#sec-kpi',
      '#jira-title',
    ]);

    await user.click(list.getByRole('link', { name: 'Task Jira' }));
    expect(screen.queryByRole('navigation', { name: 'Đi tới mục' })).not.toBeInTheDocument();
  });
});

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { stubApi } from '../../test/api-stub';
import { SettingsPage } from './SettingsPage';

beforeEach(() =>
  stubApi({
    '/api/grade/criteria-file': {
      path: '~/dev-cockpit/grade-criteria.json',
      levels: ['PE1+', 'PE2', 'PE2+', 'PE3', 'PE3+', 'PE4'],
      isSample: true,
    },
  }),
);

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
  );
}

describe('module settings popup', () => {
  it('opens from the card and shows the settings of that module only', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Cài đặt Grade roles' }));

    const dialog = screen.getByRole('dialog', { name: 'Grade roles' });
    expect(within(dialog).getByText('Agent Supervisor')).toBeInTheDocument();
    expect(within(dialog).getByText('~/dev-cockpit/grade-criteria.json')).toBeInTheDocument();
    expect(within(dialog).getByText('Đang dùng nội dung mẫu')).toBeInTheDocument();
    expect(within(dialog).queryByText('Agent Planner')).not.toBeInTheDocument();
  });

  it('closes with "Xong", the close button and Esc, giving focus back to the opener', async () => {
    const user = userEvent.setup();
    renderPage();
    const opener = await screen.findByRole('button', { name: 'Cài đặt Lịch họp' });

    for (const close of [
      () => user.click(screen.getByRole('button', { name: 'Xong' })),
      () => user.click(screen.getByRole('button', { name: 'Đóng' })),
      () => user.keyboard('{Escape}'),
    ]) {
      await user.click(opener);
      expect(screen.getByRole('dialog', { name: 'Lịch họp' })).toBeInTheDocument();
      await close();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    }
  });
});

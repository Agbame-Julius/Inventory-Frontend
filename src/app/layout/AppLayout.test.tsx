import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ThemeProvider } from '../../lib/theme';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { AppLayout } from './AppLayout';

vi.mock('../../features/business/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../features/business/api')>()),
  fetchLogoUrl: vi.fn().mockResolvedValue(null),
}));

const routes: RouteObject[] = [
  {
    element: (
      <ThemeProvider>
        <AppLayout />
      </ThemeProvider>
    ),
    children: [{ path: '*', element: <p>page</p> }],
  },
];

describe('AppLayout', () => {
  it('gives the admin the full menu with Inventory, Debtors and Payables', async () => {
    renderWithAuth(routes, '/debtors', makeAuth({ status: 'authenticated', user: makeUser() }));
    const nav = screen.getAllByRole('navigation', { name: 'Main' })[0]!;
    for (const label of ['Dashboard', 'Sales', 'Debtors', 'Purchases', 'Payables', 'Inventory', 'Staff']) {
      expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(within(nav).queryByRole('link', { name: 'Stock' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Debtors' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Demo Mart', { selector: 'span' })).toBeInTheDocument();
  });

  it('gives a sales person a bottom bar with Sell, My sales, Debtors, Summary and Account', () => {
    renderWithAuth(routes, '/sell', makeAuth({ status: 'authenticated', user: makeUser({ role: 'SALES_PERSON' }) }));
    const bars = screen.getAllByRole('navigation', { name: 'Main' });
    const bottom = bars.at(-1)!;
    expect(within(bottom).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Sell',
      'My sales',
      'Debtors',
      'Summary',
      'Account',
    ]);
  });

  it('marks the platform owner console, and switches the theme', async () => {
    renderWithAuth(routes, '/admin', makeAuth({ status: 'authenticated', user: makeUser({ role: 'SUPER_ADMIN', tenantId: undefined, tenantName: undefined }) }));
    const user = userEvent.setup();
    expect(screen.getAllByText('Platform console')[0]).toBeInTheDocument();

    document.documentElement.classList.remove('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement).toHaveClass('dark');
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });
});

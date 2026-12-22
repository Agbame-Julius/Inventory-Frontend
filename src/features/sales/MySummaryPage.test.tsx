import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchMyPeriods, fetchMySummary } from './api';
import { MySummaryPage } from './MySummaryPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchMyPeriods: vi.fn(),
  fetchMySummary: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/my-summary', element: <MySummaryPage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ role: 'SALES_PERSON', currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('MySummaryPage', () => {
  beforeEach(() => {
    vi.mocked(fetchMyPeriods).mockResolvedValue({
      timezone: 'Africa/Accra',
      today: { from: '2026-12-15', to: '2026-12-15', saleCount: 3, totalAmount: 292 },
      thisWeek: { from: '2026-12-14', to: '2026-12-15', saleCount: 6, totalAmount: 411 },
      thisMonth: { from: '2026-12-01', to: '2026-12-15', saleCount: 46, totalAmount: 4640.5 },
    });
    vi.mocked(fetchMySummary).mockResolvedValue({
      from: '2026-12-15',
      to: '2026-12-15',
      timezone: 'Africa/Accra',
      saleCount: 3,
      totalAmount: 292,
      averageSale: 97.33,
      voidedCount: 0,
      paidCount: 2,
      paidAmount: 192,
      creditCount: 1,
      creditAmount: 100,
      outstandingCredit: 60,
      overdueCredit: 0,
      byPaymentMethod: [],
      byDay: [{ date: '2026-12-15', saleCount: 3, totalAmount: 292 }],
      topProducts: [],
    });
  });

  it('shows sales for today, this week and this month side by side', async () => {
    renderWithAuth(routes, '/my-summary', auth);
    const glance = screen.getByRole('region', { name: 'Today, this week and this month' });

    expect(await within(glance).findByText('46 sales')).toBeInTheDocument();
    expect(within(glance).getByText('3 sales')).toBeInTheDocument();
    expect(within(glance).getByText('6 sales')).toBeInTheDocument();
    expect(within(glance).getByText(/4,640\.50/)).toBeInTheDocument();
    expect(screen.queryByText(/profit/i)).not.toBeInTheDocument();
  });
});

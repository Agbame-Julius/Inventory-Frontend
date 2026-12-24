import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchDashboard, type DashboardReport } from './api';
import { change } from '../../components/ui/StatCard';
import { debtorSummary } from '../../test/fixtures';
import { DashboardPage } from './DashboardPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchDashboard: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/sales', element: <p>sales page</p> },
];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

const product = (name: string, quantity: number, revenue: number) => ({
  productId: `p-${name}`,
  name,
  sku: name.slice(0, 3).toUpperCase(),
  unit: 'pcs',
  quantity,
  revenue,
  profit: revenue / 4,
  saleCount: quantity,
});

function report(overrides: Partial<DashboardReport> = {}): DashboardReport {
  return {
    from: '2026-12-14',
    to: '2026-12-15',
    timezone: 'Africa/Accra',
    granularity: 'DAY',
    totals: {
      from: '2026-12-14',
      to: '2026-12-15',
      saleCount: 12,
      revenue: 600,
      cost: 450,
      profit: 150,
      averageSale: 50,
      voidedCount: 1,
      creditSales: 100,
      debtsCollected: 40,
      cashCollected: 540,
    },
    previous: {
      from: '2026-12-12',
      to: '2026-12-13',
      saleCount: 10,
      revenue: 500,
      cost: 400,
      profit: 100,
      averageSale: 50,
      voidedCount: 0,
      creditSales: 0,
      debtsCollected: 0,
      cashCollected: 450,
    },
    trend: [
      { periodStart: '2026-12-14', saleCount: 5, revenue: 250, profit: 60 },
      { periodStart: '2026-12-15', saleCount: 7, revenue: 350, profit: 90 },
    ],
    salesPersons: [
      { userId: 'u-2', fullName: 'Kofi Boateng', role: 'SALES_PERSON', active: true, saleCount: 8, revenue: 400, profit: 100 },
      { userId: 'u-3', fullName: 'Efua Owusu', role: 'SALES_PERSON', active: true, saleCount: 0, revenue: 0, profit: 0 },
    ],
    paymentMethods: [{ paymentMethod: 'CASH', saleCount: 12, revenue: 600 }],
    products: {
      topByQuantity: [product('Cola', 30, 240), product('Rice', 2, 250)],
      topByRevenue: [product('Rice', 2, 250), product('Cola', 30, 240)],
      lowestByQuantity: [product('Lotion', 0, 0)],
      lowestByRevenue: [product('Lotion', 0, 0)],
    },
    lowStock: {
      lowCount: 1,
      outCount: 1,
      items: [
        { productId: 'p-out', name: 'Body Lotion', sku: 'PRC-2', unit: 'pcs', stockQuantity: 0, lowStockThreshold: 5 },
        { productId: 'p-low', name: 'Cooking Oil', sku: 'GRC-3', unit: 'pcs', stockQuantity: 1, lowStockThreshold: 12 },
      ],
    },
    receivables: debtorSummary(),
    payables: {
      from: '2026-12-14',
      to: '2026-12-15',
      totalPayable: 6060,
      overdueAmount: 0,
      supplierCount: 1,
      openInvoiceCount: 1,
      paid: 0,
    },
    ...overrides,
  };
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.mocked(fetchDashboard).mockReset();
    vi.mocked(fetchDashboard).mockResolvedValue(report());
  });

  it("shows today's figures with the change against the previous period, cash collected and credit", async () => {
    renderWithAuth(routes, '/dashboard', auth);

    expect(await screen.findAllByText('+20%')).toHaveLength(3); // revenue, cash collected and transactions
    expect(screen.getByText('+50%')).toBeInTheDocument(); // profit
    expect(screen.getByText('25.0% margin')).toBeInTheDocument();
    expect(screen.getByText(/1 voided$/)).toBeInTheDocument();
    expect(screen.getByText('Cash collected')).toBeInTheDocument();
    expect(screen.getByText(/incl\. .*40\.00 from debtors/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Outstanding credit \(receivables\)/ })).toHaveAttribute('href', '/debtors');
    expect(screen.getByRole('link', { name: /Payables outstanding/ })).toHaveAttribute('href', '/payables');
    expect(screen.getByText(/558\.80 overdue · 3 debtors/)).toBeInTheDocument();
    const [from, to] = vi.mocked(fetchDashboard).mock.calls[0]!;
    expect(from).toBe(to); // "Today"
  });

  it('switches between top and lowest sellers, by quantity or revenue', async () => {
    renderWithAuth(routes, '/dashboard', auth);
    const user = userEvent.setup();
    const products = (await screen.findByRole('heading', { name: 'Products' })).closest('section')!;

    const names = () => within(products).getAllByRole('listitem').map((li) => li.textContent);
    expect(names()[0]).toContain('Cola');
    await user.click(within(products).getByRole('button', { name: 'By revenue' }));
    expect(names()[0]).toContain('Rice');
    await user.click(within(products).getByRole('button', { name: 'Lowest sellers' }));
    expect(names()[0]).toContain('Lotion');
    expect(within(products).getByText('Products on sale, including those that sold nothing.')).toBeInTheDocument();
  });

  it('links people and products to their sales for the same period, and shows low stock', async () => {
    renderWithAuth(routes, '/dashboard', auth);

    const kofi = await screen.findByRole('link', { name: /Kofi Boateng/ });
    expect(kofi).toHaveAttribute('href', '/sales?from=2026-12-14&to=2026-12-15&salesPersonId=u-2');
    expect(screen.getByRole('link', { name: /Cola/ })).toHaveAttribute('href', '/sales?from=2026-12-14&to=2026-12-15&productId=p-Cola');
    expect(screen.getByText('1 out of stock')).toBeInTheDocument();
    expect(screen.getByText('1 running low')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Body Lotion/ })).toHaveTextContent('Out of stock');
    expect(screen.getByRole('link', { name: /Cooking Oil/ })).toHaveTextContent('1 pcs left');
  });

  it('changes the period with the date picker', async () => {
    renderWithAuth(routes, '/dashboard', auth);
    const user = userEvent.setup();
    await screen.findByText('+50%');

    await user.click(screen.getByRole('button', { name: 'Period: Today' }));
    await user.click(await screen.findByRole('button', { name: 'This month' }));
    const last = vi.mocked(fetchDashboard).mock.calls.at(-1)!;
    expect(last[0]).toMatch(/-01$/);
  });

  it('works out changes, including from zero', () => {
    expect(change(120, 100)).toBeCloseTo(0.2);
    expect(change(50, 100)).toBeCloseTo(-0.5);
    expect(change(10, 0)).toBeNull();
    expect(change(0, 0)).toBe(0);
  });
});

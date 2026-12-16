import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page, product, purchase } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchProducts, fetchProductSummary } from '../products/api';
import { fetchPurchase, fetchPurchases, fetchPurchaseSummary } from './api';
import { PurchasesPage } from './PurchasesPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchPurchases: vi.fn(),
  fetchPurchaseSummary: vi.fn(),
  fetchPurchase: vi.fn(),
}));
vi.mock('../products/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../products/api')>()),
  fetchProducts: vi.fn(),
  fetchProductSummary: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/purchases', element: <PurchasesPage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('PurchasesPage', () => {
  beforeEach(() => {
    vi.mocked(fetchProductSummary).mockResolvedValue({
      productCount: 14,
      lowStockCount: 3,
      outOfStockCount: 1,
      totalCostValue: 14263.8,
      totalSellingValue: 19941.5,
      expectedProfit: 5677.7,
    });
    vi.mocked(fetchProducts).mockResolvedValue(page([product()]));
    vi.mocked(fetchPurchaseSummary).mockResolvedValue({
      purchaseCount: 1,
      voidedCount: 1,
      lineCount: 2,
      totalCost: 198,
      totalSelling: 318,
      expectedProfit: 120,
    });
    vi.mocked(fetchPurchases).mockResolvedValue(
      page([
        { ...purchase(), items: undefined } as never,
        { ...purchase({ id: 'pu-2', invoiceNumber: 'INV-78', status: 'VOIDED' }), items: undefined } as never,
      ]),
    );
    vi.mocked(fetchPurchase).mockResolvedValue(purchase());
  });

  it('lists every product with its stock values and sorts by a column', async () => {
    renderWithAuth(routes, '/purchases', auth);
    const user = userEvent.setup();

    expect(await screen.findByRole('tab', { name: 'All Products', selected: true })).toBeInTheDocument();
    expect(await screen.findByText(/14,263\.80/)).toBeInTheDocument();
    expect(screen.getByText(/5,677\.70/)).toBeInTheDocument();
    expect(screen.getByText('3 low or out of stock')).toBeInTheDocument();
    const row = (await screen.findByRole('link', { name: 'Cola Soda 500ml' })).closest('tr')!;
    expect(within(row).getByText(/54\.00/)).toBeInTheDocument(); // value at cost
    expect(within(row).getByText(/84\.00/)).toBeInTheDocument(); // value at selling price
    expect(screen.getByRole('link', { name: /New Purchase/ })).toHaveAttribute('href', '/purchases/new');

    await user.click(screen.getByRole('button', { name: /Value at cost/ }));
    expect(vi.mocked(fetchProducts).mock.calls.at(-1)![0]).toMatchObject({ sort: 'stockValueCost,desc' });
    await user.click(screen.getByRole('button', { name: /Value at cost/ }));
    expect(vi.mocked(fetchProducts).mock.calls.at(-1)![0]).toMatchObject({ sort: 'stockValueCost,asc' });
  });

  it("shows today's purchases by default, totals without voided ones, and expands a row", async () => {
    const { router } = renderWithAuth(routes, '/purchases', auth);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Purchase History' }));
    expect(router.state.location.search).toBe('?tab=history');
    expect(screen.getByRole('button', { name: 'Today', pressed: true })).toBeInTheDocument();
    const filters = vi.mocked(fetchPurchases).mock.calls[0]![0];
    expect(filters.from).toBe(filters.to);
    expect(await screen.findByText('1 voided, not counted')).toBeInTheDocument();
    expect(screen.getByText('Voided')).toBeInTheDocument();

    const row = screen.getByRole('link', { name: 'INV-77' }).closest('tr')!;
    await user.click(within(row).getByRole('button', { name: 'Show items' }));
    expect(await screen.findByRole('link', { name: 'Pineapple Juice' })).toBeInTheDocument();
    expect(screen.getByText('New product')).toBeInTheDocument();
    expect(fetchPurchase).toHaveBeenCalledWith('pu-1');

    await user.click(screen.getByRole('button', { name: 'This month' }));
    const month = vi.mocked(fetchPurchases).mock.calls.at(-1)![0];
    expect(month.from).toMatch(/-01$/);
    expect(vi.mocked(fetchPurchaseSummary).mock.calls.at(-1)).toEqual([month.from, month.to]);
  });
});

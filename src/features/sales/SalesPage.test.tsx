import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { product } from '../../test/fixtures';
import { fetchProduct, fetchProducts } from '../products/api';
import { fetchSalesPersons } from '../staff/api';
import { fetchSales, fetchSalesTotals } from './api';
import { SalesPage } from './SalesPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchSales: vi.fn(),
  fetchSalesTotals: vi.fn(),
}));
vi.mock('../products/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../products/api')>()),
  fetchProducts: vi.fn(),
  fetchProduct: vi.fn(),
}));
vi.mock('../staff/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../staff/api')>()),
  fetchSalesPersons: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/sales', element: <SalesPage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('SalesPage', () => {
  beforeEach(() => {
    vi.mocked(fetchSalesPersons).mockResolvedValue(
      page([{ id: 'u-2', fullName: 'Kofi Boateng', phone: '+233200000002', active: true, mustChangePassword: false, createdAt: '2026-10-01T00:00:00Z' }]),
    );
    vi.mocked(fetchSalesTotals).mockResolvedValue({ saleCount: 2, totalAmount: 120, totalCost: 80, totalProfit: 40, voidedCount: 1 });
    vi.mocked(fetchSales).mockResolvedValue(
      page([
        { id: 's-1', saleNumber: 12, salesPersonId: 'u-2', salesPersonName: 'Kofi Boateng', paymentMethod: 'CASH', totalAmount: 70, totalProfit: 25, lineCount: 2, soldAt: '2026-12-15T10:00:00Z', status: 'COMPLETED' },
        { id: 's-2', saleNumber: 13, salesPersonId: 'u-2', salesPersonName: 'Kofi Boateng', paymentMethod: 'CARD', totalAmount: 30, totalProfit: 9, lineCount: 1, soldAt: '2026-12-15T11:00:00Z', status: 'VOIDED' },
      ]),
    );
  });

  it("shows today's totals and sales, and filters by seller", async () => {
    renderWithAuth(routes, '/sales', auth);
    const user = userEvent.setup();

    expect(await screen.findByText('Sale #12')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Sales' })).getByText('Voided')).toBeInTheDocument();
    expect(await screen.findByText('1 voided')).toBeInTheDocument();
    expect(screen.getByText(/^profit .*25\.00$/)).toBeInTheDocument();
    const today = vi.mocked(fetchSales).mock.calls[0]![0];
    expect(today.from).toBe(today.to);

    await user.selectOptions(await screen.findByLabelText('Sold by'), 'u-2');
    expect(vi.mocked(fetchSales).mock.calls.at(-1)![0]).toMatchObject({ salesPersonId: 'u-2' });

    await user.selectOptions(screen.getByLabelText('Period'), 'custom');
    const from = screen.getByLabelText('From');
    await user.clear(from);
    await user.type(from, '2026-12-20');
    expect(screen.getByText('Choose an end date on or after the start date')).toBeInTheDocument();
  });

  it('takes filters from the link and filters by product', async () => {
    vi.mocked(fetchProduct).mockResolvedValue(product({ id: 'p-7', name: 'Jasmine Rice 5kg' }));
    vi.mocked(fetchProducts).mockResolvedValue(page([product({ id: 'p-8', name: 'Cola 500ml', sku: 'BEV-00001' })]));
    renderWithAuth(routes, '/sales?from=2026-12-01&to=2026-12-15&productId=p-7&paymentMethod=CARD', auth);
    const user = userEvent.setup();

    expect(await screen.findByText('Jasmine Rice 5kg')).toBeInTheDocument();
    expect(screen.getByLabelText('Period')).toHaveValue('custom');
    expect(screen.getByLabelText('Payment')).toHaveValue('CARD');
    expect(vi.mocked(fetchSales).mock.calls[0]![0]).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-15',
      productId: 'p-7',
      paymentMethod: 'CARD',
    });

    await user.click(screen.getByRole('button', { name: 'Clear product filter' }));
    await user.type(screen.getByLabelText('Product'), 'cola');
    await user.click(await screen.findByRole('button', { name: /Cola 500ml/ }));
    expect(vi.mocked(fetchSales).mock.calls.at(-1)![0]).toMatchObject({ productId: 'p-8' });
  });
});

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page, saleListItem } from '../../test/fixtures';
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
        saleListItem({ id: 's-1', saleNumber: 12, salesPersonId: 'u-2', totalAmount: 70, totalProfit: 25, lineCount: 2, amountPaid: 70 }),
        saleListItem({ id: 's-2', saleNumber: 13, salesPersonId: 'u-2', paymentMethod: 'CARD', totalAmount: 30, totalProfit: 9, status: 'VOIDED' }),
        saleListItem({
          id: 's-3',
          saleNumber: 14,
          salesPersonId: 'u-2',
          paymentMethod: 'CREDIT',
          totalAmount: 50,
          totalProfit: 12,
          amountPaid: 0,
          balance: 50,
          paymentStatus: 'OUTSTANDING',
          overdue: true,
          customerName: 'Abena Kyei',
          dueDate: '2026-12-10',
        }),
      ]),
    );
  });

  function table() {
    return within(screen.getByRole('table', { name: 'Sales' }));
  }

  it("shows today's totals and sales with their payment status, and filters", async () => {
    renderWithAuth(routes, '/sales', auth);
    const user = userEvent.setup();

    await screen.findByRole('table', { name: 'Sales' });
    expect(table().getByRole('link', { name: /#12/ })).toHaveAttribute('href', '/sales/s-1');
    expect(table().getByText('Voided')).toBeInTheDocument();
    expect(table().getByText('Overdue')).toBeInTheDocument();
    expect(table().getByText('Abena Kyei')).toBeInTheDocument();
    expect(await screen.findByText('1 voided')).toBeInTheDocument();
    const today = vi.mocked(fetchSales).mock.calls[0]![0];
    expect(today.from).toBe(today.to);

    await user.selectOptions(await screen.findByLabelText('Sold by'), 'u-2');
    expect(vi.mocked(fetchSales).mock.calls.at(-1)![0]).toMatchObject({ salesPersonId: 'u-2' });

    await user.selectOptions(screen.getByLabelText('Payment method'), 'CREDIT');
    await user.selectOptions(screen.getByLabelText('Payment status'), 'overdue');
    expect(vi.mocked(fetchSales).mock.calls.at(-1)![0]).toMatchObject({ paymentMethod: 'CREDIT', paymentStatus: 'overdue' });
    expect(vi.mocked(fetchSalesTotals).mock.calls.at(-1)![0]).toMatchObject({ paymentStatus: 'overdue' });
  });

  it('takes filters from the link and filters by product', async () => {
    vi.mocked(fetchProduct).mockResolvedValue(product({ id: 'p-7', name: 'Jasmine Rice 5kg' }));
    vi.mocked(fetchProducts).mockResolvedValue(page([product({ id: 'p-8', name: 'Cola 500ml', sku: 'BEV-00001' })]));
    renderWithAuth(routes, '/sales?from=2026-12-01&to=2026-12-15&productId=p-7&paymentMethod=CARD&paymentStatus=paid', auth);
    const user = userEvent.setup();

    expect(await screen.findByText('Jasmine Rice 5kg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Period: / })).toHaveAccessibleName(/1 Dec 2026|Dec 1, 2026/);
    expect(screen.getByLabelText('Payment method')).toHaveValue('CARD');
    expect(screen.getByLabelText('Payment status')).toHaveValue('paid');
    expect(vi.mocked(fetchSales).mock.calls[0]![0]).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-15',
      productId: 'p-7',
      paymentMethod: 'CARD',
      paymentStatus: 'paid',
    });

    await user.click(screen.getByRole('button', { name: 'Clear product filter' }));
    await user.type(screen.getByLabelText('Product'), 'cola');
    await user.click(await screen.findByRole('button', { name: /Cola 500ml/ }));
    expect(vi.mocked(fetchSales).mock.calls.at(-1)![0]).toMatchObject({ productId: 'p-8' });
  });
});

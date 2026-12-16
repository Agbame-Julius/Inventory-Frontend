import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchSale, voidSale, type Sale } from './api';
import { SaleDetailPage } from './SaleDetailPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchSale: vi.fn(),
  voidSale: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/sales/:saleId', element: <SaleDetailPage /> },
  { path: '/my-sales/:saleId', element: <SaleDetailPage /> },
];

const sellerView: Sale = {
  id: 's-1',
  saleNumber: 246,
  salesPersonId: 'u-2',
  salesPersonName: 'Kofi Boateng',
  paymentMethod: 'CASH',
  totalAmount: 12,
  lineCount: 1,
  soldAt: '2026-12-15T10:00:00Z',
  status: 'COMPLETED',
  items: [{ productId: 'p-1', productName: 'Soap', sku: 'PRD-00001', unit: 'pcs', quantity: 3, unitPrice: 4, lineTotal: 12 }],
};

const adminView: Sale = {
  ...sellerView,
  totalCost: 7.5,
  totalProfit: 4.5,
  items: [{ ...sellerView.items[0]!, unitCost: 2.5, lineCost: 7.5 }],
};

const admin = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS' }) });
const seller = makeAuth({ status: 'authenticated', user: makeUser({ id: 'u-2', role: 'SALES_PERSON', currencyCode: 'GHS' }) });

describe('SaleDetailPage', () => {
  beforeEach(() => {
    vi.mocked(fetchSale).mockReset();
    vi.mocked(voidSale).mockReset();
  });

  it('shows a seller the receipt without cost, profit or void', async () => {
    vi.mocked(fetchSale).mockResolvedValue(sellerView);
    renderWithAuth(routes, '/my-sales/s-1', seller);

    expect(await screen.findByText('Sale #246')).toBeInTheDocument();
    expect(screen.queryByText('Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('Profit')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Void sale' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← My sales' })).toHaveAttribute('href', '/my-sales');
  });

  it('lets the admin void a sale with a reason', async () => {
    const voided: Sale = {
      ...adminView,
      status: 'VOIDED',
      voidedAt: '2026-12-15T11:00:00Z',
      voidedByName: 'Ama Mensah',
      voidReason: 'Customer returned the items',
    };
    vi.mocked(fetchSale).mockResolvedValue(adminView);
    vi.mocked(voidSale).mockImplementation(async () => {
      vi.mocked(fetchSale).mockResolvedValue(voided); // what the server returns from now on
      return voided;
    });
    renderWithAuth(routes, '/sales/s-1', admin);
    const user = userEvent.setup();

    expect(await screen.findByText('Profit')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Void sale' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(screen.getAllByRole('button', { name: 'Void sale' }).at(-1)!);
    expect(await screen.findByText('Give a reason for voiding this sale')).toBeInTheDocument();
    expect(voidSale).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Reason'), 'Customer returned the items');
    await user.click(screen.getAllByRole('button', { name: 'Void sale' }).at(-1)!);

    expect(await screen.findByText('This sale was voided')).toBeInTheDocument();
    expect(dialog).not.toBeInTheDocument();
    expect(voidSale).toHaveBeenCalledWith('s-1', 'Customer returned the items');
    expect(screen.getByText('Reason: Customer returned the items')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Void sale' })).not.toBeInTheDocument();
  });
});

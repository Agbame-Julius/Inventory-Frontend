import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { todayIn } from '../../lib/dates';
import { creditSale, sale } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { paySale, reverseSalePayment } from '../credit/api';
import { fetchSale, voidSale, type Sale } from './api';
import { SaleDetailPage } from './SaleDetailPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchSale: vi.fn(),
  voidSale: vi.fn(),
}));
vi.mock('../credit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../credit/api')>()),
  paySale: vi.fn(),
  reverseSalePayment: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/sales/:saleId', element: <SaleDetailPage /> },
  { path: '/my-sales/:saleId', element: <SaleDetailPage /> },
  { path: '/debtors/sales/:saleId', element: <SaleDetailPage /> },
];

const sellerView: Sale = sale({
  id: 's-1',
  saleNumber: 246,
  salesPersonId: 'u-2',
  totalAmount: 12,
  amountPaid: 12,
  items: [{ productId: 'p-1', productName: 'Soap', sku: 'PRD-00001', unit: 'pcs', quantity: 3, unitPrice: 4, lineTotal: 12 }],
});

const adminView: Sale = {
  ...sellerView,
  totalCost: 7.5,
  totalProfit: 4.5,
  items: [{ ...sellerView.items[0]!, unitCost: 2.5, lineCost: 7.5 }],
};

const admin = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }) });
const seller = makeAuth({
  status: 'authenticated',
  user: makeUser({ id: 'u-2', role: 'SALES_PERSON', currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('SaleDetailPage', () => {
  beforeEach(() => {
    vi.mocked(fetchSale).mockReset();
    vi.mocked(voidSale).mockReset();
    vi.mocked(paySale).mockReset();
    vi.mocked(reverseSalePayment).mockReset();
  });

  it('shows a seller the receipt without cost, profit or void', async () => {
    vi.mocked(fetchSale).mockResolvedValue(sellerView);
    renderWithAuth(routes, '/my-sales/s-1', seller);

    expect(await screen.findByText('Sale #246')).toBeInTheDocument();
    expect(screen.queryByText('Cost')).not.toBeInTheDocument();
    expect(screen.queryByText('Profit')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Void sale/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Payments' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My sales' })).toHaveAttribute('href', '/my-sales');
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
    await user.click(within(dialog).getByRole('button', { name: 'Void sale' }));
    expect(await within(dialog).findByText('Give a reason for voiding this sale')).toBeInTheDocument();
    expect(voidSale).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText('Reason'), 'Customer returned the items');
    await user.click(within(dialog).getByRole('button', { name: 'Void sale' }));

    expect(await screen.findByText('This sale was voided')).toBeInTheDocument();
    expect(dialog).not.toBeInTheDocument();
    expect(voidSale).toHaveBeenCalledWith('s-1', 'Customer returned the items');
    expect(screen.getByText('Reason: Customer returned the items')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Void sale' })).not.toBeInTheDocument();
  });

  it('lets a seller record a part payment on their credit sale, checking the amount and date', async () => {
    const today = todayIn('Africa/Accra');
    const sold = creditSale({ id: 'c-1', saleNumber: 77, soldAt: `${today}T08:00:00Z` });
    const paid = creditSale({ ...sold, amountPaid: 60, balance: 40 });
    vi.mocked(fetchSale).mockResolvedValue(sold);
    vi.mocked(paySale).mockImplementation(async () => {
      vi.mocked(fetchSale).mockResolvedValue(paid);
      return paid;
    });
    renderWithAuth(routes, '/debtors/sales/c-1', seller);
    const user = userEvent.setup();

    expect(await screen.findByText('Abena Kyei')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Debtors' })).toHaveAttribute('href', '/debtors');
    expect(screen.getByText('Balance due')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reverse/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Record payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    const amount = within(dialog).getByLabelText('Amount');
    expect(amount).toHaveValue('60.00');

    await user.clear(amount);
    await user.type(amount, '75');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    expect(await within(dialog).findByText('Can’t be more than what is still owed')).toBeInTheDocument();

    await user.clear(amount);
    await user.type(amount, '20');
    expect(within(dialog).getByText('A part payment: the rest stays outstanding.')).toBeInTheDocument();
    const date = within(dialog).getByLabelText('Date paid');
    await user.clear(date);
    await user.type(date, '2099-01-01');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    expect(await within(dialog).findByText('The payment date can’t be in the future')).toBeInTheDocument();
    expect(paySale).not.toHaveBeenCalled();

    await user.clear(date);
    await user.type(date, today);
    await user.selectOptions(within(dialog).getByLabelText('Paid by'), 'MOBILE_MONEY');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(paySale).toHaveBeenCalledWith('c-1', { amount: '20', paidOn: today, method: 'MOBILE_MONEY', account: 'MOBILE_MONEY', note: undefined });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByText(/40\.00/).length).toBeGreaterThan(0);
  });

  it('lets the admin reverse a payment with a reason, and blocks voiding while payments stand', async () => {
    const sold = creditSale({ id: 'c-2', saleNumber: 78, totalCost: 70, totalProfit: 30 });
    const reversed = creditSale({
      ...sold,
      amountPaid: 0,
      balance: 100,
      paymentStatus: 'OUTSTANDING',
      payments: [
        { ...sold.payments[0]!, reversed: true },
        {
          id: 'pay-2',
          kind: 'REVERSAL',
          amount: -40,
          paidOn: '2026-12-21',
          method: 'CASH',
          note: 'Recorded on the wrong sale',
          reversesPaymentId: 'pay-1',
          reversed: false,
          recordedByName: 'Ama Mensah',
          createdAt: '2026-12-21T09:00:00Z',
        },
      ],
    });
    vi.mocked(fetchSale).mockResolvedValue(sold);
    vi.mocked(reverseSalePayment).mockImplementation(async () => {
      vi.mocked(fetchSale).mockResolvedValue(reversed);
      return reversed;
    });
    renderWithAuth(routes, '/sales/c-2', admin);
    const user = userEvent.setup();

    expect(await screen.findByRole('button', { name: 'Void sale' })).toBeDisabled();
    expect(screen.getByText(/Reverse the payments first, then void/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reverse the payment of/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Reverse this payment?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reverse payment' }));
    expect(await within(dialog).findByText('Give a reason for the reversal')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Reason'), 'Recorded on the wrong sale');
    await user.click(within(dialog).getByRole('button', { name: 'Reverse payment' }));

    expect(reverseSalePayment).toHaveBeenCalledWith('c-2', 'pay-1', 'Recorded on the wrong sale');
    expect(await screen.findByText('Reason: Recorded on the wrong sale')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Void sale' })).toBeEnabled();
  });
});

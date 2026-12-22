import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page, purchase } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { payPurchase } from '../credit/api';
import type { PurchaseListItem } from '../purchases/api';
import { fetchPayables, fetchPayableSummary, fetchSupplierBalances } from './api';
import { PayablesPage } from './PayablesPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchPayables: vi.fn(),
  fetchPayableSummary: vi.fn(),
  fetchSupplierBalances: vi.fn(),
}));
vi.mock('../credit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../credit/api')>()),
  payPurchase: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/payables', element: <PayablesPage /> }];
const auth = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }) });

const invoice: PurchaseListItem = {
  ...purchase({
    id: 'pu-9',
    invoiceNumber: 'INV-1001',
    purchaseDate: '2026-11-28',
    paymentType: 'CREDIT',
    paymentStatus: 'PARTIALLY_PAID',
    totalCost: 12120,
    amountPaid: 6060,
    balance: 6060,
    dueDate: '2026-12-28',
  }),
  items: undefined,
} as never;

describe('PayablesPage', () => {
  beforeEach(() => {
    vi.mocked(fetchPayableSummary).mockResolvedValue({
      from: '2026-12-01',
      to: '2026-12-21',
      totalPayable: 22460,
      overdueAmount: 16400,
      supplierCount: 2,
      openInvoiceCount: 2,
      paid: 6060,
    });
    vi.mocked(fetchSupplierBalances).mockResolvedValue(
      page([
        {
          supplierId: 'su-1',
          name: 'Accra Wholesale Ltd',
          phone: '+233302000100',
          invoiceCount: 1,
          openInvoiceCount: 1,
          totalCost: 12120,
          amountPaid: 6060,
          balance: 6060,
          overdueAmount: 0,
          nextDueDate: '2026-12-28',
          lastPurchaseDate: '2026-11-28',
        },
      ]),
    );
    vi.mocked(fetchPayables).mockResolvedValue(page([invoice]));
    vi.mocked(payPurchase).mockReset();
  });

  it('shows what is owed to suppliers and their invoices', async () => {
    renderWithAuth(routes, '/payables', auth);
    const user = userEvent.setup();

    expect(await screen.findByText(/22,460\.00/)).toBeInTheDocument();
    expect(screen.getByText(/16,400\.00/)).toBeInTheDocument();
    expect(vi.mocked(fetchSupplierBalances).mock.calls[0]![0]).toMatchObject({ status: 'outstanding' });

    await user.click(await screen.findByRole('button', { name: /Accra Wholesale Ltd/ }));
    const invoices = await screen.findByRole('list', { name: 'Invoices of this supplier' });
    expect(within(invoices).getByText('INV-1001')).toBeInTheDocument();
    expect(vi.mocked(fetchPayables).mock.calls.at(-1)![0]).toMatchObject({ supplierId: 'su-1' });
  });

  it('records a payment to the supplier from the invoice list', async () => {
    vi.mocked(payPurchase).mockResolvedValue({ ...purchase(), invoiceNumber: 'INV-1001', paymentStatus: 'PARTIALLY_PAID', balance: 4060 });
    renderWithAuth(routes, '/payables', auth);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'By invoice' }));
    const table = within(await screen.findByRole('table', { name: 'Invoices on credit' }));
    expect(table.getByText('Part paid')).toBeInTheDocument();
    await user.click(table.getByRole('button', { name: 'Actions for invoice INV-1001' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Record payment' }));

    const dialog = await screen.findByRole('dialog', { name: 'Record payment to supplier' });
    const amount = within(dialog).getByLabelText('Amount');
    expect(amount).toHaveValue('6060.00');
    await user.clear(amount);
    await user.type(amount, '2000');
    await user.selectOptions(within(dialog).getByLabelText('Paid by'), 'BANK_TRANSFER');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(payPurchase).toHaveBeenCalledWith('pu-9', expect.objectContaining({ amount: '2000', method: 'BANK_TRANSFER' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

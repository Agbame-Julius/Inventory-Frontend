import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { todayIn } from '../../lib/dates';
import { creditSale, debtorRow, debtorSummary, debtRow, page, salesPerson } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { paySale } from '../credit/api';
import { fetchSalesPersons } from '../staff/api';
import { fetchDebtors, fetchDebts, fetchDebtorSummary } from './api';
import { DebtorsPage } from './DebtorsPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchDebts: vi.fn(),
  fetchDebtors: vi.fn(),
  fetchDebtorSummary: vi.fn(),
}));
vi.mock('../credit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../credit/api')>()),
  paySale: vi.fn(),
}));
vi.mock('../staff/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../staff/api')>()),
  fetchSalesPersons: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/debtors', element: <DebtorsPage /> }];
const admin = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }) });
const seller = makeAuth({
  status: 'authenticated',
  user: makeUser({ id: 's-1', role: 'SALES_PERSON', fullName: 'Kofi Boateng', currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('DebtorsPage', () => {
  beforeEach(() => {
    vi.mocked(fetchDebtorSummary).mockResolvedValue(debtorSummary());
    vi.mocked(fetchDebtors).mockResolvedValue(page([debtorRow()]));
    vi.mocked(fetchDebts).mockResolvedValue(
      page([debtRow(), debtRow({ saleId: 'sale-8', saleNumber: 8, balance: 0, amountPaid: 125, paymentStatus: 'PAID', overdue: false })]),
    );
    vi.mocked(fetchSalesPersons).mockResolvedValue(page([salesPerson()]));
    vi.mocked(paySale).mockReset();
  });

  it('shows the cards and debtors by customer, outstanding by default, with their sales on expanding', async () => {
    renderWithAuth(routes, '/debtors', admin);
    const user = userEvent.setup();

    expect(await screen.findByText('Total outstanding')).toBeInTheDocument();
    expect(await screen.findByText(/830\.70/)).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument(); // debtors
    expect(screen.getByText(/558\.80/)).toBeInTheDocument();
    expect(vi.mocked(fetchDebtors).mock.calls[0]![0]).toMatchObject({ status: 'outstanding' });
    expect(screen.getByRole('button', { name: 'Outstanding', pressed: true })).toBeInTheDocument();

    const abena = await screen.findByRole('button', { name: /Abena Kyei/ });
    expect(abena).toHaveAttribute('aria-expanded', 'false');
    await user.click(abena);
    expect(abena).toHaveAttribute('aria-expanded', 'true');
    const sales = await screen.findByRole('list', { name: 'Credit sales of this customer' });
    expect(within(sales).getByText('Receipt #7')).toBeInTheDocument();
    expect(vi.mocked(fetchDebts).mock.calls.at(-1)![0]).toMatchObject({ customerId: 'cu-1', status: 'outstanding' });
    expect(within(sales).getAllByRole('button', { name: 'Record payment' })).toHaveLength(1); // the paid one has none

    await user.click(screen.getByRole('button', { name: 'Overdue' }));
    expect(vi.mocked(fetchDebtors).mock.calls.at(-1)![0]).toMatchObject({ status: 'overdue' });
  });

  it('records a payment from the list with the balance as the default amount', async () => {
    const today = todayIn('Africa/Accra');
    vi.mocked(fetchDebts).mockResolvedValue(page([debtRow({ soldAt: `${today}T08:00:00Z` })]));
    vi.mocked(paySale).mockResolvedValue(creditSale({ saleNumber: 7, balance: 0, paymentStatus: 'PAID' }));
    renderWithAuth(routes, '/debtors', admin);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'By sale' }));
    const table = within(await screen.findByRole('table', { name: 'Credit sales' }));
    expect(table.getByText('Overdue')).toBeInTheDocument();
    expect(table.getByRole('columnheader', { name: 'Sales person' })).toBeInTheDocument();
    await user.click(table.getByRole('button', { name: 'Actions for receipt #7' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Record payment' }));

    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    expect(within(dialog).getByText('Receipt #7 · Abena Kyei')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Amount')).toHaveValue('100.00');
    await user.click(within(dialog).getByRole('button', { name: 'Record payment' }));

    expect(paySale).toHaveBeenCalledWith('sale-7', expect.objectContaining({ amount: '100.00', paidOn: today, method: 'CASH' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("shows a sales person only their own debts: no sales person filter or column", async () => {
    renderWithAuth(routes, '/debtors', seller);
    const user = userEvent.setup();

    expect(await screen.findByText('Your credit sales that customers still owe. Record a payment when a customer pays.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Sales person')).not.toBeInTheDocument();
    expect(fetchSalesPersons).not.toHaveBeenCalled();
    await user.click(screen.getByRole('tab', { name: 'By sale' }));
    const table = within(await screen.findByRole('table', { name: 'Credit sales' }));
    expect(table.queryByRole('columnheader', { name: 'Sales person' })).not.toBeInTheDocument();
    expect(screen.queryByText(/profit/i)).not.toBeInTheDocument();
    expect(vi.mocked(fetchDebts).mock.calls.at(-1)![0].salesPersonId).toBeUndefined();
  });

  it('searches by customer, phone or receipt and lets the admin narrow to a sales person', async () => {
    renderWithAuth(routes, '/debtors', admin);
    const user = userEvent.setup();
    await screen.findByRole('button', { name: /Abena Kyei/ });

    await user.type(screen.getByLabelText('Search'), '0244');
    await waitFor(() => expect(vi.mocked(fetchDebtors).mock.calls.at(-1)![0]).toMatchObject({ q: '0244' }));
    await user.selectOptions(await screen.findByLabelText('Sales person'), 's-1');
    expect(vi.mocked(fetchDebtors).mock.calls.at(-1)![0]).toMatchObject({ salesPersonId: 's-1' });
    expect(vi.mocked(fetchDebtorSummary).mock.calls.at(-1)![2]).toBe('s-1');
  });
});

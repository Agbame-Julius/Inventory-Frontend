import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import {
  createExpense,
  fetchBalanceSheet,
  fetchDrillDown,
  fetchExpenseCategories,
  fetchExpenseSummary,
  fetchExpenses,
  fetchProfitLoss,
  fetchRatioTrend,
  fetchRatios,
  type BalanceSheet,
  type ProfitAndLoss,
  type RatioReport,
} from './api';
import { BalanceSheetPage } from './BalanceSheetPage';
import { ExpensesPage } from './ExpensesPage';
import { ProfitLossPage } from './ProfitLossPage';
import { RatiosPage } from './RatiosPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchBalanceSheet: vi.fn(),
  fetchDrillDown: vi.fn(),
  fetchProfitLoss: vi.fn(),
  fetchRatios: vi.fn(),
  fetchRatioTrend: vi.fn(),
  fetchExpenses: vi.fn(),
  fetchExpenseSummary: vi.fn(),
  fetchExpenseCategories: vi.fn(),
  createExpense: vi.fn(),
}));

const auth = makeAuth({ status: 'authenticated', user: makeUser({ role: 'TENANT_ADMIN', currencyCode: 'GHS', tenantTimezone: 'Africa/Accra', tenantName: 'Demo Mart' }) });
const routes = (element: JSX.Element, path: string): RouteObject[] => [{ path, element }];

const totals = { currentAssets: 1200, totalAssets: 1700, currentLiabilities: 300, totalLiabilities: 300, totalEquity: 1400, liabilitiesAndEquity: 1700, cashAndBank: 700, receivables: 200, inventory: 300 };
const sheet = (balanced: boolean): BalanceSheet => ({
  businessName: 'Demo Mart',
  currency: 'GHS',
  asAt: '2026-12-22',
  booksStart: '2026-06-25',
  sections: [
    { key: 'currentAssets', side: 'ASSETS', title: 'Current assets', total: 1200, lines: [
      { key: 'cash:CASH', label: 'Cash', amount: 700 },
      { key: 'receivables', label: 'Accounts receivable', amount: 200 },
      { key: 'inventory', label: 'Inventory', amount: 300 },
    ] },
    { key: 'nonCurrentAssets', side: 'ASSETS', title: 'Non-current assets', total: 500, lines: [{ key: 'otherAssets', label: 'Other assets', amount: 500 }] },
    { key: 'currentLiabilities', side: 'LIABILITIES', title: 'Current liabilities', total: 300, lines: [{ key: 'payables', label: 'Accounts payable', amount: 300 }] },
    { key: 'equity', side: 'EQUITY', title: 'Equity', total: 1400, lines: [{ key: 'retainedEarnings', label: 'Retained earnings', amount: 1400 }] },
  ],
  totals,
  balanced,
  difference: balanced ? 0 : 12.5,
  openingBalancesSet: true,
  warnings: balanced ? [] : ['The balance sheet does not balance (difference 12.50). This has been logged for investigation.'],
});

describe('Balance sheet', () => {
  beforeEach(() => {
    vi.mocked(fetchDrillDown).mockResolvedValue({
      key: 'receivables', label: 'Accounts receivable', asAt: '2026-12-22', total: 200, notItemised: 50,
      items: [{ id: 's-1', source: 'SALE', reference: '#204', party: 'Abena Kyei', date: '2026-12-01', dueDate: '2026-12-15', amount: 150, overdue: true }],
    });
  });

  it('shows the statement with a balanced badge and opens what makes up a line', async () => {
    vi.mocked(fetchBalanceSheet).mockResolvedValue(sheet(true));
    renderWithAuth(routes(<BalanceSheetPage />, '/reports/balance-sheet'), '/reports/balance-sheet', auth);
    const user = userEvent.setup();
    expect(await screen.findByText('Balanced')).toBeInTheDocument();
    expect(screen.getAllByText('Total liabilities and equity').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Inventory/ })).toHaveAttribute('href', expect.stringContaining('/inventory?to='));

    await user.click(screen.getByRole('button', { name: /Accounts receivable/ }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('link', { name: '#204' })).toHaveAttribute('href', '/sales/s-1');
    expect(within(dialog).getByText('Overdue')).toBeInTheDocument();
    expect(within(dialog).getByText(/from before the app/)).toBeInTheDocument();
  });

  it('warns clearly when the sheet does not balance', async () => {
    vi.mocked(fetchBalanceSheet).mockResolvedValue(sheet(false));
    renderWithAuth(routes(<BalanceSheetPage />, '/reports/balance-sheet'), '/reports/balance-sheet', auth);
    expect(await screen.findByText(/Out of balance by/)).toBeInTheDocument();
    expect(screen.getByText(/does not balance/)).toBeInTheDocument();
  });

  it('asks for a comparison date and sends it', async () => {
    vi.mocked(fetchBalanceSheet).mockResolvedValue(sheet(true));
    renderWithAuth(routes(<BalanceSheetPage />, '/reports/balance-sheet'), '/reports/balance-sheet', auth);
    const user = userEvent.setup();
    await screen.findByText('Balanced');
    await user.selectOptions(screen.getByLabelText('Compare with'), 'year');
    await waitFor(() => expect(vi.mocked(fetchBalanceSheet).mock.calls.at(-1)?.[1]).toMatch(/^\d{4}-12-31$/));
  });
});

describe('Profit and loss', () => {
  it('lists revenue, costs, expenses and net profit against the previous period', async () => {
    const base: ProfitAndLoss = { from: '2026-12-01', to: '2026-12-22', currency: 'GHS', revenue: 1000, cashSales: 800, creditSales: 200, costOfGoodsSold: 700, grossProfit: 300, expenses: [{ category: 'Rent', amount: 100 }], totalExpenses: 100, inventoryAdjustment: -20, netProfit: 180, grossMargin: 0.3, netMargin: 0.18 };
    vi.mocked(fetchProfitLoss).mockResolvedValue({ ...base, previous: { ...base, from: '2026-11-09', to: '2026-11-30', revenue: 800, netProfit: 0, expenses: [], totalExpenses: 0 } });
    renderWithAuth(routes(<ProfitLossPage />, '/reports/profit-loss'), '/reports/profit-loss', auth);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('rowheader', { name: 'Net profit' })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: 'Rent' })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: 'Credit sales' })).toBeInTheDocument();
    expect(within(table).getByText('+25.0%')).toBeInTheDocument(); // revenue 800 -> 1000
    expect(screen.getByText('30.0% margin')).toBeInTheDocument();
  });
});

describe('Ratios', () => {
  it('shows N/A with its reason, the plain summary, and a trend', async () => {
    const report: RatioReport = {
      from: '2026-12-01', to: '2026-12-22', days: 22, currency: 'GHS',
      summary: ['You are collecting credit sales in about 18 days on average.'],
      groups: [{ key: 'liquidity', title: 'Liquidity', ratios: [
        { key: 'currentRatio', name: 'Current ratio', value: 2.5, unit: 'RATIO', status: 'HEALTHY', previousValue: 2, trend: 'UP', trendGood: true, explanation: 'Can you pay?', formula: 'Current assets ÷ current liabilities' },
        { key: 'cashRatio', name: 'Cash ratio', value: null, unit: 'RATIO', unavailableReason: 'You have no short-term debts', explanation: 'Cash only', formula: 'Cash ÷ current liabilities' },
      ] }],
    };
    vi.mocked(fetchRatios).mockResolvedValue(report);
    vi.mocked(fetchRatioTrend).mockResolvedValue({ key: 'currentRatio', name: 'Current ratio', unit: 'RATIO', points: [{ from: '2026-12-01', to: '2026-12-22', label: 'Dec 2026', value: 2.5 }] });
    renderWithAuth(routes(<RatiosPage />, '/reports/ratios'), '/reports/ratios', auth);
    const user = userEvent.setup();
    expect(await screen.findByText('You are collecting credit sales in about 18 days on average.')).toBeInTheDocument();
    expect(screen.getByText('N/A')).toBeInTheDocument();
    expect(screen.getByText('You have no short-term debts')).toBeInTheDocument();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show as table' }));
    expect(await screen.findByRole('rowheader', { name: 'Dec 2026' })).toBeInTheDocument();
  });
});

describe('Expenses', () => {
  it('records an expense in a new category', async () => {
    vi.mocked(fetchExpenses).mockResolvedValue({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    vi.mocked(fetchExpenseSummary).mockResolvedValue({ total: 0, count: 0, byCategory: [] });
    vi.mocked(fetchExpenseCategories).mockResolvedValue([{ id: 'e1', name: 'Rent' }]);
    vi.mocked(createExpense).mockResolvedValue({ id: 'x', expenseDate: '2026-12-22', categoryId: 'c', categoryName: 'Cleaning', amount: 25, paymentAccount: 'CASH', recordedByName: 'A', createdAt: '', voided: false });
    renderWithAuth(routes(<ExpensesPage />, '/expenses'), '/expenses', auth);
    const user = userEvent.setup();
    await user.click((await screen.findAllByRole('button', { name: /Record expense/ }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Save expense' }));
    expect(within(dialog).getByText('Choose or type a category')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('combobox', { name: /Category/ }), 'Cleaning');
    expect(within(dialog).getByText('New category')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Amount'), '25');
    await user.click(within(dialog).getByRole('button', { name: 'Save expense' }));
    await waitFor(() => expect(createExpense).toHaveBeenCalledWith(expect.objectContaining({ categoryName: 'Cleaning', amount: '25', paymentAccount: 'CASH' })));
  });
});

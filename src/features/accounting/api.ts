import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';
import { saveBlob } from '../products/api';

// ------------------------------------------------------------------ payment accounts

/** Where money is kept. BANK is shown as "Bank/Card". */
export type PaymentAccount = 'CASH' | 'MOBILE_MONEY' | 'BANK' | 'OTHER';

export const PAYMENT_ACCOUNTS: PaymentAccount[] = ['CASH', 'MOBILE_MONEY', 'BANK', 'OTHER'];

export const PAYMENT_ACCOUNT_LABELS: Record<PaymentAccount, string> = {
  CASH: 'Cash',
  MOBILE_MONEY: 'Mobile money',
  BANK: 'Bank/Card',
  OTHER: 'Other',
};

/** The account a payment method's money usually lands in (card and bank transfer: Bank/Card). */
export function accountForMethod(method: string | undefined): PaymentAccount {
  switch (method) {
    case 'MOBILE_MONEY':
      return 'MOBILE_MONEY';
    case 'CARD':
    case 'BANK_TRANSFER':
      return 'BANK';
    case 'OTHER':
      return 'OTHER';
    default:
      return 'CASH';
  }
}

export const accountingKeys = {
  all: ['accounting'] as const,
  opening: ['accounting', 'opening'] as const,
  expenses: (params: object) => ['accounting', 'expenses', params] as const,
  expenseSummary: (params: object) => ['accounting', 'expenses', 'summary', params] as const,
  expenseCategories: ['accounting', 'expense-categories'] as const,
  capital: ['accounting', 'capital'] as const,
  capitalSummary: ['accounting', 'capital', 'summary'] as const,
  loans: ['accounting', 'loans'] as const,
  profitLoss: (from: string, to: string) => ['accounting', 'profit-loss', from, to] as const,
  balanceSheet: (asAt: string, compareTo: string | null) => ['accounting', 'balance-sheet', asAt, compareTo] as const,
  drillDown: (key: string, asAt: string) => ['accounting', 'drill', key, asAt] as const,
  ratios: (from: string, to: string) => ['accounting', 'ratios', from, to] as const,
  trend: (key: string, to: string) => ['accounting', 'trend', key, to] as const,
};

// ------------------------------------------------------------------ opening balances

export interface OpeningBalances {
  configured: boolean;
  version?: number;
  startDate?: string;
  cash: number;
  mobileMoney: number;
  bank: number;
  otherAccount: number;
  receivables: number;
  payables: number;
  otherAssets: number;
  otherLiabilities: number;
  note?: string;
  openingStockValue: number;
  totalAssets: number;
  totalLiabilities: number;
  openingCapital: number;
  firstTransactionDate?: string;
  hasTransactions: boolean;
  hasOpeningStock: boolean;
  debtorsCollected: number;
  creditorsPaid: number;
  recordedByName?: string;
  recordedAt?: string;
}

export interface OpeningBalancesInput {
  startDate: string;
  cash: string;
  mobileMoney: string;
  bank: string;
  otherAccount: string;
  receivables: string;
  payables: string;
  otherAssets: string;
  otherLiabilities: string;
  note?: string;
}

export async function fetchOpeningBalances(): Promise<OpeningBalances> {
  const { data } = await http.get<OpeningBalances>('/v1/accounting/opening-balances');
  return data;
}

export async function saveOpeningBalances(input: OpeningBalancesInput): Promise<OpeningBalances> {
  const { data } = await http.put<OpeningBalances>('/v1/accounting/opening-balances', input);
  return data;
}

// ------------------------------------------------------------------ expenses

export interface Expense {
  id: string;
  expenseDate: string;
  categoryId: string;
  categoryName: string;
  amount: number;
  paymentAccount: PaymentAccount;
  note?: string;
  recordedByName: string;
  createdAt: string;
  voided: boolean;
  voidedAt?: string;
  voidedByName?: string;
  voidReason?: string;
}

export interface ExpenseSummary {
  total: number;
  count: number;
  byCategory: { categoryName: string; total: number; count: number }[];
}

export interface ExpenseParams {
  from?: string;
  to?: string;
  categoryId?: string;
  status: 'active' | 'voided' | 'all';
  page: number;
  size: number;
}

export interface ExpenseInput {
  expenseDate: string;
  categoryName: string;
  amount: string;
  paymentAccount: PaymentAccount;
  note?: string;
}

/** Suggested before the business has expense categories of its own. */
export const DEFAULT_EXPENSE_CATEGORIES = ['Rent', 'Salaries', 'Transport', 'Utilities', 'Marketing', 'Interest', 'Other'];

export async function fetchExpenses(params: ExpenseParams): Promise<PageResponse<Expense>> {
  const { data } = await http.get<PageResponse<Expense>>('/v1/expenses', {
    params: { ...params, from: params.from || undefined, to: params.to || undefined, categoryId: params.categoryId || undefined },
  });
  return data;
}

export async function fetchExpenseSummary(params: Pick<ExpenseParams, 'from' | 'to' | 'categoryId'>): Promise<ExpenseSummary> {
  const { data } = await http.get<ExpenseSummary>('/v1/expenses/summary', {
    params: { from: params.from || undefined, to: params.to || undefined, categoryId: params.categoryId || undefined },
  });
  return data;
}

export async function fetchExpenseCategories(): Promise<{ id: string; name: string }[]> {
  const { data } = await http.get<{ id: string; name: string }[]>('/v1/expense-categories');
  return data;
}

export async function createExpense(input: ExpenseInput): Promise<Expense> {
  const { data } = await http.post<Expense>('/v1/expenses', input);
  return data;
}

export async function voidExpense(id: string, reason: string): Promise<Expense> {
  const { data } = await http.post<Expense>(`/v1/expenses/${id}/void`, { reason });
  return data;
}

// ------------------------------------------------------------------ capital and loans

export type CapitalKind = 'CAPITAL_INTRODUCED' | 'DRAWING' | 'DEBTOR_COLLECTED' | 'CREDITOR_PAID';

export const CAPITAL_KIND_LABELS: Record<CapitalKind, string> = {
  CAPITAL_INTRODUCED: 'Capital introduced',
  DRAWING: 'Owner drawing',
  DEBTOR_COLLECTED: 'Collected from opening debtors',
  CREDITOR_PAID: 'Paid to opening creditors',
};

export interface CapitalEntry {
  id: string;
  kind: CapitalKind;
  entryDate: string;
  amount: number;
  paymentAccount: PaymentAccount;
  note?: string;
  recordedByName: string;
  createdAt: string;
  voided: boolean;
  voidedAt?: string;
  voidReason?: string;
}

export interface CapitalSummary {
  capitalIntroduced: number;
  drawings: number;
  shortTermLoans: number;
  longTermLoans: number;
  openingDebtorsLeft: number;
  openingCreditorsLeft: number;
  openingBalancesSet: boolean;
}

export interface CapitalInput {
  kind: CapitalKind;
  entryDate: string;
  amount: string;
  paymentAccount: PaymentAccount;
  note?: string;
}

export interface LoanRepayment {
  id: string;
  paidOn: string;
  amount: number;
  paymentAccount: PaymentAccount;
  note?: string;
  voided: boolean;
  voidReason?: string;
  createdAt: string;
}

export interface Loan {
  id: string;
  lender: string;
  term: 'SHORT' | 'LONG';
  receivedOn: string;
  principal: number;
  paymentAccount: PaymentAccount;
  dueDate?: string;
  note?: string;
  repaid: number;
  outstanding: number;
  voided: boolean;
  voidedAt?: string;
  voidReason?: string;
  createdAt: string;
  repayments: LoanRepayment[];
}

export interface LoanInput {
  lender: string;
  term: 'SHORT' | 'LONG';
  receivedOn: string;
  principal: string;
  paymentAccount: PaymentAccount;
  dueDate?: string;
  note?: string;
}

export interface RepaymentInput {
  paidOn: string;
  amount: string;
  paymentAccount: PaymentAccount;
  note?: string;
}

export async function fetchCapitalSummary(): Promise<CapitalSummary> {
  const { data } = await http.get<CapitalSummary>('/v1/capital-entries/summary');
  return data;
}

export async function fetchCapitalEntries(): Promise<CapitalEntry[]> {
  const { data } = await http.get<CapitalEntry[]>('/v1/capital-entries');
  return data;
}

export async function createCapitalEntry(input: CapitalInput): Promise<CapitalEntry> {
  const { data } = await http.post<CapitalEntry>('/v1/capital-entries', input);
  return data;
}

export async function voidCapitalEntry(id: string, reason: string): Promise<CapitalEntry> {
  const { data } = await http.post<CapitalEntry>(`/v1/capital-entries/${id}/void`, { reason });
  return data;
}

export async function fetchLoans(): Promise<Loan[]> {
  const { data } = await http.get<Loan[]>('/v1/loans');
  return data;
}

export async function createLoan(input: LoanInput): Promise<Loan> {
  const { data } = await http.post<Loan>('/v1/loans', input);
  return data;
}

export async function voidLoan(id: string, reason: string): Promise<Loan> {
  const { data } = await http.post<Loan>(`/v1/loans/${id}/void`, { reason });
  return data;
}

export async function repayLoan(id: string, input: RepaymentInput): Promise<Loan> {
  const { data } = await http.post<Loan>(`/v1/loans/${id}/repayments`, input);
  return data;
}

export async function voidRepayment(loanId: string, repaymentId: string, reason: string): Promise<Loan> {
  const { data } = await http.post<Loan>(`/v1/loans/${loanId}/repayments/${repaymentId}/void`, { reason });
  return data;
}

// ------------------------------------------------------------------ statements

export interface ProfitAndLoss {
  from: string;
  to: string;
  currency: string;
  revenue: number;
  cashSales: number;
  creditSales: number;
  costOfGoodsSold: number;
  grossProfit: number;
  expenses: { category: string; amount: number }[];
  totalExpenses: number;
  inventoryAdjustment: number;
  netProfit: number;
  /** Fractions (0.25 = 25%); null without revenue. */
  grossMargin: number | null;
  netMargin: number | null;
  previous?: ProfitAndLoss | null;
}

export interface BalanceSheetLine {
  key: string;
  label: string;
  amount: number;
  compareAmount?: number | null;
  note?: string;
}

export interface BalanceSheetSection {
  key: string;
  side: 'ASSETS' | 'LIABILITIES' | 'EQUITY';
  title: string;
  lines: BalanceSheetLine[];
  total: number;
  compareTotal?: number | null;
}

export interface BalanceSheetTotals {
  currentAssets: number;
  totalAssets: number;
  currentLiabilities: number;
  totalLiabilities: number;
  totalEquity: number;
  liabilitiesAndEquity: number;
  cashAndBank: number;
  receivables: number;
  inventory: number;
}

export interface BalanceSheet {
  businessName: string;
  currency: string;
  asAt: string;
  compareTo?: string | null;
  booksStart: string;
  sections: BalanceSheetSection[];
  totals: BalanceSheetTotals;
  compareTotals?: BalanceSheetTotals | null;
  balanced: boolean;
  difference: number;
  openingBalancesSet: boolean;
  warnings: string[];
}

export interface DrillDownItem {
  id?: string;
  source: string;
  reference?: string;
  party?: string;
  date: string;
  dueDate?: string;
  amount: number;
  runningBalance?: number;
  overdue: boolean;
}

export interface DrillDown {
  key: string;
  label: string;
  asAt: string;
  total: number;
  notItemised: number;
  items: DrillDownItem[];
}

export type RatioUnit = 'RATIO' | 'PERCENT' | 'DAYS' | 'TIMES' | 'MONEY';
export type RatioStatus = 'HEALTHY' | 'WATCH' | 'CONCERN';

export interface Ratio {
  key: string;
  name: string;
  value: number | null;
  unit: RatioUnit;
  unavailableReason?: string;
  status?: RatioStatus | null;
  previousValue?: number | null;
  trend?: 'UP' | 'DOWN' | 'FLAT' | null;
  trendGood?: boolean | null;
  explanation: string;
  formula: string;
  thresholds?: string;
}

export interface RatioReport {
  from: string;
  to: string;
  days: number;
  currency: string;
  summary: string[];
  groups: { key: string; title: string; ratios: Ratio[] }[];
}

export interface RatioTrend {
  key: string;
  name: string;
  unit: RatioUnit;
  points: { from: string; to: string; label: string; value: number | null }[];
}

export async function fetchProfitLoss(from: string, to: string): Promise<ProfitAndLoss> {
  const { data } = await http.get<ProfitAndLoss>('/v1/reports/profit-loss', { params: { from, to } });
  return data;
}

export async function downloadProfitLossCsv(from: string, to: string): Promise<void> {
  const { data } = await http.get<Blob>('/v1/reports/profit-loss.csv', { params: { from, to }, responseType: 'blob' });
  saveBlob(data, `profit-and-loss-${from}-to-${to}.csv`);
}

export async function fetchBalanceSheet(asAt: string, compareTo: string | null): Promise<BalanceSheet> {
  const { data } = await http.get<BalanceSheet>('/v1/reports/balance-sheet', {
    params: { asAt, compareTo: compareTo || undefined },
  });
  return data;
}

export async function downloadBalanceSheetCsv(asAt: string, compareTo: string | null): Promise<void> {
  const { data } = await http.get<Blob>('/v1/reports/balance-sheet.csv', {
    params: { asAt, compareTo: compareTo || undefined },
    responseType: 'blob',
  });
  saveBlob(data, `balance-sheet-${asAt}.csv`);
}

export async function fetchDrillDown(key: string, asAt: string): Promise<DrillDown> {
  const { data } = await http.get<DrillDown>(`/v1/reports/balance-sheet/lines/${encodeURIComponent(key)}`, {
    params: { asAt },
  });
  return data;
}

export async function fetchRatios(from: string, to: string): Promise<RatioReport> {
  const { data } = await http.get<RatioReport>('/v1/reports/ratios', { params: { from, to } });
  return data;
}

export async function fetchRatioTrend(key: string, to: string): Promise<RatioTrend> {
  const { data } = await http.get<RatioTrend>(`/v1/reports/ratios/${key}/trend`, { params: { to } });
  return data;
}

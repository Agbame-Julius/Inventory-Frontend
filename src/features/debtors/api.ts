import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';
import type { DebtFilter, PaymentStatus } from '../credit/api';

/** One credit sale on the Debtors page. Never any cost or profit. */
export interface DebtRow {
  saleId: string;
  saleNumber: number;
  soldAt: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items?: string;
  lineCount: number;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  dueDate?: string;
  paymentStatus: PaymentStatus;
  overdue: boolean;
  salesPersonId: string;
  salesPersonName: string;
}

export interface DebtorRow {
  customerId: string;
  name: string;
  phone: string;
  saleCount: number;
  openSaleCount: number;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  overdueAmount: number;
  nextDueDate?: string;
  lastSaleAt: string;
}

export interface DebtorSummary {
  from: string;
  to: string;
  totalOutstanding: number;
  overdueAmount: number;
  debtorCount: number;
  openSaleCount: number;
  collected: number;
}

export interface DebtorFilters {
  status: DebtFilter;
  from?: string;
  to?: string;
  q?: string;
  salesPersonId?: string;
  customerId?: string;
}

export const debtorKeys = {
  all: ['debtors'] as const,
  sales: (filters: DebtorFilters, page: number) => ['debtors', 'sales', filters, page] as const,
  customers: (filters: DebtorFilters, page: number) => ['debtors', 'customers', filters, page] as const,
  summary: (from?: string, to?: string, salesPersonId?: string) => ['debtors', 'summary', from, to, salesPersonId] as const,
};

function params(filters: DebtorFilters, page: number, size: number) {
  return {
    status: filters.status,
    from: filters.from || undefined,
    to: filters.to || undefined,
    q: filters.q?.trim() || undefined,
    salesPersonId: filters.salesPersonId || undefined,
    customerId: filters.customerId || undefined,
    page,
    size,
  };
}

export async function fetchDebts(filters: DebtorFilters, page = 0, size = 20): Promise<PageResponse<DebtRow>> {
  const { data } = await http.get<PageResponse<DebtRow>>('/v1/debtors', { params: params(filters, page, size) });
  return data;
}

export async function fetchDebtors(filters: DebtorFilters, page = 0, size = 20): Promise<PageResponse<DebtorRow>> {
  const { data } = await http.get<PageResponse<DebtorRow>>('/v1/debtors/customers', {
    params: params({ ...filters, customerId: undefined }, page, size),
  });
  return data;
}

export async function fetchDebtorSummary(from?: string, to?: string, salesPersonId?: string): Promise<DebtorSummary> {
  const { data } = await http.get<DebtorSummary>('/v1/debtors/summary', {
    params: { from: from || undefined, to: to || undefined, salesPersonId: salesPersonId || undefined },
  });
  return data;
}

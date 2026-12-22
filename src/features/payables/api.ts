import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';
import type { DebtFilter } from '../credit/api';
import type { PurchaseListItem } from '../purchases/api';

export interface SupplierBalance {
  supplierId: string;
  name: string;
  phone?: string;
  invoiceCount: number;
  openInvoiceCount: number;
  totalCost: number;
  amountPaid: number;
  balance: number;
  overdueAmount: number;
  nextDueDate?: string;
  lastPurchaseDate: string;
}

export interface PayableSummary {
  from: string;
  to: string;
  totalPayable: number;
  overdueAmount: number;
  supplierCount: number;
  openInvoiceCount: number;
  paid: number;
}

export interface SupplierOption {
  id: string;
  name: string;
  phone?: string;
}

export interface PayableFilters {
  status: DebtFilter;
  from?: string;
  to?: string;
  q?: string;
  supplierId?: string;
}

export const payableKeys = {
  all: ['payables'] as const,
  invoices: (filters: PayableFilters, page: number) => ['payables', 'invoices', filters, page] as const,
  suppliers: (filters: PayableFilters, page: number) => ['payables', 'suppliers', filters, page] as const,
  summary: (from?: string, to?: string) => ['payables', 'summary', from, to] as const,
  supplierSearch: (search: string) => ['suppliers', search] as const,
};

function params(filters: PayableFilters, page: number, size: number) {
  return {
    status: filters.status,
    from: filters.from || undefined,
    to: filters.to || undefined,
    q: filters.q?.trim() || undefined,
    supplierId: filters.supplierId || undefined,
    page,
    size,
  };
}

export async function fetchPayables(filters: PayableFilters, page = 0, size = 20): Promise<PageResponse<PurchaseListItem>> {
  const { data } = await http.get<PageResponse<PurchaseListItem>>('/v1/payables', { params: params(filters, page, size) });
  return data;
}

export async function fetchSupplierBalances(
  filters: PayableFilters,
  page = 0,
  size = 20,
): Promise<PageResponse<SupplierBalance>> {
  const { data } = await http.get<PageResponse<SupplierBalance>>('/v1/payables/suppliers', {
    params: params({ ...filters, supplierId: undefined }, page, size),
  });
  return data;
}

export async function fetchPayableSummary(from?: string, to?: string): Promise<PayableSummary> {
  const { data } = await http.get<PayableSummary>('/v1/payables/summary', {
    params: { from: from || undefined, to: to || undefined },
  });
  return data;
}

export async function searchSuppliers(search: string): Promise<SupplierOption[]> {
  const { data } = await http.get<SupplierOption[]>('/v1/suppliers', { params: { search: search.trim() || undefined } });
  return data;
}

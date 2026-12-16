import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';
import type { StockStatus } from '../products/api';

export type PaymentMethod = 'CASH' | 'MOBILE_MONEY' | 'CARD' | 'OTHER';
export type SaleStatus = 'COMPLETED' | 'VOIDED';

export const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'MOBILE_MONEY', 'CARD', 'OTHER'];

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  MOBILE_MONEY: 'Mobile money',
  CARD: 'Card',
  OTHER: 'Other',
};

/** A product as the till sees it: no cost price. */
export interface SellableProduct {
  id: string;
  name: string;
  sku: string;
  categoryName?: string;
  unit: string;
  sellingPrice: number;
  stockQuantity: number;
  stockStatus: StockStatus;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Tenant admin only. */
  unitCost?: number;
  lineCost?: number;
}

export interface Sale {
  id: string;
  saleNumber: number;
  salesPersonId: string;
  salesPersonName: string;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  /** Tenant admin only. */
  totalCost?: number;
  totalProfit?: number;
  lineCount: number;
  notes?: string;
  soldAt: string;
  status: SaleStatus;
  voidedAt?: string;
  voidedByName?: string;
  voidReason?: string;
  items: SaleItem[];
}

export interface SaleListItem {
  id: string;
  saleNumber: number;
  salesPersonId: string;
  salesPersonName: string;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  /** Tenant admin only. */
  totalProfit?: number;
  lineCount: number;
  soldAt: string;
  status: SaleStatus;
}

export interface SalesTotals {
  saleCount: number;
  totalAmount: number;
  totalCost: number;
  totalProfit: number;
  voidedCount: number;
}

export interface SalesSummary {
  from: string;
  to: string;
  timezone: string;
  saleCount: number;
  totalAmount: number;
  averageSale: number;
  voidedCount: number;
  byPaymentMethod: { paymentMethod: PaymentMethod; saleCount: number; totalAmount: number }[];
  byDay: { date: string; saleCount: number; totalAmount: number }[];
  topProducts: { productId: string; productName: string; unit: string; quantity: number; totalAmount: number }[];
}

export interface PeriodTotal {
  from: string;
  to: string;
  saleCount: number;
  totalAmount: number;
}

export interface MyPeriods {
  timezone: string;
  today: PeriodTotal;
  thisWeek: PeriodTotal;
  thisMonth: PeriodTotal;
}

export interface NewSaleInput {
  paymentMethod: PaymentMethod;
  notes?: string;
  /** Generated once per sale, so a retry can never record it twice. */
  clientReference: string;
  items: { productId: string; quantity: string; expectedUnitPrice: number }[];
}

export interface SaleFilters {
  from?: string;
  to?: string;
  salesPersonId?: string;
  productId?: string;
  paymentMethod?: PaymentMethod | '';
  status?: SaleStatus | '';
  search?: string;
}

export const saleKeys = {
  all: ['sales'] as const,
  till: (search: string, page: number) => ['sales', 'till', search, page] as const,
  detail: (id: string) => ['sales', 'detail', id] as const,
  mine: (filters: SaleFilters, page: number) => ['sales', 'mine', filters, page] as const,
  summary: (from: string, to: string) => ['sales', 'summary', from, to] as const,
  periods: ['sales', 'periods'] as const,
  list: (filters: SaleFilters, page: number) => ['sales', 'list', filters, page] as const,
  totals: (filters: SaleFilters) => ['sales', 'totals', filters] as const,
};

function filterParams(filters: SaleFilters) {
  return {
    from: filters.from || undefined,
    to: filters.to || undefined,
    salesPersonId: filters.salesPersonId || undefined,
    productId: filters.productId || undefined,
    paymentMethod: filters.paymentMethod || undefined,
    status: filters.status || undefined,
    search: filters.search?.trim() || undefined,
  };
}

export async function fetchSellableProducts(search: string, page = 0, size = 20): Promise<PageResponse<SellableProduct>> {
  const { data } = await http.get<PageResponse<SellableProduct>>('/v1/sales/products', {
    params: { search: search.trim() || undefined, page, size },
  });
  return data;
}

/** {@code alreadyRecorded} is true when the server had already recorded this sale (same clientReference). */
export async function createSale(input: NewSaleInput): Promise<{ sale: Sale; alreadyRecorded: boolean }> {
  const response = await http.post<Sale>('/v1/sales', input);
  return { sale: response.data, alreadyRecorded: response.status === 200 };
}

export async function fetchSale(id: string): Promise<Sale> {
  const { data } = await http.get<Sale>(`/v1/sales/${id}`);
  return data;
}

export async function fetchMySales(filters: SaleFilters, page: number): Promise<PageResponse<SaleListItem>> {
  const { data } = await http.get<PageResponse<SaleListItem>>('/v1/sales/mine', {
    params: { ...filterParams(filters), page, size: 20 },
  });
  return data;
}

export async function fetchMySummary(from: string, to: string): Promise<SalesSummary> {
  const { data } = await http.get<SalesSummary>('/v1/sales/mine/summary', { params: { from, to } });
  return data;
}

export async function fetchMyPeriods(): Promise<MyPeriods> {
  const { data } = await http.get<MyPeriods>('/v1/sales/mine/periods');
  return data;
}

export async function fetchSales(filters: SaleFilters, page: number): Promise<PageResponse<SaleListItem>> {
  const { data } = await http.get<PageResponse<SaleListItem>>('/v1/sales', {
    params: { ...filterParams(filters), page, size: 20 },
  });
  return data;
}

export async function fetchSalesTotals(filters: SaleFilters): Promise<SalesTotals> {
  const { data } = await http.get<SalesTotals>('/v1/sales/totals', { params: filterParams(filters) });
  return data;
}

export async function voidSale(id: string, reason: string): Promise<Sale> {
  const { data } = await http.post<Sale>(`/v1/sales/${id}/void`, { reason });
  return data;
}

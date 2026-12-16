import { http } from '../../lib/api/http';
import type { PaymentMethod } from '../sales/api';

export type Granularity = 'DAY' | 'WEEK' | 'MONTH';

export interface PeriodTotals {
  from: string;
  to: string;
  saleCount: number;
  revenue: number;
  cost: number;
  profit: number;
  averageSale: number;
  voidedCount: number;
}

export interface TrendPoint {
  periodStart: string;
  saleCount: number;
  revenue: number;
  profit: number;
}

export interface SellerTotal {
  userId: string;
  fullName: string;
  role: 'SALES_PERSON' | 'TENANT_ADMIN';
  active: boolean;
  saleCount: number;
  revenue: number;
  profit: number;
}

export interface ProductPerformance {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  revenue: number;
  profit: number;
  saleCount: number;
}

export interface LowStockItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  stockQuantity: number;
  lowStockThreshold: number;
}

export interface DashboardReport {
  from: string;
  to: string;
  timezone: string;
  granularity: Granularity;
  totals: PeriodTotals;
  previous: PeriodTotals;
  trend: TrendPoint[];
  salesPersons: SellerTotal[];
  paymentMethods: { paymentMethod: PaymentMethod; saleCount: number; revenue: number }[];
  products: {
    topByQuantity: ProductPerformance[];
    topByRevenue: ProductPerformance[];
    lowestByQuantity: ProductPerformance[];
    lowestByRevenue: ProductPerformance[];
  };
  lowStock: { lowCount: number; outCount: number; items: LowStockItem[] };
}

export const reportKeys = {
  dashboard: (from: string, to: string) => ['reports', 'dashboard', from, to] as const,
};

export async function fetchDashboard(from: string, to: string): Promise<DashboardReport> {
  const { data } = await http.get<DashboardReport>('/v1/reports/dashboard', { params: { from, to } });
  return data;
}

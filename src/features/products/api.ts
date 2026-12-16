import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';

export type StockStatus = 'IN_STOCK' | 'LOW' | 'OUT';
/** RESTOCK and RETURN are older entries kept for history; new ones are no longer written. */
export type MovementType =
  | 'OPENING_BALANCE'
  | 'PURCHASE'
  | 'PURCHASE_VOID'
  | 'SALE'
  | 'SALE_VOID'
  | 'ADJUSTMENT'
  | 'RESTOCK'
  | 'RETURN';
export type ProductStatusFilter = 'current' | 'active' | 'inactive' | 'archived' | 'all';
export type StockFilter = 'any' | 'low' | 'out';

export interface Product {
  id: string;
  name: string;
  sku: string;
  categoryId?: string;
  categoryName?: string;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  lowStockThreshold: number;
  /** Stock on hand x cost price. */
  stockValueCost: number;
  /** Stock on hand x selling price. */
  stockValueSelling: number;
  stockStatus: StockStatus;
  active: boolean;
  archived: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
}

/**
 * The edits an admin can make by hand. Products are created, restocked and
 * priced by purchases; stock is corrected with an adjustment on the Stock page.
 */
export interface ProductUpdateInput {
  name: string;
  categoryId?: string;
  unit: string;
  active: boolean;
  version: number;
}

/** Value of the stock on hand (current products). */
export interface ProductSummary {
  productCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalCostValue: number;
  totalSellingValue: number;
  expectedProfit: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  type: MovementType;
  quantityChange: number;
  quantityAfter: number;
  unitCost?: number;
  reason?: string;
  saleId?: string;
  purchaseId?: string;
  invoiceNumber?: string;
  createdByName?: string;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface ProductListParams {
  search: string;
  categoryId: string;
  status: ProductStatusFilter;
  stock: StockFilter;
  page: number;
  size: number;
  sort?: string;
}

export const productKeys = {
  all: ['products'] as const,
  lists: ['products', 'list'] as const,
  list: (params: ProductListParams) => ['products', 'list', params] as const,
  detail: (id: string) => ['products', 'detail', id] as const,
  summary: ['products', 'summary'] as const,
  movements: (id: string, page: number) => ['products', 'movements', id, page] as const,
  ledger: (page: number) => ['products', 'ledger', page] as const,
  categories: ['categories'] as const,
};

export async function fetchProducts(params: ProductListParams): Promise<PageResponse<Product>> {
  const { data } = await http.get<PageResponse<Product>>('/v1/products', {
    params: {
      search: params.search || undefined,
      categoryId: params.categoryId || undefined,
      status: params.status,
      stock: params.stock,
      page: params.page,
      size: params.size,
      sort: params.sort,
    },
  });
  return data;
}

export async function fetchProduct(id: string): Promise<Product> {
  const { data } = await http.get<Product>(`/v1/products/${id}`);
  return data;
}

export async function fetchProductSummary(): Promise<ProductSummary> {
  const { data } = await http.get<ProductSummary>('/v1/products/summary');
  return data;
}

export async function updateProduct(id: string, input: ProductUpdateInput): Promise<Product> {
  const { data } = await http.put<Product>(`/v1/products/${id}`, input);
  return data;
}

export async function archiveProduct(id: string): Promise<Product> {
  const { data } = await http.post<Product>(`/v1/products/${id}/archive`);
  return data;
}

export async function restoreProduct(id: string): Promise<Product> {
  const { data } = await http.post<Product>(`/v1/products/${id}/restore`);
  return data;
}

export interface StockAdjustmentResult {
  productId: string;
  productName: string;
  unit: string;
  quantityChange: number;
  stockQuantity: number;
}

/** A manual correction: signed quantity, reason required (an ADJUSTMENT in the ledger). */
export async function adjustStock(productId: string, quantity: string, reason: string): Promise<StockAdjustmentResult> {
  const { data } = await http.post<StockAdjustmentResult>('/v1/stock/adjustments', { productId, quantity, reason });
  return data;
}

export async function fetchProductMovements(id: string, page: number): Promise<PageResponse<StockMovement>> {
  const { data } = await http.get<PageResponse<StockMovement>>(`/v1/products/${id}/stock-movements`, {
    params: { page, size: 20 },
  });
  return data;
}

export async function fetchLedger(page: number): Promise<PageResponse<StockMovement>> {
  const { data } = await http.get<PageResponse<StockMovement>>('/v1/stock-movements', { params: { page, size: 20 } });
  return data;
}

export async function fetchCategories(): Promise<Category[]> {
  const { data } = await http.get<Category[]>('/v1/categories');
  return data;
}

export async function createCategory(name: string): Promise<Category> {
  const { data } = await http.post<Category>('/v1/categories', { name });
  return data;
}

// ------------------------------------------------------------------ Stock report

/**
 * One product over the report period, rebuilt from the stock ledger:
 * opening + purchased - sold + adjusted = closing.
 */
export interface StockReportRow {
  productId: string;
  productName: string;
  sku: string;
  categoryName?: string;
  unit: string;
  opening: number;
  /** Purchases minus voided purchases. */
  purchased: number;
  /** Sales minus voided sales (stock that went out). */
  sold: number;
  /** Manual adjustments, signed. */
  adjusted: number;
  closing: number;
  currentStock: number;
  lowStockThreshold: number;
  stockStatus: StockStatus;
  active: boolean;
  archived: boolean;
}

export interface StockReport {
  from: string;
  to: string;
  timezone: string;
  rows: PageResponse<StockReportRow>;
}

export type StockReportSort =
  | 'name'
  | 'sku'
  | 'opening'
  | 'purchased'
  | 'sold'
  | 'adjusted'
  | 'closing'
  | 'currentStock';

export interface StockReportParams {
  from: string;
  to: string;
  search: string;
  lowOnly: boolean;
  sort: `${StockReportSort},${'asc' | 'desc'}`;
  page: number;
  size: number;
}

export const stockKeys = {
  all: ['stock'] as const,
  report: (params: StockReportParams) => ['stock', 'report', params] as const,
};

function reportQuery(params: Omit<StockReportParams, 'page' | 'size'>) {
  return {
    from: params.from,
    to: params.to,
    search: params.search || undefined,
    lowOnly: params.lowOnly || undefined,
    sort: params.sort,
  };
}

export async function fetchStockReport(params: StockReportParams): Promise<StockReport> {
  const { data } = await http.get<StockReport>('/v1/stock/report', {
    params: { ...reportQuery(params), page: params.page, size: params.size },
  });
  return data;
}

/** Downloads the report (all matching products, same filters) as a CSV file. */
export async function downloadStockCsv(params: Omit<StockReportParams, 'page' | 'size'>): Promise<void> {
  const { data } = await http.get<Blob>('/v1/stock/report.csv', {
    params: reportQuery(params),
    responseType: 'blob',
    timeout: 120_000,
  });
  saveBlob(data, `stock-${params.from}-to-${params.to}.csv`);
}

/** Offers {@code blob} as a download named {@code filename}. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

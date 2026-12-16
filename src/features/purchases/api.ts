import { http } from '../../lib/api/http';
import type { PageResponse } from '../admin/api';
import { saveBlob } from '../products/api';

export type PurchaseStatus = 'RECORDED' | 'VOIDED';
export type PurchaseStatusFilter = 'all' | 'recorded' | 'voided';

/** One invoice line. For a new product: unit, category and SKU (optional, generated when empty). */
export interface PurchaseLineInput {
  productName: string;
  quantity: string;
  unitCost: string;
  sellingPrice: string;
  lowStockThreshold: string;
  unit?: string;
  categoryId?: string;
  sku?: string;
}

export interface PurchaseInput {
  invoiceNumber: string;
  /** The invoice date, YYYY-MM-DD; defaults to today. */
  purchaseDate?: string;
  supplierName?: string;
  notes?: string;
  lines: PurchaseLineInput[];
}

export interface PurchaseItem {
  id: string;
  lineNo: number;
  productId: string;
  productName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  sellingPrice: number;
  lowStockThreshold: number;
  lineCost: number;
  lineSelling: number;
  /** The line created the product (otherwise it restocked it). */
  createdProduct: boolean;
  /** The prices this line replaced. */
  previousCostPrice?: number;
  previousSellingPrice?: number;
}

export interface Purchase {
  id: string;
  invoiceNumber: string;
  purchaseDate: string;
  supplierName?: string;
  notes?: string;
  lineCount: number;
  totalCost: number;
  totalSelling: number;
  expectedProfit: number;
  status: PurchaseStatus;
  createdByName?: string;
  createdAt: string;
  voidedAt?: string;
  voidedByName?: string;
  voidReason?: string;
  items: PurchaseItem[];
}

export interface PurchaseListItem {
  id: string;
  invoiceNumber: string;
  purchaseDate: string;
  supplierName?: string;
  lineCount: number;
  totalCost: number;
  totalSelling: number;
  expectedProfit: number;
  status: PurchaseStatus;
  createdByName?: string;
  createdAt: string;
}

/** Totals for a period, voided purchases excluded. */
export interface PurchaseSummary {
  from?: string;
  to?: string;
  purchaseCount: number;
  voidedCount: number;
  lineCount: number;
  totalCost: number;
  totalSelling: number;
  expectedProfit: number;
}

export interface PurchaseFilters {
  from?: string;
  to?: string;
  search: string;
  status: PurchaseStatusFilter;
}

export const purchaseKeys = {
  all: ['purchases'] as const,
  list: (filters: PurchaseFilters, page: number) => ['purchases', 'list', filters, page] as const,
  summary: (from?: string, to?: string) => ['purchases', 'summary', from, to] as const,
  detail: (id: string) => ['purchases', 'detail', id] as const,
};

export async function createPurchase(input: PurchaseInput): Promise<Purchase> {
  const { data } = await http.post<Purchase>('/v1/purchases', input);
  return data;
}

export async function fetchPurchases(filters: PurchaseFilters, page: number): Promise<PageResponse<PurchaseListItem>> {
  const { data } = await http.get<PageResponse<PurchaseListItem>>('/v1/purchases', {
    params: {
      from: filters.from,
      to: filters.to,
      search: filters.search || undefined,
      status: filters.status === 'all' ? undefined : filters.status,
      page,
      size: 20,
    },
  });
  return data;
}

export async function fetchPurchaseSummary(from?: string, to?: string): Promise<PurchaseSummary> {
  const { data } = await http.get<PurchaseSummary>('/v1/purchases/summary', { params: { from, to } });
  return data;
}

export async function fetchPurchase(id: string): Promise<Purchase> {
  const { data } = await http.get<Purchase>(`/v1/purchases/${id}`);
  return data;
}

export async function voidPurchase(id: string, reason: string): Promise<Purchase> {
  const { data } = await http.post<Purchase>(`/v1/purchases/${id}/void`, { reason });
  return data;
}

// ------------------------------------------------------------------ Excel import

export interface ImportRowError {
  /** Spreadsheet row (the header is row 1); 0 for the invoice itself. */
  row: number;
  column?: string;
  message: string;
}

export interface ImportRow {
  row: number;
  productName: string;
  quantity: number;
  unitCost: number;
  sellingPrice: number;
  lowStockThreshold: number;
  unit: string;
  category?: string;
  newProduct: boolean;
}

export interface ImportReport {
  imported: boolean;
  totalRows: number;
  validRows: number;
  newProducts: number;
  errors: ImportRowError[];
  newCategories: string[];
  rows: ImportRow[];
  purchase?: Purchase | null;
}

export interface ImportHeader {
  invoiceNumber: string;
  purchaseDate?: string;
  supplierName?: string;
}

/** Checks (dryRun) or records a purchase from an .xlsx file. */
export async function importPurchase(file: File, header: ImportHeader, dryRun: boolean): Promise<ImportReport> {
  const form = new FormData();
  form.append('file', file);
  form.append('invoiceNumber', header.invoiceNumber);
  if (header.purchaseDate) {
    form.append('purchaseDate', header.purchaseDate);
  }
  if (header.supplierName) {
    form.append('supplierName', header.supplierName);
  }
  const { data } = await http.post<ImportReport>('/v1/purchases/import', form, {
    params: { dryRun },
    // Overrides the client's JSON default so axios sends multipart with a boundary
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  return data;
}

export async function downloadImportTemplate(): Promise<void> {
  const { data } = await http.get<Blob>('/v1/purchases/import/template', { responseType: 'blob' });
  saveBlob(data, 'purchase-import-template.xlsx');
}

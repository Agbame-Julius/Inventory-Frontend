import type { PageResponse, TenantDetail, TenantSummary } from '../features/admin/api';
import type { Purchase } from '../features/purchases/api';

export function tenantSummary(overrides: Partial<TenantSummary> = {}): TenantSummary {
  return {
    id: 't-1',
    name: 'Demo Mart',
    contactPersonName: 'Ama Mensah',
    contactPhone: '+233200000001',
    active: true,
    createdAt: '2026-10-16T10:00:00Z',
    userCount: 4,
    adminName: 'Ama Mensah',
    adminPhone: '+233200000001',
    credentialsSmsStatus: 'SENT',
    ...overrides,
  };
}

export function page<T>(content: T[], overrides: Partial<PageResponse<T>> = {}): PageResponse<T> {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...overrides };
}

export function tenantDetail(overrides: Partial<TenantDetail> = {}): TenantDetail {
  return {
    id: 't-1',
    name: 'Demo Mart',
    address: '12 Independence Avenue, Accra',
    contactPersonName: 'Ama Mensah',
    contactPhone: '+233200000001',
    contactEmail: 'contact@demomart.test',
    timezone: 'Africa/Accra',
    currencyCode: 'GHS',
    active: true,
    createdAt: '2026-10-16T10:00:00Z',
    userCount: 4,
    activeUserCount: 3,
    admin: {
      id: 'u-1',
      fullName: 'Ama Mensah',
      phone: '+233200000001',
      email: 'admin@demomart.test',
      active: true,
      mustChangePassword: true,
      lastSms: { status: 'SENT', purpose: 'ACCOUNT_CREDENTIALS', attempts: 1, createdAt: '2026-12-15T10:00:00Z' },
    },
    ...overrides,
  };
}

import type { Product } from '../features/products/api';
import type { SalesPerson } from '../features/staff/api';

export function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-1',
    name: 'Cola Soda 500ml',
    sku: 'BEV-001',
    categoryId: 'c-1',
    categoryName: 'Beverages',
    unit: 'pcs',
    costPrice: 4.5,
    sellingPrice: 7,
    stockQuantity: 12,
    lowStockThreshold: 5,
    stockValueCost: 54,
    stockValueSelling: 84,
    stockStatus: 'IN_STOCK',
    active: true,
    archived: false,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    version: 3,
    ...overrides,
  };
}

export function salesPerson(overrides: Partial<SalesPerson> = {}): SalesPerson {
  return {
    id: 's-1',
    fullName: 'Kofi Boateng',
    phone: '+233200000002',
    email: 'kofi@demomart.test',
    active: true,
    mustChangePassword: false,
    createdAt: '2026-12-01T10:00:00Z',
    lastSmsStatus: 'SENT',
    ...overrides,
  };
}

export function purchase(overrides: Partial<Purchase> = {}): Purchase {
  return {
    id: 'pu-1',
    invoiceNumber: 'INV-77',
    purchaseDate: '2026-12-16',
    supplierName: 'Accra Wholesale Ltd',
    lineCount: 2,
    totalCost: 198,
    totalSelling: 318,
    expectedProfit: 120,
    status: 'RECORDED',
    createdByName: 'Ama Mensah',
    createdAt: '2026-12-16T10:00:00Z',
    items: [
      {
        id: 'pi-1',
        lineNo: 1,
        productId: 'p-9',
        productName: 'Pineapple Juice',
        unit: 'pcs',
        quantity: 24,
        unitCost: 6,
        sellingPrice: 9.5,
        lowStockThreshold: 6,
        lineCost: 144,
        lineSelling: 228,
        createdProduct: true,
      },
      {
        id: 'pi-2',
        lineNo: 2,
        productId: 'p-1',
        productName: 'Cola Soda 500ml',
        unit: 'pcs',
        quantity: 12,
        unitCost: 4.5,
        sellingPrice: 7.5,
        lowStockThreshold: 5,
        lineCost: 54,
        lineSelling: 90,
        createdProduct: false,
        previousCostPrice: 4.5,
        previousSellingPrice: 7,
      },
    ],
    ...overrides,
  };
}

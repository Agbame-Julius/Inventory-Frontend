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
    paymentType: 'PAID',
    paymentStatus: 'PAID',
    amountPaid: 198,
    balance: 0,
    overdue: false,
    payments: [],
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

import type { Sale, SaleListItem } from '../features/sales/api';
import type { DebtRow, DebtorRow, DebtorSummary } from '../features/debtors/api';

export function sale(overrides: Partial<Sale> = {}): Sale {
  return {
    id: 'sale-1',
    saleNumber: 42,
    salesPersonId: 's-1',
    salesPersonName: 'Kofi Boateng',
    paymentMethod: 'CASH',
    totalAmount: 14,
    lineCount: 1,
    soldAt: '2026-12-15T10:30:00Z',
    status: 'COMPLETED',
    amountPaid: 14,
    balance: 0,
    paymentStatus: 'PAID',
    overdue: false,
    payments: [],
    items: [
      {
        productId: 'p-1',
        productName: 'Cola Soda 500ml',
        sku: 'BEV-001',
        unit: 'pcs',
        quantity: 2,
        unitPrice: 7,
        lineTotal: 14,
      },
    ],
    ...overrides,
  };
}

/** A credit sale of 100.00 with 40.00 paid. */
export function creditSale(overrides: Partial<Sale> = {}): Sale {
  return sale({
    paymentMethod: 'CREDIT',
    totalAmount: 100,
    amountPaid: 40,
    balance: 60,
    paymentStatus: 'PARTIALLY_PAID',
    customer: { id: 'cu-1', name: 'Abena Kyei', phone: '+233244000101' },
    dueDate: '2026-12-29',
    payments: [
      {
        id: 'pay-1',
        kind: 'PAYMENT',
        amount: 40,
        paidOn: '2026-12-16',
        method: 'CASH',
        reversed: false,
        recordedByName: 'Kofi Boateng',
        createdAt: '2026-12-16T12:00:00Z',
      },
    ],
    ...overrides,
  });
}

export function saleListItem(overrides: Partial<SaleListItem> = {}): SaleListItem {
  return {
    id: 'sale-1',
    saleNumber: 42,
    salesPersonId: 's-1',
    salesPersonName: 'Kofi Boateng',
    paymentMethod: 'CASH',
    totalAmount: 14,
    lineCount: 1,
    soldAt: '2026-12-15T10:30:00Z',
    status: 'COMPLETED',
    amountPaid: 14,
    balance: 0,
    paymentStatus: 'PAID',
    overdue: false,
    ...overrides,
  };
}

export function debtRow(overrides: Partial<DebtRow> = {}): DebtRow {
  return {
    saleId: 'sale-7',
    saleNumber: 7,
    soldAt: '2026-12-10T09:00:00Z',
    customerId: 'cu-1',
    customerName: 'Abena Kyei',
    customerPhone: '+233244000101',
    items: 'Jasmine Rice 5kg Bag × 1',
    lineCount: 1,
    totalAmount: 125,
    amountPaid: 25,
    balance: 100,
    dueDate: '2026-12-20',
    paymentStatus: 'PARTIALLY_PAID',
    overdue: true,
    salesPersonId: 's-1',
    salesPersonName: 'Kofi Boateng',
    ...overrides,
  };
}

export function debtorRow(overrides: Partial<DebtorRow> = {}): DebtorRow {
  return {
    customerId: 'cu-1',
    name: 'Abena Kyei',
    phone: '+233244000101',
    saleCount: 3,
    openSaleCount: 2,
    totalAmount: 300,
    amountPaid: 120,
    balance: 180,
    overdueAmount: 100,
    nextDueDate: '2026-12-20',
    lastSaleAt: '2026-12-15T10:00:00Z',
    ...overrides,
  };
}

export function debtorSummary(overrides: Partial<DebtorSummary> = {}): DebtorSummary {
  return {
    from: '2026-12-01',
    to: '2026-12-21',
    totalOutstanding: 830.7,
    overdueAmount: 558.8,
    debtorCount: 3,
    openSaleCount: 16,
    collected: 147.6,
    ...overrides,
  };
}

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { downloadInventoryCsv, fetchLedger, fetchInventoryReport, type InventoryReportRow } from '../products/api';
import { InventoryPage } from './InventoryPage';

vi.mock('../products/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../products/api')>()),
  fetchInventoryReport: vi.fn(),
  fetchLedger: vi.fn(),
  downloadInventoryCsv: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/inventory', element: <InventoryPage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

const row = (overrides: Partial<InventoryReportRow> = {}): InventoryReportRow => ({
  productId: 'p-1',
  productName: 'Cola Soda 500ml',
  sku: 'BEV-001',
  categoryName: 'Beverages',
  unit: 'pcs',
  opening: 233,
  purchased: 48,
  sold: 104,
  adjusted: -2,
  closing: 175,
  currentStock: 175,
  lowStockThreshold: 24,
  stockStatus: 'IN_STOCK',
  active: true,
  archived: false,
  ...overrides,
});

describe('InventoryPage', () => {
  beforeEach(() => {
    vi.mocked(fetchInventoryReport).mockImplementation(async (params) => ({
      from: params.from,
      to: params.to,
      timezone: 'Africa/Accra',
      rows: page([row(), row({ productId: 'p-2', productName: 'Body Lotion 400ml', sku: 'PRC-002', opening: 3, purchased: 0, sold: 3, adjusted: 0, closing: 0, currentStock: 0, stockStatus: 'OUT' })]),
    }));
    vi.mocked(fetchLedger).mockResolvedValue(page([]));
    vi.mocked(downloadInventoryCsv).mockResolvedValue();
  });

  function table() {
    return within(screen.getByRole('table', { name: 'Inventory report' }));
  }

  it('shows opening, purchased, sold, adjustments and closing for this month', async () => {
    renderWithAuth(routes, '/inventory', auth);

    await screen.findByRole('table', { name: 'Inventory report' });
    const cola = table().getByRole('link', { name: /Cola Soda 500ml/ }).closest('tr')!;
    const cells = within(cola).getAllByRole('cell').map((cell) => cell.textContent);
    expect(cells.slice(1, 6)).toEqual(['233', '+48', '104', '−2', '175 pcs']);
    expect(table().getByText('Out of stock')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inventory' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Period: This month' })).toBeInTheDocument();
    const params = vi.mocked(fetchInventoryReport).mock.calls[0]![0];
    expect(params.from).toMatch(/-01$/);
    expect(params).toMatchObject({ lowOnly: false, sort: 'name,asc' });
  });

  it('filters low stock, sorts, and exports the same view as CSV', async () => {
    renderWithAuth(routes, '/inventory?low=1', auth);
    const user = userEvent.setup();

    await screen.findByRole('table', { name: 'Inventory report' });
    expect(screen.getByLabelText('Show low stock only')).toBeChecked();
    expect(vi.mocked(fetchInventoryReport).mock.calls[0]![0]).toMatchObject({ lowOnly: true });

    await user.click(table().getByRole('button', { name: /^Sold/ }));
    expect(vi.mocked(fetchInventoryReport).mock.calls.at(-1)![0]).toMatchObject({ sort: 'sold,desc' });

    await user.click(screen.getByRole('button', { name: 'Period: This month' }));
    await user.click(await screen.findByRole('button', { name: 'Today' }));
    const today = vi.mocked(fetchInventoryReport).mock.calls.at(-1)![0];
    expect(today.from).toBe(today.to);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(downloadInventoryCsv).toHaveBeenCalledWith(expect.objectContaining({ from: today.from, lowOnly: true, sort: 'sold,desc' }));
  });

  it('opens the adjustment dialog from a row\'s actions', async () => {
    renderWithAuth(routes, '/inventory', auth);
    const user = userEvent.setup();
    await screen.findByRole('table', { name: 'Inventory report' });
    await user.click(table().getByRole('button', { name: 'Actions for Cola Soda 500ml' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Adjust stock' }));
    expect(screen.getByRole('dialog', { name: 'Adjust stock: Cola Soda 500ml' })).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByText('175 pcs', { selector: 'span' })).toBeInTheDocument();
  });
});

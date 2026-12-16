import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { page } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { downloadStockCsv, fetchLedger, fetchStockReport, type StockReportRow } from './api';
import { StockPage } from './StockPage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchStockReport: vi.fn(),
  fetchLedger: vi.fn(),
  downloadStockCsv: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/stock', element: <StockPage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

const row = (overrides: Partial<StockReportRow> = {}): StockReportRow => ({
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

describe('StockPage', () => {
  beforeEach(() => {
    vi.mocked(fetchStockReport).mockImplementation(async (params) => ({
      from: params.from,
      to: params.to,
      timezone: 'Africa/Accra',
      rows: page([row(), row({ productId: 'p-2', productName: 'Body Lotion 400ml', sku: 'PRC-002', opening: 3, purchased: 0, sold: 3, adjusted: 0, closing: 0, currentStock: 0, stockStatus: 'OUT' })]),
    }));
    vi.mocked(fetchLedger).mockResolvedValue(page([]));
    vi.mocked(downloadStockCsv).mockResolvedValue();
  });

  it('shows opening, purchased, sold, adjustments and closing for this month', async () => {
    renderWithAuth(routes, '/stock', auth);

    const cola = (await screen.findByRole('link', { name: 'Cola Soda 500ml' })).closest('tr')!;
    const cells = within(cola).getAllByRole('cell').map((cell) => cell.textContent);
    expect(cells.slice(1, 6)).toEqual(['233', '+48', '104', '−2', '175 pcs']);
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'This month', pressed: true })).toBeInTheDocument();
    const params = vi.mocked(fetchStockReport).mock.calls[0]![0];
    expect(params.from).toMatch(/-01$/);
    expect(params).toMatchObject({ lowOnly: false, sort: 'name,asc' });
  });

  it('filters low stock, sorts, and exports the same view as CSV', async () => {
    renderWithAuth(routes, '/stock?low=1', auth);
    const user = userEvent.setup();

    await screen.findByRole('link', { name: 'Cola Soda 500ml' });
    expect(screen.getByLabelText('Show low stock only')).toBeChecked();
    expect(vi.mocked(fetchStockReport).mock.calls[0]![0]).toMatchObject({ lowOnly: true });

    await user.click(screen.getByRole('button', { name: /^Sold/ }));
    expect(vi.mocked(fetchStockReport).mock.calls.at(-1)![0]).toMatchObject({ sort: 'sold,desc' });

    await user.click(screen.getByRole('button', { name: 'Today' }));
    const today = vi.mocked(fetchStockReport).mock.calls.at(-1)![0];
    expect(today.from).toBe(today.to);

    await user.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(downloadStockCsv).toHaveBeenCalledWith(expect.objectContaining({ from: today.from, lowOnly: true, sort: 'sold,desc' }));
  });

  it('opens the adjustment dialog for a product', async () => {
    renderWithAuth(routes, '/stock', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Adjust stock of Cola Soda 500ml' }));
    expect(screen.getByRole('dialog', { name: 'Adjust stock: Cola Soda 500ml' })).toBeInTheDocument();
    expect(screen.getByText('175 pcs', { selector: 'span' })).toBeInTheDocument();
  });
});

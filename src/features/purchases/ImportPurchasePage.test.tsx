import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { purchase } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { importPurchase, type ImportReport } from './api';
import { ImportPurchasePage } from './ImportPurchasePage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  importPurchase: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/purchases/import', element: <ImportPurchasePage /> },
  { path: '/purchases/:purchaseId', element: <p>purchase page</p> },
];
const auth = makeAuth({ status: 'authenticated', user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }) });
const xlsx = () => new File(['x'], 'invoice.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

const checked: ImportReport = {
  imported: false,
  totalRows: 2,
  validRows: 2,
  newProducts: 1,
  errors: [],
  newCategories: ['Frozen'],
  rows: [
    { row: 2, productName: 'Cola Soda 500ml', quantity: 10, unitCost: 5.2, sellingPrice: 8, lowStockThreshold: 24, unit: 'pcs', newProduct: false },
    { row: 3, productName: 'Fish', quantity: 12.5, unitCost: 30, sellingPrice: 45.5, lowStockThreshold: 2, unit: 'kg', category: 'Frozen', newProduct: true },
  ],
};

describe('ImportPurchasePage', () => {
  beforeEach(() => {
    vi.mocked(importPurchase).mockReset();
  });

  it('checks the file with the invoice details, then saves the purchase', async () => {
    vi.mocked(importPurchase)
      .mockResolvedValueOnce(checked)
      .mockResolvedValueOnce({ ...checked, imported: true, purchase: purchase() });
    const { router } = renderWithAuth(routes, '/purchases/import', auth);
    const user = userEvent.setup();

    await user.upload(screen.getByLabelText('Excel file'), xlsx());
    expect(screen.getByText('Enter the invoice number to check the file.')).toBeInTheDocument();
    expect(importPurchase).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Invoice number'), 'INV-90');
    await user.click(screen.getByRole('button', { name: 'Check the file' }));

    expect(await screen.findByText('New categories will be created: Frozen')).toBeInTheDocument();
    expect(screen.getByText('Restock')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(vi.mocked(importPurchase).mock.calls[0]![1]).toMatchObject({ invoiceNumber: 'INV-90' });
    expect(vi.mocked(importPurchase).mock.calls[0]![2]).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Save purchase' }));
    await screen.findByText('purchase page');
    expect(router.state.location.pathname).toBe('/purchases/pu-1');
    expect(vi.mocked(importPurchase).mock.calls[1]![2]).toBe(false);
  });

  it('lists the problems by row and saves nothing', async () => {
    vi.mocked(importPurchase).mockResolvedValue({
      ...checked,
      validRows: 1,
      errors: [
        { row: 0, column: 'Invoice number', message: 'Invoice INV-1 has already been entered' },
        { row: 3, column: 'Quantity', message: 'Use a whole number for pcs' },
      ],
    });
    renderWithAuth(routes, '/purchases/import', auth);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Invoice number'), 'INV-1');
    await user.upload(screen.getByLabelText('Excel file'), xlsx());

    expect(await screen.findByText('2 problems to fix')).toBeInTheDocument();
    expect(screen.getByText('Invoice')).toBeInTheDocument();
    expect(screen.getByText('Use a whole number for pcs')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save purchase' })).not.toBeInTheDocument();
  });
});

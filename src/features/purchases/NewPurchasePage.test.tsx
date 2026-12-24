import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { page, product, purchase } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { fetchCategories, fetchProducts } from '../products/api';
import { createPurchase } from './api';
import { NewPurchasePage } from './NewPurchasePage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  createPurchase: vi.fn(),
}));
vi.mock('../payables/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../payables/api')>()),
  searchSuppliers: vi.fn().mockResolvedValue([{ id: 'su-1', name: 'Accra Wholesale Ltd' }]),
}));
vi.mock('../products/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../products/api')>()),
  fetchProducts: vi.fn(),
  fetchCategories: vi.fn(),
}));

const routes: RouteObject[] = [
  { path: '/purchases/new', element: <NewPurchasePage /> },
  { path: '/purchases/:purchaseId', element: <p>purchase page</p> },
];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

describe('NewPurchasePage', () => {
  beforeEach(() => {
    vi.mocked(createPurchase).mockReset();
    vi.mocked(fetchCategories).mockResolvedValue([{ id: 'c-1', name: 'Beverages' }]);
    vi.mocked(fetchProducts).mockImplementation(async (params) =>
      params.search.toLowerCase().includes('cola') ? page([product()]) : page([]),
    );
  });

  it('records a new product and a restock of an existing one, with live totals', async () => {
    vi.mocked(createPurchase).mockResolvedValue(purchase());
    const { router } = renderWithAuth(routes, '/purchases/new', auth);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Invoice number'), 'INV-77');
    // Line 1: a name that matches nothing is a new product, with unit, category and SKU
    await user.type(screen.getByLabelText('Product name'), 'Pineapple Juice');
    const first = screen.getByRole('listitem', { name: 'Line 1' });
    expect(await within(first).findByText('New product')).toBeInTheDocument();
    // The category is a searchable list; typing a name that exists in another case picks that one
    const category = within(first).getByRole('combobox', { name: /Category/ });
    await user.type(category, 'bever');
    await user.click(await within(first).findByRole('option', { name: 'Beverages' }));
    expect(category).toHaveValue('Beverages');
    expect(within(first).queryByText('New category')).not.toBeInTheDocument();
    await user.type(within(first).getByLabelText('Quantity (pcs)'), '24');
    await user.type(within(first).getByLabelText('Cost price'), '6');
    await user.type(within(first).getByLabelText('Selling price'), '9.50');
    await user.type(within(first).getByLabelText('Low-stock level'), '6');

    // Line 2: picking an existing product copies its current prices, which can be changed
    await user.click(screen.getByRole('button', { name: 'Add product' }));
    const second = screen.getByRole('listitem', { name: 'Line 2' });
    await user.type(within(second).getByLabelText('Product name'), 'cola');
    await user.click(await within(second).findByRole('button', { name: /Cola Soda 500ml/ }));
    expect(await within(second).findByText('Existing product · restock')).toBeInTheDocument();
    expect(within(second).getByLabelText('Cost price')).toHaveValue('4.50');
    expect(within(second).queryByLabelText('Unit')).not.toBeInTheDocument();
    // An existing product starts in its own category; a name that doesn't exist will be created
    const secondCategory = within(second).getByRole('combobox', { name: /Category/ });
    expect(secondCategory).toHaveValue('Beverages');
    await user.clear(secondCategory);
    await user.type(secondCategory, 'Soft   drinks');
    expect(within(second).getByRole('option', { name: "Create 'Soft drinks'" })).toBeInTheDocument();
    expect(within(second).getByText('New category')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await user.type(within(second).getByLabelText('Quantity (pcs)'), '12');
    await user.clear(within(second).getByLabelText('Selling price'));
    await user.type(within(second).getByLabelText('Selling price'), '7.50');

    const totals = screen.getByRole('heading', { name: 'Totals' }).closest('section')!;
    expect(within(totals).getByText(/198\.00/)).toBeInTheDocument(); // 24 x 6 + 12 x 4.50
    expect(within(totals).getByText(/318\.00/)).toBeInTheDocument(); // 24 x 9.50 + 12 x 7.50

    await user.click(screen.getByRole('button', { name: 'Save purchase' }));

    await screen.findByText('purchase page');
    expect(router.state.location.pathname).toBe('/purchases/pu-1');
    const input = vi.mocked(createPurchase).mock.calls[0]![0];
    expect(input).toMatchObject({
      invoiceNumber: 'INV-77',
      purchaseDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      paymentType: 'PAID',
    });
    expect(input.amountPaidNow).toBeUndefined();
    expect(input.lines[0]).toEqual({
      productName: 'Pineapple Juice',
      quantity: '24',
      unitCost: '6',
      sellingPrice: '9.50',
      lowStockThreshold: '6',
      unit: 'pcs',
      categoryName: 'Beverages',
      sku: undefined,
    });
    expect(input.lines[1]).toEqual({
      productName: 'Cola Soda 500ml',
      quantity: '12',
      unitCost: '4.50',
      sellingPrice: '7.50',
      lowStockThreshold: '5',
      categoryName: 'Soft drinks',
    });
  });

  it('catches duplicate products and bad quantities before sending', async () => {
    renderWithAuth(routes, '/purchases/new', auth);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Invoice number'), 'INV-78');
    await user.type(screen.getByLabelText('Product name'), 'Sugar');
    await user.click(screen.getByRole('button', { name: 'Add product' }));
    const second = screen.getByRole('listitem', { name: 'Line 2' });
    await user.type(within(second).getByLabelText('Product name'), '  sugar ');
    await user.type(within(second).getByLabelText('Quantity (pcs)'), '1.5');
    await user.click(screen.getByRole('button', { name: 'Save purchase' }));

    expect(await within(second).findByText('This product is already on line 1')).toBeInTheDocument();
    expect(within(second).getByText('Use a whole number for pcs, more than 0')).toBeInTheDocument();
    expect(createPurchase).not.toHaveBeenCalled();
  });

  it('shows a duplicate invoice number next to the field', async () => {
    vi.mocked(createPurchase).mockRejectedValue(
      new ApiError(409, 'Invoice INV-1 has already been entered', 'DUPLICATE_INVOICE', {
        invoiceNumber: 'Invoice INV-1 has already been entered',
      }),
    );
    renderWithAuth(routes, '/purchases/new?product=Tomato%20Paste', auth);
    const user = userEvent.setup();

    expect(screen.getByLabelText('Product name')).toHaveValue('Tomato Paste');
    await user.type(screen.getByLabelText('Invoice number'), 'INV-1');
    const line = screen.getByRole('listitem', { name: 'Line 1' });
    await user.type(within(line).getByLabelText('Quantity (pcs)'), '10');
    await user.type(within(line).getByLabelText('Cost price'), '2');
    await user.type(within(line).getByLabelText('Selling price'), '3');
    await user.type(within(line).getByLabelText('Low-stock level'), '0');
    await user.click(screen.getByRole('button', { name: 'Save purchase' }));

    expect(await screen.findByText('Invoice INV-1 has already been entered')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('records a purchase on credit with an amount paid now and a due date, and needs the supplier', async () => {
    vi.mocked(createPurchase).mockResolvedValue(purchase());
    renderWithAuth(routes, '/purchases/new', auth);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText('Invoice number'), 'INV-90');
    const line = screen.getByRole('listitem', { name: 'Line 1' });
    await user.type(within(line).getByLabelText('Product name'), 'Rice 25kg');
    await user.type(within(line).getByLabelText('Quantity (pcs)'), '10');
    await user.type(within(line).getByLabelText('Cost price'), '100');
    await user.type(within(line).getByLabelText('Selling price'), '130');
    await user.type(within(line).getByLabelText('Low-stock level'), '2');

    await user.click(screen.getByLabelText(/On credit/));
    await user.type(screen.getByLabelText('Amount paid now (optional)'), '1500');
    await user.click(screen.getByRole('button', { name: 'Save purchase' }));
    expect(await screen.findByText('Enter the supplier: a purchase on credit must name who is owed')).toBeInTheDocument();
    expect(screen.getByText("Can't be more than the purchase total (1000.00)")).toBeInTheDocument();
    expect(createPurchase).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Supplier'), 'Accra Wholesale Ltd');
    await user.clear(screen.getByLabelText('Amount paid now (optional)'));
    await user.type(screen.getByLabelText('Amount paid now (optional)'), '400');
    await user.selectOptions(screen.getByLabelText('Paid now by'), 'BANK_TRANSFER');
    expect(screen.getByText(/The supplier will be owed/)).toHaveTextContent('600.00');
    await user.type(screen.getByLabelText('Due date (optional)'), '2099-01-31');
    await user.click(screen.getByRole('button', { name: 'Save purchase' }));

    await screen.findByText('purchase page');
    expect(vi.mocked(createPurchase).mock.calls[0]![0]).toMatchObject({
      supplierName: 'Accra Wholesale Ltd',
      paymentType: 'CREDIT',
      amountPaidNow: '400',
      paidNowMethod: 'BANK_TRANSFER',
      dueDate: '2099-01-31',
    });
  });
});

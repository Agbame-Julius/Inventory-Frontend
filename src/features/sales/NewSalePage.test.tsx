import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { ApiError } from '../../lib/api/http';
import { page, sale } from '../../test/fixtures';
import { makeAuth, makeUser, renderWithAuth } from '../../test/renderWithAuth';
import { lookupCustomer } from '../credit/api';
import { createSale, fetchSellableProducts, type Sale, type SellableProduct } from './api';
import { NewSalePage } from './NewSalePage';

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  fetchSellableProducts: vi.fn(),
  createSale: vi.fn(),
}));
vi.mock('../credit/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../credit/api')>()),
  lookupCustomer: vi.fn(),
}));

const routes: RouteObject[] = [{ path: '/sell', element: <NewSalePage /> }];
const auth = makeAuth({
  status: 'authenticated',
  user: makeUser({ role: 'SALES_PERSON', fullName: 'Kofi Boateng', currencyCode: 'GHS', tenantTimezone: 'Africa/Accra' }),
});

const cola: SellableProduct = { id: 'p-1', name: 'Cola 500ml', sku: 'BEV-00001', unit: 'pcs', sellingPrice: 8, stockQuantity: 5, stockStatus: 'IN_STOCK' };
const sugar: SellableProduct = { id: 'p-2', name: 'Sugar (loose)', sku: 'GRC-00002', unit: 'kg', sellingPrice: 15, stockQuantity: 20, stockStatus: 'IN_STOCK' };
const salt: SellableProduct = { id: 'p-3', name: 'Salt 500g', sku: 'GRC-00003', unit: 'pcs', sellingPrice: 3, stockQuantity: 0, stockStatus: 'OUT' };

const recorded: Sale = sale({
  id: 's-1',
  saleNumber: 246,
  salesPersonId: 'u-1',
  salesPersonName: 'Kofi Boateng',
  paymentMethod: 'MOBILE_MONEY',
  totalAmount: 34.75,
  lineCount: 2,
  soldAt: '2026-12-15T10:00:00Z',
  status: 'COMPLETED',
  items: [
    { productId: 'p-1', productName: 'Cola 500ml', sku: 'BEV-00001', unit: 'pcs', quantity: 2, unitPrice: 8, lineTotal: 16 },
    { productId: 'p-2', productName: 'Sugar (loose)', sku: 'GRC-00002', unit: 'kg', quantity: 1.25, unitPrice: 15, lineTotal: 18.75 },
  ],
});

function cart() {
  return within(screen.getByRole('list', { name: 'Items in this sale' }));
}

describe('NewSalePage', () => {
  beforeEach(() => {
    vi.mocked(fetchSellableProducts).mockReset();
    vi.mocked(fetchSellableProducts).mockResolvedValue(page([cola, sugar, salt]));
    vi.mocked(createSale).mockReset();
  });

  it('rings up a sale at the shown prices and shows the receipt', async () => {
    vi.mocked(createSale).mockResolvedValue({ sale: recorded, alreadyRecorded: false });
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'Add Sugar (loose)' }));
    expect(screen.getByRole('button', { name: 'Add Salt 500g' })).toBeDisabled();

    const sugarQty = screen.getByLabelText('Quantity of Sugar (loose)');
    await user.clear(sugarQty);
    await user.type(sugarQty, '1.25');
    await user.click(screen.getByLabelText('Mobile money'));
    expect(screen.getByLabelText('Sale total')).toHaveTextContent('34.75');

    await user.click(screen.getByRole('button', { name: 'Complete sale' }));

    expect(await screen.findByText('Sale #246')).toBeInTheDocument();
    expect(screen.queryByText('Cost')).not.toBeInTheDocument();
    const input = vi.mocked(createSale).mock.calls[0]![0];
    expect(input.paymentMethod).toBe('MOBILE_MONEY');
    expect(input.clientReference).toMatch(/^[0-9a-f-]{36}$/);
    expect(input.items).toEqual([
      { productId: 'p-1', quantity: '2', expectedUnitPrice: 8 },
      { productId: 'p-2', quantity: '1.25', expectedUnitPrice: 15 },
    ]);
  });

  it('checks quantities before sending', async () => {
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    const qty = screen.getByLabelText('Quantity of Cola 500ml');

    await user.clear(qty);
    await user.type(qty, '1.5');
    expect(cart().getByText('Use a whole number of pcs')).toBeInTheDocument();
    await user.clear(qty);
    await user.type(qty, '9');
    expect(cart().getByText('Only 5 pcs in stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Complete sale' })).toBeDisabled();
  });

  it('shows stock problems on the line and keeps the cart', async () => {
    vi.mocked(createSale).mockRejectedValue(
      new ApiError(409, 'Only 1 pcs of Cola 500ml left', 'INSUFFICIENT_STOCK', { 'items[0].quantity': 'Only 1 pcs of Cola 500ml left' }),
    );
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));

    expect(await cart().findByText('Only 1 pcs of Cola 500ml left')).toBeInTheDocument();
    expect(screen.getByLabelText('Quantity of Cola 500ml')).toHaveValue('1');
  });

  it('updates the cart when a price changed and asks to check the total', async () => {
    vi.mocked(createSale).mockRejectedValueOnce(
      new ApiError(409, 'Some prices changed', 'PRICE_CHANGED', { 'items[0].unitPrice': 'The price of Cola 500ml is now 9.00' }),
    );
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    vi.mocked(fetchSellableProducts).mockResolvedValue(page([{ ...cola, sellingPrice: 9 }]));

    await user.click(screen.getByRole('button', { name: 'Complete sale' }));

    expect(await screen.findByText(/Some prices changed\. The cart now shows the current prices/)).toBeInTheDocument();
    expect(screen.getByLabelText('Sale total')).toHaveTextContent('9.00');
    expect(fetchSellableProducts).toHaveBeenCalledWith('BEV-00001', 0, 20);
  });

  it('retries with the same reference after a lost connection, and starts fresh afterwards', async () => {
    vi.mocked(createSale)
      .mockRejectedValueOnce(new ApiError(0, 'Cannot reach the server', 'NETWORK_ERROR'))
      .mockResolvedValueOnce({ sale: recorded, alreadyRecorded: true })
      .mockResolvedValueOnce({ sale: { ...recorded, id: 's-2', saleNumber: 247 }, alreadyRecorded: false });
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));

    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    expect(await screen.findByText(/it will never be recorded twice/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    expect(await screen.findByText('Already recorded')).toBeInTheDocument();

    const [first, second] = vi.mocked(createSale).mock.calls.map((call) => call[0].clientReference);
    expect(second).toBe(first);

    await user.click(screen.getByRole('button', { name: 'New sale' }));
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    expect(await screen.findByText('Sale #247')).toBeInTheDocument();
    expect(vi.mocked(createSale).mock.calls[2]![0].clientReference).not.toBe(first);
  });

  it('adds an exact SKU match when Enter is pressed (barcode scanners)', async () => {
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Add Cola 500ml' });
    vi.mocked(fetchSellableProducts).mockResolvedValue(page([sugar, cola]));

    await user.type(screen.getByLabelText('Find a product'), 'bev-00001{Enter}');

    expect(await cart().findByText('Cola 500ml')).toBeInTheDocument();
    expect(screen.getByLabelText('Find a product')).toHaveValue('');
    await user.type(screen.getByLabelText('Find a product'), 'BEV-00001{Enter}');
    expect(await screen.findByLabelText('Quantity of Cola 500ml')).toHaveValue('2');
  });

  it('steps quantities with the − and + buttons', async () => {
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'One more Cola 500ml' }));
    await user.click(screen.getByRole('button', { name: 'One more Cola 500ml' }));
    expect(screen.getByLabelText('Quantity of Cola 500ml')).toHaveValue('3');
    await user.click(screen.getByRole('button', { name: 'One less Cola 500ml' }));
    expect(screen.getByLabelText('Quantity of Cola 500ml')).toHaveValue('2');
    expect(screen.getByLabelText('Sale total')).toHaveTextContent('16.00');
  });

  it('a credit sale needs the customer, warns about what they already owe, and sends the terms', async () => {
    vi.mocked(lookupCustomer).mockResolvedValue({
      phone: '+233244000101',
      valid: true,
      customer: { id: 'cu-1', name: 'Abena Kyei', phone: '+233244000101', outstandingBalance: 282.8, openSaleCount: 5 },
    });
    vi.mocked(createSale).mockResolvedValue({
      sale: sale({
        ...recorded,
        paymentMethod: 'CREDIT',
        amountPaid: 0,
        balance: 34.75,
        paymentStatus: 'OUTSTANDING',
        customer: { id: 'cu-1', name: 'Abena Kyei', phone: '+233244000101' },
      }),
      alreadyRecorded: false,
    });
    renderWithAuth(routes, '/sell', auth);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Add Cola 500ml' }));
    await user.click(screen.getByLabelText('Credit'));

    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    expect(await screen.findByText("Enter the customer's name")).toBeInTheDocument();
    expect(screen.getByText("Enter the customer's phone number")).toBeInTheDocument();
    expect(createSale).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Phone number'), '0244000101');
    expect(await screen.findByText('Abena Kyei already owes')).toBeInTheDocument();
    expect(screen.getByLabelText('Customer name')).toHaveValue('Abena Kyei');
    expect(screen.getByText(/on 5 unpaid sales/)).toBeInTheDocument();
    expect(screen.getByLabelText('Sale total').closest('div')!.parentElement).toHaveTextContent('Total on credit');

    await user.click(screen.getByRole('button', { name: 'Complete sale' }));
    expect(await screen.findByText('Credit sale recorded')).toBeInTheDocument();
    const input = vi.mocked(createSale).mock.calls[0]![0];
    expect(input).toMatchObject({ paymentMethod: 'CREDIT', customer: { name: 'Abena Kyei', phone: '0244000101' } });
    expect(input.dueDate).toBeUndefined();
    expect(screen.getByText('Balance due')).toBeInTheDocument();
  });
});

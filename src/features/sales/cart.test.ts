import { describe, expect, it } from 'vitest';
import { addProduct, cartTotalCents, lineErrorsFromApi, lineTotalCents, quantityProblem, type CartLine } from './cart';
import type { SellableProduct } from './api';

const soda: SellableProduct = {
  id: 'p-1',
  name: 'Cola 500ml',
  sku: 'BEV-00001',
  unit: 'pcs',
  sellingPrice: 8,
  stockQuantity: 5,
  stockStatus: 'IN_STOCK',
};

const line = (overrides: Partial<CartLine>): CartLine => ({
  productId: 'p-1',
  name: 'Sugar',
  sku: 'GRC-00002',
  unit: 'kg',
  unitPrice: 15,
  stock: 10,
  quantity: '1',
  ...overrides,
});

describe('cart', () => {
  it('adds a product once and counts up on repeat taps', () => {
    const once = addProduct([], soda);
    const twice = addProduct(once, soda);
    expect(once).toHaveLength(1);
    expect(twice).toHaveLength(1);
    expect(twice[0]?.quantity).toBe('2');
  });

  it('computes totals in cents, rounding half up like the database', () => {
    expect(lineTotalCents(line({ quantity: '1.25' }))).toBe(1875);
    expect(lineTotalCents(line({ quantity: '0.333', unitPrice: 0.1 }))).toBe(3); // 3.33 cents
    expect(lineTotalCents(line({ quantity: '0.005', unitPrice: 1 }))).toBe(1); // 0.5 cent rounds up
    expect(lineTotalCents(line({ quantity: '3', unitPrice: 0.1 }))).toBe(30); // no float drift
    expect(lineTotalCents(line({ quantity: 'abc' }))).toBe(0);
    expect(cartTotalCents([line({ quantity: '2' }), line({ productId: 'p-2', unitPrice: 4.5, quantity: '3' })])).toBe(4350);
  });

  it('explains what is wrong with a quantity', () => {
    expect(quantityProblem(line({ unit: 'pcs', quantity: '1.5' }))).toBe('Use a whole number of pcs');
    expect(quantityProblem(line({ quantity: '1.2345' }))).toBe('Use at most 3 decimals');
    expect(quantityProblem(line({ quantity: '0' }))).toBe('Must be more than 0');
    expect(quantityProblem(line({ quantity: '' }))).toBe('Enter a quantity');
    expect(quantityProblem(line({ quantity: '11' }))).toBe('Only 10 kg in stock');
    expect(quantityProblem(line({ quantity: '1', stock: 0 }))).toBe('Out of stock');
    expect(quantityProblem(line({ quantity: '2.5' }))).toBeNull();
  });

  it('maps API field errors to the right line', () => {
    const lines = [line({ productId: 'a' }), line({ productId: 'b' })];
    expect(
      lineErrorsFromApi(lines, { 'items[1].quantity': 'Only 2 pcs of Soap left', paymentMethod: 'Choose a payment method' }),
    ).toEqual({ b: 'Only 2 pcs of Soap left' });
  });
});

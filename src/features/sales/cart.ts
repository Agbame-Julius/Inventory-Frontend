import { allowsFractions, isValidQuantity } from '../products/units';
import { formatQuantity } from '../../lib/format';
import type { SellableProduct } from './api';

/** One line of the sale being rung up. {@code quantity} is the text in the input. */
export interface CartLine {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  unitPrice: number;
  stock: number;
  quantity: string;
}

export function lineFromProduct(product: SellableProduct): CartLine {
  return {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    unit: product.unit,
    unitPrice: Number(product.sellingPrice),
    stock: Number(product.stockQuantity),
    quantity: '1',
  };
}

/** Adds a product, or one more of it if it is already in the cart. */
export function addProduct(lines: CartLine[], product: SellableProduct): CartLine[] {
  const index = lines.findIndex((l) => l.productId === product.id);
  if (index === -1) {
    return [...lines, lineFromProduct(product)];
  }
  return lines.map((line, i) => {
    if (i !== index) {
      return line;
    }
    const current = Number(line.quantity);
    const next = Number.isFinite(current) && current > 0 ? current + 1 : 1;
    return { ...line, quantity: String(Number(next.toFixed(3))), stock: Number(product.stockQuantity) };
  });
}

/** Line total in cents, rounded half up like the database (quantity has at most 3 decimals). */
export function lineTotalCents(line: Pick<CartLine, 'quantity' | 'unitPrice'>): number {
  const quantity = Number(line.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return 0;
  }
  const priceCents = Math.round(line.unitPrice * 100);
  const quantityMilli = Math.round(quantity * 1000);
  return Math.round((priceCents * quantityMilli) / 1000);
}

export function cartTotalCents(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotalCents(line), 0);
}

/** What is wrong with a line's quantity, or null if it can be sold. */
export function quantityProblem(line: CartLine): string | null {
  const text = line.quantity.trim();
  if (text === '') {
    return 'Enter a quantity';
  }
  if (!isValidQuantity(line.unit, text)) {
    return allowsFractions(line.unit) ? 'Use at most 3 decimals' : `Use a whole number of ${line.unit}`;
  }
  const quantity = Number(text);
  if (quantity <= 0) {
    return 'Must be more than 0';
  }
  if (quantity > line.stock) {
    return line.stock <= 0 ? 'Out of stock' : `Only ${formatQuantity(line.stock, line.unit)} in stock`;
  }
  return null;
}

/**
 * Maps the API's field errors ("items[2].quantity") to cart lines.
 * Returns errors keyed by product id.
 */
export function lineErrorsFromApi(lines: CartLine[], fieldErrors: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [field, message] of Object.entries(fieldErrors)) {
    const match = /^items\[(\d+)]/.exec(field);
    const line = match ? lines[Number(match[1])] : undefined;
    if (line && !result[line.productId]) {
      result[line.productId] = message;
    }
  }
  return result;
}

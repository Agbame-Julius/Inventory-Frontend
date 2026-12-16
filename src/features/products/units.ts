/** Mirrors the backend Units class. Measured units allow up to 3 decimals; counted units are whole. */
export const UNITS = ['pcs', 'box', 'pack', 'carton', 'bag', 'bottle', 'dozen', 'pair', 'set', 'kg', 'g', 'l', 'ml', 'm'] as const;

const MEASURED = new Set(['kg', 'g', 'l', 'ml', 'm']);

export function allowsFractions(unit: string): boolean {
  return MEASURED.has(unit);
}

/** True if {@code value} is a valid quantity for {@code unit} (sign not checked). */
export function isValidQuantity(unit: string, value: string): boolean {
  const pattern = allowsFractions(unit) ? /^-?\d{1,9}(\.\d{1,3})?$/ : /^-?\d{1,9}$/;
  return pattern.test(value.trim());
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const numberFormat = new Intl.NumberFormat();

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

/**
 * A date. A calendar day ("2026-12-21", e.g. a due date) is shown as that
 * day whatever the device's time zone; an instant in the device's zone.
 */
export function formatDate(value?: string | null): string {
  if (!value) {
    return '—';
  }
  return DAY_ONLY.test(value) ? dayFormat.format(new Date(`${value}T00:00:00Z`)) : dateFormat.format(new Date(value));
}

/** Date and time; pass the business's time zone to show the shop's local time. */
export function formatDateTime(value?: string | null, timeZone?: string): string {
  if (!value) {
    return '—';
  }
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(value));
    } catch {
      // Unknown zone: fall back to the device's.
    }
  }
  return dateTimeFormat.format(new Date(value));
}

/** Time of day only, e.g. "14:05". */
export function formatTime(value?: string | null, timeZone?: string): string {
  if (!value) {
    return '—';
  }
  try {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'short', timeZone }).format(new Date(value));
  } catch {
    return new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(value));
  }
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

/** Money in the tenant's currency, e.g. "GH₵ 12.50". Falls back to a plain number. */
export function formatMoney(value: number | string | null | undefined, currency?: string): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!currency) {
    return amount.toFixed(2);
  }
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** Quantity without trailing zeros: 12.000 -> "12", 1.750 -> "1.75". */
export function formatQuantity(value: number | string | null | undefined, unit?: string): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const text = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(Number(value));
  return unit ? `${text} ${unit}` : text;
}

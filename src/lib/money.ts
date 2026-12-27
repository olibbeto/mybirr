export const CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP', 'KES', 'AED', 'SAR'] as const;

/** Validates typed money and returns a decimal STRING, so no float rounding reaches the database. */
export function parseAmount(input: unknown, { allowZero = false, allowNegative = false } = {}): string | null {
  const s = String(input ?? '').replace(/[,\s]/g, '');
  if (!/^-?\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  const negative = s.startsWith('-');
  const zero = /^-?0+(\.0+)?$/.test(s);
  if (negative && !allowNegative) return null;
  if (zero && !allowZero) return null;
  return s;
}

/** Display only. Totals are computed in Postgres. */
export function formatMoney(n: number | string, currency: string) {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n))} ${currency}`;
}

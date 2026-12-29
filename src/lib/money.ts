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

/** Exact integer-cent arithmetic using BigInt so adjusting opening balance has zero float drift. */
function toCents(v: string | number): bigint {
  const s = String(v).replace(/[,\s]/g, '');
  const neg = s.startsWith('-');
  const unsigned = neg ? s.slice(1) : s;
  const [w = '0', f = ''] = unsigned.split('.');
  const cents = BigInt(w || '0') * 100n + BigInt(f.padEnd(2, '0').slice(0, 2));
  return neg ? -cents : cents;
}

function fromCents(c: bigint): string {
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const w = abs / 100n;
  const f = String(abs % 100n).padStart(2, '0');
  return `${neg ? '-' : ''}${w}.${f}`;
}

export function adjustOpeningForBalance(
  opening: string | number,
  currentBalance: string | number,
  targetBalance: string | number,
): string {
  const openCents = toCents(opening);
  const curCents = toCents(currentBalance);
  const targetCents = toCents(targetBalance);
  if (curCents === targetCents) return fromCents(openCents);
  return fromCents(openCents + (targetCents - curCents));
}

/** Display only. Totals are computed in Postgres. */
export function formatMoney(n: number | string, currency: string) {
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n))} ${currency}`;
}

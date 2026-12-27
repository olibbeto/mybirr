// Exact Ethiopian (Ge'ez) <-> Gregorian ISO date conversion using Julian Day Numbers.
// Epoch: 1 Meskerem 1 EC = JDN 1724221; J2000 (2000-01-01) = JDN 2451545.
const ETHIOPIAN_EPOCH = 1723856;
const J2000_JDN = 2451545;
const J2000_UTC_MS = Date.UTC(2000, 0, 1);
const DAY_MS = 86_400_000;

export type CalendarMode = 'gregorian' | 'ethiopian';
export type EthDate = { year: number; month: number; day: number };

export const ETH_MONTHS_EN = [
  'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit',
  'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume',
] as const;

export const ETH_MONTHS_AM = [
  'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
  'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ',
] as const;

export function ethMonthName(month: number, locale: 'en' | 'am' = 'en'): string {
  const list = locale === 'am' ? ETH_MONTHS_AM : ETH_MONTHS_EN;
  return list[month - 1] ?? '';
}

export function isEthLeapYear(year: number): boolean {
  return ((year % 4) + 4) % 4 === 3;
}

export function ethDaysInMonth(year: number, month: number): number {
  if (month >= 1 && month <= 12) return 30;
  if (month === 13) return isEthLeapYear(year) ? 6 : 5;
  return 0;
}

export function isoToJdn(iso: string): number {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  return Math.round((Date.UTC(y, m - 1, d) - J2000_UTC_MS) / DAY_MS) + J2000_JDN;
}

export function jdnToIso(jdn: number): string {
  const ms = J2000_UTC_MS + (jdn - J2000_JDN) * DAY_MS;
  const dt = new Date(ms);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function gregorianToEthiopian(iso: string): EthDate {
  const jdn = isoToJdn(iso);
  const offset = jdn - ETHIOPIAN_EPOCH;
  const r = ((offset % 1461) + 1461) % 1461;
  const q = Math.floor(offset / 1461);
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year = 4 * q + Math.floor(r / 365) - Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

export function ethiopianToGregorian(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 13) return null;
  const max = ethDaysInMonth(year, month);
  if (day < 1 || day > max) return null;
  const jdn = ETHIOPIAN_EPOCH + 365 * year + Math.floor(year / 4) + 30 * (month - 1) + day - 1;
  return jdnToIso(jdn);
}

/** Monthly period bounds for Ethiopian calendar, counting Pagume (13) with Nehase (12). */
export function ethPeriodBounds(iso: string): { start: string; end: string; year: number; month: number } {
  const e = gregorianToEthiopian(iso);
  const periodMonth = e.month === 13 ? 12 : e.month;
  const start = ethiopianToGregorian(e.year, periodMonth, 1)!;
  const endExcl = periodMonth === 12
    ? ethiopianToGregorian(e.year + 1, 1, 1)!
    : ethiopianToGregorian(e.year, periodMonth + 1, 1)!;
  const end = jdnToIso(isoToJdn(endExcl) - 1);
  return { start, end, year: e.year, month: periodMonth };
}

export function formatEthDate(iso: string, locale: 'en' | 'am' = 'en'): string {
  const e = gregorianToEthiopian(iso);
  return `${ethMonthName(e.month, locale)} ${e.day}, ${e.year}`;
}

export function formatEthMonthLabel(ethYear: number, ethMonth: number, locale: 'en' | 'am' = 'en'): string {
  const name = ethMonthName(ethMonth, locale);
  const suffix = ethMonth === 12 ? (locale === 'am' ? ' (+ጳጉሜ)' : ' (+Pagume)') : '';
  return `${name}${suffix} ${ethYear}`;
}

export function formatEthMonthShort(ethYear: number, ethMonth: number, locale: 'en' | 'am' = 'en'): string {
  const name = ethMonthName(ethMonth, locale);
  return `${locale === 'am' ? name : name.slice(0, 3)} ${String(ethYear).slice(-2)}`;
}

import { formatEthDate, formatEthMonthShort, type CalendarMode } from './ethiopian';
import type { Locale } from './i18n';

// The calendar used for "today" and "this month". Change this for another region.
export const APP_TIMEZONE = 'Africa/Addis_Ababa';

export function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export const monthStart = (iso: string) => iso.slice(0, 7) + '-01';
export const monthEnd = (iso: string) =>
  monthStart(iso).slice(0, 8) + String(new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7), 0)).getUTCDate()).padStart(2, '0');
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

export const monthLabel = (iso: string, locale: Locale = 'en') =>
  new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));

export function formatDisplayDate(iso: string, calendar: CalendarMode = 'gregorian', locale: Locale = 'en'): string {
  if (calendar === 'ethiopian') return formatEthDate(iso, locale);
  return iso;
}

export function formatFullDate(iso: string, calendar: CalendarMode = 'gregorian', locale: Locale = 'en'): string {
  if (calendar === 'ethiopian') return `${formatEthDate(iso, locale)} (${iso})`;
  return new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
}

export function formatChartMonth(m: { month: string; eth_year?: number; eth_month?: number }, calendar: CalendarMode, locale: Locale): string {
  if (calendar === 'ethiopian' && m.eth_year && m.eth_month) return formatEthMonthShort(m.eth_year, m.eth_month, locale);
  return monthLabel(m.month, locale);
}

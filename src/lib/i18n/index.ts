import { am } from './am';
import { en, type Dict } from './en';

export type Locale = 'en' | 'am';
export const LOCALES: readonly Locale[] = ['en', 'am'];
export const LOCALE_COOKIE = 'mybirr_lang';

const DICTS: Record<Locale, Dict> = { en, am };

export function normalizeLocale(v?: string | null): Locale {
  return v === 'am' ? 'am' : 'en';
}

export function getDict(locale: Locale): Dict {
  return DICTS[locale] ?? en;
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

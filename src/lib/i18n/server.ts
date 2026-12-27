import { cookies } from 'next/headers';
import { LOCALE_COOKIE, normalizeLocale, type Locale } from './index';

export async function getRequestLocale(fallback?: string | null): Promise<Locale> {
  const store = await cookies();
  const c = store.get(LOCALE_COOKIE)?.value;
  if (c === 'am' || c === 'en') return c;
  return normalizeLocale(fallback);
}

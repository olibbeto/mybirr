import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { CalendarMode } from './ethiopian';
import type { Locale } from './i18n';
import { getRequestLocale } from './i18n/server';
import { createClient } from './supabase/server';

export type Profile = {
  id: string;
  full_name: string;
  username: string | null;
  email: string;
  preferred_currency: string;
  preferred_language: Locale;
  calendar_mode: CalendarMode;
  default_daily_rate: number | null;
  onboarded_at: string | null;
};

/** Every protected page and action goes through this: identity comes from the verified session only. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect('/login');
  const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error || !profile) throw new Error('Could not load your profile. Check that the database migrations have run.');
  const p = profile as Profile;
  const locale = await getRequestLocale(p.preferred_language);
  const calendar: CalendarMode = p.calendar_mode === 'ethiopian' ? 'ethiopian' : 'gregorian';
  return { supabase, userId, profile: p, locale, calendar };
});

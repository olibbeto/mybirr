'use server';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n';
import { createClient } from '@/lib/supabase/server';
import type { State } from './state';

const text = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;

async function origin() {
  const h = await headers();
  return h.get('origin') ?? `https://${h.get('host')}`;
}

export async function setLocale(fd: FormData) {
  const locale = normalizeLocale(text(fd, 'locale'));
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  const uid = data?.claims?.sub;
  if (uid) {
    await db.from('profiles').update({ preferred_language: locale }).eq('id', uid);
  }
  revalidatePath('/', 'layout');
}

export async function login(_: State, fd: FormData): Promise<State> {
  const identifier = text(fd, 'identifier').replace(/^@/, '');
  const password = String(fd.get('password') ?? '');
  if (!identifier || !password) return { error: 'Enter your email or username and password.' };
  const db = await createClient();
  const { data: resolvedEmail } = await db.rpc('resolve_login_email', { p_identifier: identifier });
  if (!resolvedEmail) return { error: 'Email/username or password is incorrect.' };
  const { error } = await db.auth.signInWithPassword({ email: resolvedEmail, password });
  if (error) {
    if (error.code === 'email_not_confirmed') {
      return {
        error: 'Confirm your account first with the 6-digit code sent to your email.',
        otpEmail: resolvedEmail,
      };
    }
    return { error: 'Email/username or password is incorrect.' };
  }
  const store = await cookies();
  if (!store.get(LOCALE_COOKIE)) {
    const { data: claims } = await db.auth.getClaims();
    if (claims?.claims?.sub) {
      const { data: profile } = await db.from('profiles').select('preferred_language').eq('id', claims.claims.sub).maybeSingle();
      if (profile?.preferred_language === 'am' || profile?.preferred_language === 'en') {
        store.set(LOCALE_COOKIE, profile.preferred_language, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
      }
    }
  }
  redirect('/dashboard');
}

export async function register(_: State, fd: FormData): Promise<State> {
  const email = text(fd, 'email').toLowerCase();
  const fullName = text(fd, 'full_name');
  const rawUsername = text(fd, 'username').replace(/^@/, '').toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!USERNAME_RE.test(rawUsername)) {
    return { error: 'Username must be 3–30 characters using letters, numbers, _, ., or -.' };
  }
  if (password.length < 8) return { error: 'Use a password with at least 8 characters.' };
  const db = await createClient();
  const { data: available } = await db.rpc('is_username_available', { p_username: rawUsername });
  if (available === false) return { error: 'That username is already taken. Choose another one.' };
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, username: rawUsername }, emailRedirectTo: `${await origin()}/auth/confirm` },
  });
  if (error) {
    if (error.message.toLowerCase().includes('database error saving new user')) {
      return { error: 'That username is already taken. Choose another one.' };
    }
    return { error: error.message };
  }
  if (data.session) redirect('/onboarding');
  return {
    ok: 'We sent a 6-digit verification code to your email.',
    otpEmail: email,
  };
}

export async function verifySignupOtp(_: State, fd: FormData): Promise<State> {
  const email = text(fd, 'email').toLowerCase();
  const token = text(fd, 'token').replace(/\D/g, '');
  if (!email || token.length !== 6) {
    return { error: 'Enter the 6-digit code from your email.', otpEmail: email };
  }
  const db = await createClient();
  const { error } = await db.auth.verifyOtp({ email, token, type: 'signup' });
  if (error) {
    return { error: 'Invalid or expired code. Check the digits or request a new code.', otpEmail: email };
  }
  redirect('/onboarding');
}

export async function resendSignupOtp(_: State, fd: FormData): Promise<State> {
  const email = text(fd, 'email').toLowerCase();
  if (!email) return { error: 'Missing email address.' };
  const db = await createClient();
  const { error } = await db.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${await origin()}/auth/confirm` },
  });
  if (error) {
    return {
      error: error.status === 429 ? 'Please wait a moment before requesting another code.' : error.message,
      otpEmail: email,
    };
  }
  return { ok: 'A fresh 6-digit code has been sent to your email.', otpEmail: email };
}

export async function forgotPassword(_: State, fd: FormData): Promise<State> {
  const db = await createClient();
  const { error } = await db.auth.resetPasswordForEmail(text(fd, 'email'), { redirectTo: `${await origin()}/auth/confirm?next=/reset-password` });
  if (error?.status === 429) return { error: 'Too many requests. Wait a few minutes and try again.' };
  return { ok: 'If that email has an account, a reset link is on its way.' };
}

export async function setPassword(_: State, fd: FormData): Promise<State> {
  const password = String(fd.get('password') ?? '');
  if (password.length < 8) return { error: 'Use a password with at least 8 characters.' };
  if (password !== fd.get('confirm')) return { error: 'The two passwords do not match.' };
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user?.email) redirect('/login');
  const current = fd.get('current');
  if (current !== null) {
    const check = await db.auth.signInWithPassword({ email: data.user.email, password: String(current) });
    if (check.error) return { error: 'Your current password is incorrect.' };
  }
  const { error } = await db.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: 'Password updated.' };
}

export async function deleteAccount(_: State, fd: FormData): Promise<State> {
  const confirmWord = text(fd, 'confirm_word');
  if (confirmWord !== 'DELETE') return { error: 'Type DELETE to confirm account deletion.' };
  const password = String(fd.get('password') ?? '');
  if (!password) return { error: 'Enter your current password to confirm.' };
  const db = await createClient();
  const { data } = await db.auth.getUser();
  if (!data.user?.email) redirect('/login');
  const check = await db.auth.signInWithPassword({ email: data.user.email, password });
  if (check.error) return { error: 'Your password is incorrect.' };
  const { error } = await db.rpc('delete_my_account');
  if (error) {
    console.error(error);
    return { error: 'Could not delete your account. Try again.' };
  }
  await db.auth.signOut({ scope: 'local' });
  redirect('/login?deleted=1');
}

export async function logout() {
  const db = await createClient();
  await db.auth.signOut({ scope: 'local' });
  redirect('/login');
}

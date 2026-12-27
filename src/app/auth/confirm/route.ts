import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Handles email verification and password-reset links (token_hash or PKCE code). */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const tokenHash = p.get('token_hash');
  const type = p.get('type') as EmailOtpType | null;
  const code = p.get('code');
  const db = await createClient();

  let ok = false;
  if (tokenHash && type) ok = !(await db.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (code) ok = !(await db.auth.exchangeCodeForSession(code)).error;

  // Only fixed destinations, so the link cannot be used as an open redirect.
  const next = type === 'recovery' || p.get('next') === '/reset-password' ? '/reset-password' : '/dashboard';
  return NextResponse.redirect(new URL(ok ? next : '/login?error=link', request.url));
}

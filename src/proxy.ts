import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { supabaseKey, supabaseUrl } from '@/lib/supabase/env';

const PROTECTED = [
  '/dashboard', '/accounts', '/transactions', '/recurring', '/loans',
  '/budgets', '/goals', '/reports', '/settings', '/quick-add',
  '/onboarding', '/reset-password',
];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Verifies the token and refreshes an expired session.
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const signedIn = Boolean(data?.claims);

  let target: string | null = null;
  if (!signedIn && PROTECTED.some((p) => path === p || path.startsWith(p + '/'))) target = '/login';
  if (signedIn && (path === '/login' || path === '/register')) target = '/dashboard';
  if (!target) return response;

  const redirect = NextResponse.redirect(new URL(target, request.url));
  response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|sw.js|offline.html|manifest.webmanifest|icons/).*)'],
};

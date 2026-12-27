import Link from 'next/link';
import { LoginForm } from '@/components/AuthForms';
import { AuthShell } from '@/components/AuthShell';
import { getDict } from '@/lib/i18n';
import { getRequestLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Log in' };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; deleted?: string }> }) {
  const { error, deleted } = await searchParams;
  const locale = await getRequestLocale();
  const d = getDict(locale);
  return (
    <AuthShell title={d.auth.loginTitle} locale={locale}>
      {error === 'link' && <p className="text-sm font-semibold text-spend">{d.auth.invalidLink}</p>}
      {deleted === '1' && <p className="text-sm font-semibold text-birr">{d.auth.accountDeleted}</p>}
      <LoginForm locale={locale} />
      <p className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-birr">
        <Link href="/forgot-password">{d.auth.forgotLink}</Link>
        <Link href="/register">{d.auth.createAccountLink}</Link>
      </p>
    </AuthShell>
  );
}

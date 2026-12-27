import Link from 'next/link';
import { RegisterForm } from '@/components/AuthForms';
import { AuthShell } from '@/components/AuthShell';
import { getDict } from '@/lib/i18n';
import { getRequestLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Create account' };

export default async function Register() {
  const locale = await getRequestLocale();
  const d = getDict(locale);
  return (
    <AuthShell title={d.auth.registerTitle} locale={locale}>
      <RegisterForm locale={locale} />
      <p className="text-sm font-semibold text-birr"><Link href="/login">{d.auth.alreadyHaveAccount}</Link></p>
    </AuthShell>
  );
}

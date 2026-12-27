import Link from 'next/link';
import { forgotPassword } from '@/app/actions/auth';
import { ActionForm } from '@/components/ActionForm';
import { AuthShell } from '@/components/AuthShell';
import { getDict } from '@/lib/i18n';
import { getRequestLocale } from '@/lib/i18n/server';

export const metadata = { title: 'Forgot password' };

export default async function Forgot() {
  const locale = await getRequestLocale();
  const d = getDict(locale);
  return (
    <AuthShell title={d.auth.forgotTitle} locale={locale}>
      <ActionForm action={forgotPassword} submit={d.auth.sendResetLink} workingLabel={d.common.working} className="grid gap-3">
        <label>{d.auth.email}<input name="email" type="email" required autoComplete="email" /></label>
      </ActionForm>
      <p className="text-sm font-semibold text-birr"><Link href="/login">{d.auth.backToLogin}</Link></p>
    </AuthShell>
  );
}

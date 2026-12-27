import Link from 'next/link';
import { setPassword } from '@/app/actions/auth';
import { ActionForm } from '@/components/ActionForm';
import { AuthShell } from '@/components/AuthShell';
import { getDict } from '@/lib/i18n';
import { getRequestLocale } from '@/lib/i18n/server';

export const metadata = { title: 'New password' };

export default async function Reset() {
  const locale = await getRequestLocale();
  const d = getDict(locale);
  return (
    <AuthShell title={d.auth.resetTitle} locale={locale}>
      <ActionForm action={setPassword} submit={d.auth.updatePassword} workingLabel={d.common.working} className="grid gap-3">
        <label>{d.auth.newPassword}<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label>{d.auth.repeatPassword}<input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
      </ActionForm>
      <p className="text-sm font-semibold text-birr"><Link href="/dashboard">{d.common.goDashboard}</Link></p>
    </AuthShell>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { finishOnboarding, saveAccount, saveProfile } from '@/app/actions/data';
import { AccountFields } from '@/components/AccountFields';
import { ActionForm } from '@/components/ActionForm';
import { AuthShell } from '@/components/AuthShell';
import { requireUser } from '@/lib/auth';
import { getDict } from '@/lib/i18n';
import { CURRENCIES, formatMoney } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Get started' };

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { supabase, profile, locale } = await requireUser();
  if (profile.onboarded_at) redirect('/dashboard');
  const d = getDict(locale);
  const { step } = await searchParams;

  if (step === 'currency') return (
    <AuthShell title={d.onboarding.currencyTitle} locale={locale}>
      <p className="hint">{d.onboarding.step2}</p>
      <ActionForm action={saveProfile} submit={d.common.continue} workingLabel={d.common.working} className="grid gap-3">
        <input type="hidden" name="onboarding" value="1" />
        <label>{d.settings.currency}<select name="preferred_currency" defaultValue={profile.preferred_currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label>{d.settings.calendarLabel}
          <select name="calendar_mode" defaultValue={profile.calendar_mode}>
            <option value="gregorian">{d.calendarGregorian}</option>
            <option value="ethiopian">{d.calendarEthiopian}</option>
          </select>
        </label>
      </ActionForm>
    </AuthShell>
  );

  if (step === 'accounts') {
    const { accounts } = await loadLists(supabase);
    return (
      <AuthShell title={accounts.length ? d.onboarding.anotherAccountTitle : d.onboarding.firstAccountTitle} locale={locale}>
        <p className="hint">{d.onboarding.step3}</p>
        {accounts.length > 0 && (
          <ul className="divide-y divide-line">
            {accounts.map((a) => <li key={a.id} className="flex justify-between gap-2 py-2"><b>{a.account_name}</b><span>{formatMoney(a.balance, a.currency)}</span></li>)}
          </ul>
        )}
        <ActionForm key={accounts.length} action={saveAccount} submit={d.onboarding.addAccount} workingLabel={d.common.working} reset buttonClass={accounts.length ? 'btn-soft' : 'btn'}>
          <AccountFields currency={profile.preferred_currency} locale={locale} />
        </ActionForm>
        {accounts.length > 0 && <form action={finishOnboarding}><button className="btn w-full">{d.onboarding.openDashboard}</button></form>}
      </AuthShell>
    );
  }

  return (
    <AuthShell title={d.onboarding.welcomeTitle} locale={locale}>
      <p>{d.onboarding.welcomeBody}</p>
      <p className="hint">{d.onboarding.welcomeHint}</p>
      <Link className="btn w-full" href="/onboarding?step=currency">{d.onboarding.getStarted}</Link>
    </AuthShell>
  );
}

import { archiveAccount, saveAccount } from '@/app/actions/data';
import { AccountFields } from '@/components/AccountFields';
import { ActionForm } from '@/components/ActionForm';
import { requireUser } from '@/lib/auth';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Accounts' };

export default async function Accounts() {
  const { supabase, profile, locale } = await requireUser();
  const d = getDict(locale);
  const { accounts } = await loadLists(supabase);
  const cur = profile.preferred_currency;
  return (
    <>
      <h1>{d.accounts.title}</h1>
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => (
          <div key={a.id} className={`card ${a.archived_at ? 'opacity-70' : ''}`}>
            <h2>{a.account_name}</h2>
            <p className="hint">
              {d.accountTypes[a.account_type as keyof typeof d.accountTypes]}
              {a.archived_at && `, ${d.accounts.archived}`}
              {a.allow_overdraft && `, ${d.accounts.overdraftOn}`}
            </p>
            <p className="metric">{formatMoney(a.balance, cur)}</p>
            <p className="hint mb-3">{fmt(d.accounts.openingBalance, { amount: formatMoney(a.opening_balance, cur) })}</p>
            {!a.archived_at && (
              <details className="mb-3">
                <summary className="cursor-pointer text-sm font-bold text-birr">{d.accounts.editAccount}</summary>
                <ActionForm action={saveAccount} submit={d.common.saveChanges} workingLabel={d.common.working} className="fields mt-3">
                  <AccountFields currency={cur} account={a} locale={locale} />
                </ActionForm>
              </details>
            )}
            <ActionForm
              action={archiveAccount}
              submit={a.archived_at ? d.accounts.restore : d.accounts.archive}
              workingLabel={d.common.working}
              className="grid gap-2"
              buttonClass="btn-soft"
              confirm={a.archived_at ? undefined : fmt(d.accounts.archiveConfirm, { name: a.account_name })}
            >
              <input type="hidden" name="id" value={a.id} />
              {a.archived_at && <input type="hidden" name="restore" value="1" />}
            </ActionForm>
          </div>
        ))}
        <div className="card">
          <h2 className="mb-3">{d.accounts.newAccount}</h2>
          <ActionForm action={saveAccount} submit={d.accounts.createAccount} workingLabel={d.common.working} reset>
            <AccountFields currency={cur} locale={locale} />
          </ActionForm>
        </div>
      </div>
    </>
  );
}

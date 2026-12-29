import { archiveAccount, deleteAccount, saveAccount, setAccountBalance } from '@/app/actions/data';
import { AccountFields } from '@/components/AccountFields';
import { ActionForm } from '@/components/ActionForm';
import { requireUser } from '@/lib/auth';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Accounts' };

const AVATAR_TONES = [
  'bg-birr',
  'bg-move',
  'bg-deep',
  'bg-[#0284c7]',
  'bg-[#b45309]',
  'bg-[#7c3aed]',
];

function avatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export default async function Accounts() {
  const { supabase, profile, locale } = await requireUser();
  const d = getDict(locale);
  const { accounts } = await loadLists(supabase);
  const cur = profile.preferred_currency;
  return (
    <>
      <h1>{d.accounts.title}</h1>
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => {
          const initial = (a.account_name.trim().charAt(0) || '?').toUpperCase();
          return (
            <div key={a.id} className={`card ${a.archived_at ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-extrabold text-white ${avatarTone(a.account_name)}`}
                  >
                    {initial}
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate">{a.account_name}</h2>
                    <p className="hint">
                      {d.accountTypes[a.account_type as keyof typeof d.accountTypes]}
                      {a.archived_at && `, ${d.accounts.archived}`}
                      {a.allow_overdraft && `, ${d.accounts.overdraftOn}`}
                    </p>
                  </div>
                </div>
                <details className="relative shrink-0">
                  <summary
                    aria-label={`${a.account_name} ${a.archived_at ? d.accounts.restore : d.accounts.archive}`}
                    className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-muted hover:bg-page hover:text-ink"
                  >
                    ⋮
                  </summary>
                  <div className="absolute right-0 top-9 z-10 w-44 rounded-xl border border-line bg-white p-2 shadow-lg">
                    <ActionForm
                      action={archiveAccount}
                      submit={a.archived_at ? d.accounts.restore : d.accounts.archive}
                      workingLabel={d.common.working}
                      className="grid gap-1"
                      buttonClass="btn-soft w-full px-3! py-2! text-xs!"
                      confirm={a.archived_at ? undefined : fmt(d.accounts.archiveConfirm, { name: a.account_name })}
                    >
                      <input type="hidden" name="id" value={a.id} />
                      {a.archived_at && <input type="hidden" name="restore" value="1" />}
                    </ActionForm>
                    <ActionForm
                      action={deleteAccount}
                      submit={d.accounts.deleteAccount}
                      workingLabel={d.common.working}
                      className="mt-1 grid gap-1"
                      buttonClass="btn-soft w-full px-3! py-2! text-xs! text-spend! hover:bg-spend/10!"
                      confirm={fmt(d.accounts.deleteConfirm, { name: a.account_name })}
                    >
                      <input type="hidden" name="id" value={a.id} />
                    </ActionForm>
                  </div>
                </details>
              </div>
              <p className="metric amt mt-3">{formatMoney(a.balance, cur)}</p>
              <p className="hint amt mb-3">{fmt(d.accounts.openingBalance, { amount: formatMoney(a.opening_balance, cur) })}</p>
              {!a.archived_at && (
                <div className="space-y-2">
                  <details>
                    <summary className="cursor-pointer text-sm font-bold text-birr">{d.accounts.updateBalance}</summary>
                    <ActionForm action={setAccountBalance} submit={d.accounts.saveBalance} workingLabel={d.common.working} className="fields mt-3">
                      <input type="hidden" name="id" value={a.id} />
                      <label className="col-span-full">
                        {fmt(d.accounts.currentBalance, { cur })}
                        <input
                          key={`${a.id}-${a.balance}`}
                          name="current_balance"
                          inputMode="decimal"
                          required
                          defaultValue={a.balance}
                          placeholder="0.00"
                        />
                        <span className="hint mt-1 block">{d.accounts.balanceAdjustHint}</span>
                      </label>
                    </ActionForm>
                  </details>
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-ink">{d.accounts.editAccount}</summary>
                    <ActionForm action={saveAccount} submit={d.common.saveChanges} workingLabel={d.common.working} className="fields mt-3">
                      <AccountFields currency={cur} account={a} locale={locale} />
                    </ActionForm>
                  </details>
                </div>
              )}
            </div>
          );
        })}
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

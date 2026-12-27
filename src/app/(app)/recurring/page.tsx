import { confirmRecurring, deleteRecurring, skipRecurring, toggleRecurring } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { RecurringForm } from '@/components/RecurringForm';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate, todayISO } from '@/lib/dates';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists, type RecurringOccurrence, type RecurringRule } from '@/lib/transactions';

export const metadata = { title: 'Recurring' };

export default async function RecurringPage() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const cur = profile.preferred_currency;

  const [lists, rulesRes, occRes] = await Promise.all([
    loadLists(supabase),
    supabase.from('recurring_transactions').select('*').order('next_due_date').order('created_at'),
    supabase.from('recurring_occurrences').select('*').order('created_at', { ascending: false }).limit(20),
  ]);
  if (rulesRes.error || occRes.error) throw new Error('Could not load recurring transactions.');

  const rules = rulesRes.data as RecurringRule[];
  const occurrences = occRes.data as RecurringOccurrence[];
  const due = rules.filter((r) => r.active && r.next_due_date <= today);
  const ruleMap = new Map(rules.map((r) => [r.id, r]));
  const accountName = (id: string | null) => lists.accounts.find((a) => a.id === id)?.account_name ?? d.common.account;
  const catName = (id: string | null) => lists.categories.find((c) => c.id === id)?.name ?? '';

  return (
    <>
      <div>
        <h1>{d.recurring.title}</h1>
        <p className="hint">{d.recurring.subtitle}</p>
      </div>

      <section className="card space-y-3">
        <h2>{d.recurring.dueNow} ({due.length})</h2>
        {!due.length ? (
          <p className="empty">{d.recurring.noDue}</p>
        ) : (
          <ul className="divide-y divide-line">
            {due.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-bold">{r.description}</p>
                  <p className="hint">
                    {formatDisplayDate(r.next_due_date, calendar, locale)} · {d.recurring[r.frequency]} · {d.types[r.transaction_type]}
                    {' · '}{accountName(r.account_id)}{r.destination_account_id ? ` → ${accountName(r.destination_account_id)}` : ''}
                    {r.category_id ? ` · ${catName(r.category_id)}` : ''}
                    {Number(r.fee) > 0 ? ` · ${d.common.fee}: ${formatMoney(r.fee, cur)}` : ''}
                  </p>
                </div>
                <b className="whitespace-nowrap tabular-nums">{formatMoney(r.amount, cur)}</b>
                <div className="flex gap-2">
                  <ActionForm
                    action={confirmRecurring}
                    submit={d.recurring.confirmItem}
                    workingLabel={d.common.working}
                    className="grid"
                    buttonClass="btn px-3! py-1.5! text-xs!"
                    confirm={fmt(d.recurring.confirmPostPrompt, { desc: r.description, amount: formatMoney(r.amount, cur), date: formatDisplayDate(r.next_due_date, calendar, locale) })}
                  >
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="due_date" value={r.next_due_date} />
                  </ActionForm>
                  <ActionForm
                    action={skipRecurring}
                    submit={d.recurring.skipItem}
                    workingLabel={d.common.working}
                    className="grid"
                    buttonClass="btn-soft px-3! py-1.5! text-xs!"
                    confirm={fmt(d.recurring.skipPrompt, { desc: r.description, date: formatDisplayDate(r.next_due_date, calendar, locale) })}
                  >
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="due_date" value={r.next_due_date} />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-[1.05fr_1.4fr]">
        <section className="card">
          <h2 className="mb-3">{d.recurring.newRule}</h2>
          <RecurringForm
            accounts={lists.accounts}
            categories={lists.categories}
            today={today}
            currency={cur}
            locale={locale}
            calendar={calendar}
          />
        </section>

        <section className="card space-y-3">
          <h2>{d.recurring.allRules}</h2>
          {!rules.length ? (
            <p className="empty">{d.recurring.noRules}</p>
          ) : (
            <ul className="divide-y divide-line">
              {rules.map((r) => (
                <li key={r.id} className={`space-y-2 py-3 ${r.active ? '' : 'opacity-65'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">{r.description} {!r.active && <span className="hint">({d.recurring.paused})</span>}</p>
                      <p className="hint">
                        {d.recurring[r.frequency]} · {d.types[r.transaction_type]} · {d.recurring.nextDue}: {formatDisplayDate(r.next_due_date, calendar, locale)}
                      </p>
                      <p className="hint">
                        {accountName(r.account_id)}{r.destination_account_id ? ` → ${accountName(r.destination_account_id)}` : ''}
                        {r.category_id ? ` · ${catName(r.category_id)}` : ''}
                        {Number(r.fee) > 0 ? ` · ${d.common.fee}: ${formatMoney(r.fee, cur)}` : ''}
                      </p>
                    </div>
                    <b className="whitespace-nowrap tabular-nums">{formatMoney(r.amount, cur)}</b>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ActionForm action={toggleRecurring} submit={r.active ? d.recurring.pause : d.recurring.resume} workingLabel={d.common.working} className="grid" buttonClass="btn-soft px-2.5! py-1! text-xs!">
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="active" value={r.active ? '0' : '1'} />
                    </ActionForm>
                    <ActionForm action={deleteRecurring} submit={d.common.delete} workingLabel={d.common.working} className="grid" buttonClass="btn-danger px-2.5! py-1! text-xs!" confirm={d.recurring.deletePrompt}>
                      <input type="hidden" name="id" value={r.id} />
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card space-y-2">
        <h2>{d.recurring.recentHistory}</h2>
        {!occurrences.length ? (
          <p className="empty">{d.recurring.noHistory}</p>
        ) : (
          <ul className="divide-y divide-line">
            {occurrences.map((o) => {
              const r = ruleMap.get(o.recurring_id);
              return (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>{r?.description ?? '—'} · {formatDisplayDate(o.due_date, calendar, locale)}</span>
                  <span className={`font-bold ${o.status === 'confirmed' ? 'text-birr' : 'text-muted'}`}>
                    {o.status === 'confirmed' ? d.recurring.confirmed : d.recurring.skipped}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

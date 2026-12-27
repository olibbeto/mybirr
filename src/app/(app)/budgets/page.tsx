import { deleteBudget, saveBudget } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { requireUser } from '@/lib/auth';
import { monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, formatEthMonthLabel } from '@/lib/ethiopian';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Budgets' };
type Row = { category_id: string; name: string; amount: number; spent: number };

export default async function Budgets() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const ethPeriod = calendar === 'ethiopian' ? ethPeriodBounds(today) : null;

  const [{ categories }, progress] = await Promise.all([
    loadLists(supabase),
    calendar === 'ethiopian'
      ? supabase.rpc('eth_budget_progress', { p_date: today })
      : supabase.rpc('budget_progress', { p_month: monthStart(today) }),
  ]);
  if (progress.error) throw new Error('Could not load budgets.');
  const cur = profile.preferred_currency;

  return (
    <>
      <div>
        <h1>{d.budgets.title}</h1>
        <p className="hint">
          {d.budgets.subtitle}
          {ethPeriod && ` ${d.budgets.subtitleEth} (${formatEthMonthLabel(ethPeriod.year, ethPeriod.month, locale)})`}
        </p>
      </div>
      <div className="card max-w-xl">
        <ActionForm action={saveBudget} submit={d.budgets.saveBudget} workingLabel={d.common.working} reset>
          <label>{d.common.category}
            <select name="category_id">
              {categories.filter((c) => c.category_type === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>{fmt(d.budgets.monthlyLimit, { cur })}<input name="amount" inputMode="decimal" required /></label>
        </ActionForm>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(progress.data as Row[]).map((b) => {
          const over = Number(b.spent) > Number(b.amount);
          return (
            <div key={b.category_id} className="card space-y-2">
              <h2>{b.name}</h2>
              <p>{fmt(d.budgets.of, { spent: formatMoney(b.spent, cur), limit: formatMoney(b.amount, cur) })}</p>
              <div className="bar"><div className={`h-full ${over ? 'bg-spend' : 'bg-birr'}`} style={{ width: `${Math.min(100, (b.spent / b.amount) * 100)}%` }} /></div>
              <p className={`text-xs font-bold ${over ? 'text-spend' : 'text-muted'}`}>
                {over ? d.budgets.overLimit : fmt(d.budgets.usedPct, { pct: Math.round((b.spent / b.amount) * 100) })}
              </p>
              <ActionForm
                action={deleteBudget}
                submit={d.common.remove}
                workingLabel={d.common.working}
                className="grid"
                buttonClass="btn-soft"
                confirm={fmt(d.budgets.removeConfirm, { name: b.name })}
              >
                <input type="hidden" name="category_id" value={b.category_id} />
              </ActionForm>
            </div>
          );
        })}
      </div>
      {!progress.data.length && <p className="empty">{d.budgets.empty}</p>}
    </>
  );
}

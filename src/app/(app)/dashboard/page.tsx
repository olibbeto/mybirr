import Link from 'next/link';
import { Suspense } from 'react';
import { confirmRecurring, skipRecurring } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { Breakdown, IncomeExpense, type Month } from '@/components/Charts';
import { ChartsSkeleton } from '@/components/Skeletons';
import { TxList } from '@/components/TxList';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate, formatFullDate, monthEnd, monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, type CalendarMode } from '@/lib/ethiopian';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { filteredTransactions, loadLists, type RecurringRule, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Dashboard' };

async function DashboardCharts({
  today,
  cur,
  locale,
  calendar,
}: {
  today: string;
  cur: string;
  locale: Locale;
  calendar: CalendarMode;
}) {
  const { supabase } = await requireUser();
  const d = getDict(locale);
  const period = calendar === 'ethiopian'
    ? ethPeriodBounds(today)
    : { start: monthStart(today), end: monthEnd(today) };

  const [spending, months] = await Promise.all([
    supabase.rpc('category_spending', { p_from: period.start, p_to: period.end }),
    calendar === 'ethiopian'
      ? supabase.rpc('eth_monthly_report', { p_today: today, p_months: 6 })
      : supabase.rpc('monthly_report', { p_today: today, p_months: 6 }),
  ]);
  if (spending.error || months.error) throw new Error('Could not load dashboard charts.');

  return (
    <section className="grid items-start gap-3 lg:grid-cols-2">
      <div className="card">
        <h2>{d.dashboard.spendingThisMonth}</h2>
        <Breakdown rows={spending.data ?? []} currency={cur} locale={locale} />
      </div>
      <div className="card">
        <h2>{d.dashboard.lastSixMonths}</h2>
        <IncomeExpense months={(months.data ?? []) as Month[]} currency={cur} locale={locale} calendar={calendar} />
      </div>
    </section>
  );
}

export default async function Dashboard() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO(), cur = profile.preferred_currency;

  const [lists, totals, recent, dueRes, nwRes] = await Promise.all([
    loadLists(supabase),
    (calendar === 'ethiopian'
      ? supabase.rpc('eth_dashboard_totals', { p_date: today })
      : supabase.rpc('dashboard_totals', { p_month: monthStart(today) })
    ).single(),
    filteredTransactions(supabase, {}).limit(6),
    supabase.from('recurring_transactions').select('*').eq('active', true).lte('next_due_date', today).order('next_due_date'),
    supabase.rpc('net_worth_summary').single(),
  ]);
  if (totals.error || recent.error) throw new Error('Could not load the dashboard.');

  const t = totals.data as Record<'total_balance' | 'income' | 'expense' | 'month_income' | 'month_expense', number>;
  const nw = (nwRes.data ?? {
    available_balance: t.total_balance,
    owed_to_me: 0,
    i_owe: 0,
    net_worth: t.total_balance,
  }) as { available_balance: number; owed_to_me: number; i_owe: number; net_worth: number };
  const dueItems = (dueRes.data ?? []) as RecurringRule[];
  const stats = [
    [d.dashboard.received, t.income, d.dashboard.allIncome, 'text-birr'],
    [d.dashboard.spent, t.expense, d.dashboard.allExpenses, 'text-spend'],
    [d.dashboard.thisMonthSpent, t.month_expense, fmt(d.dashboard.monthIncomeNote, { amount: formatMoney(t.month_income, cur) }), ''],
  ] as const;
  const open = lists.accounts.filter((a) => !a.archived_at);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>{d.dashboard.title}</h1>
          <p className="hint">{formatFullDate(today, calendar, locale)}</p>
        </div>
        <Link href="/quick-add" className="btn sm:hidden">+ {d.dashboard.quickAddExpense}</Link>
      </div>

      {dueItems.length > 0 && (
        <section className="card border-birr/30! bg-[#f2fbf7]! space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-deep">{d.dashboard.dueRecurring} ({dueItems.length})</h2>
            <Link href="/recurring" className="text-sm font-bold text-birr">{d.dashboard.reviewRecurring}</Link>
          </div>
          <ul className="divide-y divide-birr/15">
            {dueItems.slice(0, 4).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="font-bold">{r.description}</p>
                  <p className="hint">{formatDisplayDate(r.next_due_date, calendar, locale)} · <span className="amt">{formatMoney(r.amount, cur)}{Number(r.fee) > 0 ? ` + ${formatMoney(r.fee, cur)}` : ''}</span></p>
                </div>
                <div className="flex gap-2">
                  <ActionForm action={confirmRecurring} submit={d.common.confirm} workingLabel={d.common.working} className="grid" buttonClass="btn px-3! py-1.5! text-xs!">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="due_date" value={r.next_due_date} />
                  </ActionForm>
                  <ActionForm action={skipRecurring} submit={d.common.skip} workingLabel={d.common.working} className="grid" buttonClass="btn-soft px-3! py-1.5! text-xs!">
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="due_date" value={r.next_due_date} />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="card col-span-2 border-0! bg-linear-135! from-deep to-birr text-white lg:col-span-1">
          <p className="text-xs text-[#c5e4d8]">{d.dashboard.totalBalance}</p>
          <p className="metric amt sm:text-[30px]!">{formatMoney(t.total_balance, cur)}</p>
          <p className="text-xs text-[#c5e4d8]">
            {fmt(d.dashboard.acrossAccounts, { n: open.length, word: open.length === 1 ? d.dashboard.accountSingular : d.dashboard.accountPlural })}
          </p>
        </div>
        {stats.map(([label, value, note, color]) => (
          <div key={label} className="card last:col-span-2 lg:last:col-span-1">
            <p className="text-xs text-muted">{label}</p>
            <p className={`metric amt ${color}`}>{formatMoney(value, cur)}</p>
            <p className="hint amt">{note}</p>
          </div>
        ))}
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-muted">{d.dashboard.netWorth}</p>
          <p className={`metric amt mt-0.5! ${Number(nw.net_worth) < 0 ? 'text-spend' : 'text-deep'}`}>
            {formatMoney(nw.net_worth, cur)}
          </p>
          <p className="hint amt mt-1">
            {fmt(d.dashboard.netWorthFormula, {
              available: formatMoney(nw.available_balance, cur),
              owed: formatMoney(nw.owed_to_me, cur),
              debt: formatMoney(nw.i_owe, cur),
            })}
          </p>
        </div>
        {(Number(nw.owed_to_me) > 0 || Number(nw.i_owe) > 0) && (
          <Link href="/loans" className="btn-soft">{d.dashboard.manageLoans}</Link>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2>{d.dashboard.myAccounts}</h2>
          <Link href="/accounts" className="btn-soft">{d.dashboard.manageAccounts}</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((a) => (
            <Link key={a.id} href={`/transactions?account=${a.id}`} className="card flex items-center justify-between gap-2">
              <span className="min-w-0">
                <b className="block truncate">{a.account_name}</b>
                <span className="hint">{d.accountTypes[a.account_type as keyof typeof d.accountTypes]}</span>
              </span>
              <b className="amt whitespace-nowrap tabular-nums">{formatMoney(a.balance, cur)}</b>
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2>{d.dashboard.recentActivity}</h2>
          <div className="flex items-center gap-2">
            <Link href="/quick-add" className="btn px-3! py-1.5! text-xs!">+ {d.common.quickAdd}</Link>
            <Link href="/transactions" className="btn-soft px-3! py-1.5! text-xs!">{d.dashboard.seeAll}</Link>
          </div>
        </div>
        <TxList items={recent.data as Tx[]} {...lists} currency={cur} locale={locale} calendar={calendar} />
      </section>

      <Suspense fallback={<ChartsSkeleton />}>
        <DashboardCharts today={today} cur={cur} locale={locale} calendar={calendar} />
      </Suspense>
    </>
  );
}

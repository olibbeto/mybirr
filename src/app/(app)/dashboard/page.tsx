import Link from 'next/link';
import { Suspense } from 'react';
import { confirmRecurring, skipRecurring } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { Breakdown, IncomeExpense, type Month } from '@/components/Charts';
import { ChartsSkeleton } from '@/components/Skeletons';
import { TransactionForm } from '@/components/TransactionForm';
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

  const [lists, totals, recent, dueRes, loanRes] = await Promise.all([
    loadLists(supabase),
    (calendar === 'ethiopian'
      ? supabase.rpc('eth_dashboard_totals', { p_date: today })
      : supabase.rpc('dashboard_totals', { p_month: monthStart(today) })
    ).single(),
    filteredTransactions(supabase, {}).limit(6),
    supabase.from('recurring_transactions').select('*').eq('active', true).lte('next_due_date', today).order('next_due_date'),
    supabase.rpc('loan_summary').single(),
  ]);
  if (totals.error || recent.error) throw new Error('Could not load the dashboard.');

  const t = totals.data as Record<'total_balance' | 'income' | 'expense' | 'month_income' | 'month_expense', number>;
  const loans = (loanRes.data ?? { total_lent: 0, total_borrowed: 0, open_lent_count: 0, open_borrowed_count: 0 }) as {
    total_lent: number; total_borrowed: number; open_lent_count: number; open_borrowed_count: number;
  };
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
                  <p className="hint">{formatDisplayDate(r.next_due_date, calendar, locale)} · {formatMoney(r.amount, cur)}{Number(r.fee) > 0 ? ` + ${formatMoney(r.fee, cur)}` : ''}</p>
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
          <p className="metric sm:text-[30px]!">{formatMoney(t.total_balance, cur)}</p>
          <p className="text-xs text-[#c5e4d8]">
            {fmt(d.dashboard.acrossAccounts, { n: open.length, word: open.length === 1 ? d.dashboard.accountSingular : d.dashboard.accountPlural })}
          </p>
        </div>
        {stats.map(([label, value, note, color]) => (
          <div key={label} className="card last:col-span-2 lg:last:col-span-1">
            <p className="text-xs text-muted">{label}</p>
            <p className={`metric ${color}`}>{formatMoney(value, cur)}</p>
            <p className="hint">{note}</p>
          </div>
        ))}
      </section>

      {(Number(loans.total_lent) > 0 || Number(loans.total_borrowed) > 0) && (
        <section className="card flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>{d.dashboard.loansSummary}</h2>
            <p className="hint">
              {d.dashboard.owedToYou}: <b className="text-birr">{formatMoney(loans.total_lent, cur)}</b>
              {' · '}
              {d.dashboard.youOwe}: <b className="text-spend">{formatMoney(loans.total_borrowed, cur)}</b>
            </p>
          </div>
          <Link href="/loans" className="btn-soft">{d.dashboard.manageLoans}</Link>
        </section>
      )}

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
              <b className="whitespace-nowrap tabular-nums">{formatMoney(a.balance, cur)}</b>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid items-start gap-3 lg:grid-cols-[1.05fr_1.5fr]">
        <div className="card">
          <h2 className="mb-3">{d.dashboard.addTransaction}</h2>
          <TransactionForm accounts={lists.accounts} categories={lists.categories} today={today} currency={cur} locale={locale} calendar={calendar} defaultDailyRate={profile.default_daily_rate} />
        </div>
        <div className="card">
          <div className="flex items-center justify-between">
            <h2>{d.dashboard.recentActivity}</h2>
            <Link href="/transactions" className="text-sm font-bold text-birr">{d.dashboard.seeAll}</Link>
          </div>
          <TxList items={recent.data as Tx[]} {...lists} currency={cur} locale={locale} calendar={calendar} />
        </div>
      </section>

      <Suspense fallback={<ChartsSkeleton />}>
        <DashboardCharts today={today} cur={cur} locale={locale} calendar={calendar} />
      </Suspense>
    </>
  );
}

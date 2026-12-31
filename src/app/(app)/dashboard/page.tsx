import Link from 'next/link';
import { Suspense } from 'react';
import { confirmRecurring, skipRecurring } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { Breakdown, IncomeExpense, type Month } from '@/components/Charts';
import { ChartsSkeleton } from '@/components/Skeletons';
import { TxList } from '@/components/TxList';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate, formatFullDate, isDate, monthEnd, monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, ethiopianToGregorian, formatEthMonthLabel, isoToJdn, jdnToIso, type CalendarMode } from '@/lib/ethiopian';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { filteredTransactions, loadLists, type LoanBalance, type RecurringRule, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Dashboard' };

function getMonthContext(anchorIso: string, today: string, calendar: CalendarMode, locale: Locale) {
  if (calendar === 'ethiopian') {
    const cur = ethPeriodBounds(anchorIso);
    const prev = ethPeriodBounds(jdnToIso(isoToJdn(cur.start) - 1));
    const todayEth = ethPeriodBounds(today);
    const nextStart = cur.month === 12
      ? ethiopianToGregorian(cur.year + 1, 1, 1)!
      : ethiopianToGregorian(cur.year, cur.month + 1, 1)!;
    const isCurrent = cur.start === todayEth.start;
    return {
      start: cur.start,
      end: cur.end,
      prevStart: prev.start,
      prevEnd: prev.end,
      prevAnchor: prev.start,
      nextAnchor: nextStart <= todayEth.start ? nextStart : null,
      isCurrent,
      label: formatEthMonthLabel(cur.year, cur.month, locale),
      prevLabel: formatEthMonthLabel(prev.year, prev.month, locale),
    };
  }

  const start = monthStart(anchorIso);
  const end = monthEnd(anchorIso);
  const prevEnd = jdnToIso(isoToJdn(start) - 1);
  const prevStart = monthStart(prevEnd);
  const y = Number(start.slice(0, 4));
  const m = Number(start.slice(5, 7));
  const nextStart = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const todayStart = monthStart(today);
  const fmtMonth = (iso: string) =>
    new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(iso + 'T00:00:00Z'));

  return {
    start,
    end,
    prevStart,
    prevEnd,
    prevAnchor: prevStart,
    nextAnchor: nextStart <= todayStart ? nextStart : null,
    isCurrent: start === todayStart,
    label: fmtMonth(start),
    prevLabel: fmtMonth(prevStart),
  };
}

async function DashboardCharts({
  periodStart,
  periodEnd,
  cur,
  locale,
  calendar,
}: {
  periodStart: string;
  periodEnd: string;
  cur: string;
  locale: Locale;
  calendar: CalendarMode;
}) {
  const { supabase } = await requireUser();
  const d = getDict(locale);

  const [spending, months] = await Promise.all([
    supabase.rpc('category_spending', { p_from: periodStart, p_to: periodEnd }),
    calendar === 'ethiopian'
      ? supabase.rpc('eth_monthly_report', { p_today: periodEnd, p_months: 6 })
      : supabase.rpc('monthly_report', { p_today: periodEnd, p_months: 6 }),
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

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const p = await searchParams;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO(), cur = profile.preferred_currency;
  const anchor = p.month && isDate(p.month) && p.month <= today ? p.month : today;
  const ctx = getMonthContext(anchor, today, calendar, locale);

  const soonRecurringLimit = jdnToIso(isoToJdn(today) + 3);
  const soonLoanLimit = jdnToIso(isoToJdn(today) + 7);
  const yesterday = jdnToIso(isoToJdn(today) - 1);

  const [lists, totals, periodRes, todayRes, dailyRes, safeRes, recent, dueRes, dueLoansRes, nwRes] = await Promise.all([
    loadLists(supabase),
    (calendar === 'ethiopian'
      ? supabase.rpc('eth_dashboard_totals', { p_date: today })
      : supabase.rpc('dashboard_totals', { p_month: monthStart(today) })
    ).single(),
    supabase.rpc('period_totals', {
      p_from: ctx.start,
      p_to: ctx.end,
      p_prev_from: ctx.prevStart,
      p_prev_to: ctx.prevEnd,
    }).single(),
    supabase.rpc('period_totals', {
      p_from: today,
      p_to: today,
      p_prev_from: yesterday,
      p_prev_to: yesterday,
    }).single(),
    supabase.rpc('daily_spending', {
      p_from: ctx.start,
      p_to: ctx.end,
    }),
    ctx.isCurrent
      ? supabase.rpc('safe_to_spend_today', { p_from: ctx.start, p_to: ctx.end, p_today: today }).single()
      : Promise.resolve({ data: null, error: null }),
    filteredTransactions(supabase, {}).limit(6),
    supabase.from('recurring_transactions').select('*').eq('active', true).lte('next_due_date', soonRecurringLimit).order('next_due_date'),
    supabase.from('loan_balances').select('*').neq('status', 'paid').not('due_date', 'is', null).lte('due_date', soonLoanLimit).order('due_date'),
    supabase.rpc('net_worth_summary').single(),
  ]);
  if (totals.error || periodRes.error || recent.error) throw new Error('Could not load the dashboard.');

  const t = totals.data as Record<'total_balance' | 'income' | 'expense' | 'month_income' | 'month_expense', number>;
  const pt = periodRes.data as { income: number; expense: number; prev_income: number; prev_expense: number };
  const todayExp = (todayRes.data as { expense: number } | null)?.expense ?? 0;
  const dailyRows = (!dailyRes.error && Array.isArray(dailyRes.data) ? dailyRes.data : []) as Array<{ day: string; total: number }>;
  const safeData = !safeRes.error && safeRes.data
    ? (safeRes.data as {
        has_plan: boolean;
        needs_wants_allocation: number;
        spent_before_today: number;
        spent_today: number;
        unpaid_bills: number;
        days_left: number;
        start_of_today: number;
        left_today: number;
        over_by: number;
      })
    : null;
  const nw = (nwRes.data ?? {
    available_balance: t.total_balance,
    owed_to_me: 0,
    i_owe: 0,
    net_worth: t.total_balance,
  }) as { available_balance: number; owed_to_me: number; i_owe: number; net_worth: number };
  const dueItems = (dueRes.data ?? []) as RecurringRule[];
  const dueLoans = (dueLoansRes.data ?? []) as LoanBalance[];

  const curExp = Number(pt.expense);
  const prevExp = Number(pt.prev_expense);
  const deltaPct = prevExp > 0 ? Math.round(((curExp - prevExp) / prevExp) * 100) : null;
  const compareNote = deltaPct !== null
    ? fmt(d.dashboard.vsPrevMonth, { sign: deltaPct > 0 ? '+' : '', pct: deltaPct, prev: ctx.prevLabel })
    : fmt(d.dashboard.noPrevData, { prev: ctx.prevLabel });

  const stats = [
    [d.dashboard.received, t.income, d.dashboard.allIncome, 'text-birr', false],
    [d.dashboard.spent, t.expense, d.dashboard.allExpenses, 'text-spend', false],
    [
      ctx.isCurrent ? d.dashboard.thisMonthSpent : fmt(d.dashboard.spendingForMonth, { month: ctx.label }),
      pt.expense,
      `${ctx.isCurrent ? `${fmt(d.dashboard.todaySpent, { amount: formatMoney(todayExp, cur) })} · ` : ''}${fmt(d.dashboard.monthIncomeNote, { amount: formatMoney(pt.income, cur) })} · ${compareNote}`,
      '',
      true,
    ],
  ] as const;
  const open = lists.accounts.filter((a) => !a.archived_at);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>{d.dashboard.title}</h1>
          <p className="hint">{formatFullDate(today, calendar, locale)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={`/dashboard?month=${ctx.prevAnchor}`} className="btn-soft px-3! py-1.5! text-xs!">
            ← {d.dashboard.prevMonth}
          </Link>
          <span className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-bold text-ink">
            {ctx.label}
          </span>
          {ctx.nextAnchor ? (
            <Link href={`/dashboard?month=${ctx.nextAnchor}`} className="btn-soft px-3! py-1.5! text-xs!">
              {d.dashboard.nextMonth} →
            </Link>
          ) : (
            <span aria-disabled="true" className="btn-soft cursor-not-allowed px-3! py-1.5! text-xs! opacity-45">
              {d.dashboard.nextMonth} →
            </span>
          )}
          {!ctx.isCurrent && (
            <Link href="/dashboard" className="btn px-3! py-1.5! text-xs!">{d.dashboard.thisMonth}</Link>
          )}
        </div>
      </div>

      {(dueItems.length > 0 || dueLoans.length > 0) && (
        <section className="card border-birr/30! bg-[#f2fbf7]! space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-deep">{d.dashboard.remindersTitle} ({dueItems.length + dueLoans.length})</h2>
            <div className="flex gap-3 text-sm font-bold text-birr">
              {dueItems.length > 0 && <Link href="/recurring">{d.nav.recurring}</Link>}
              {dueLoans.length > 0 && <Link href="/loans">{d.nav.loans}</Link>}
            </div>
          </div>
          <ul className="divide-y divide-birr/15">
            {dueItems.slice(0, 4).map((r) => {
              const diff = isoToJdn(r.next_due_date) - isoToJdn(today);
              const badge = diff < 0 ? d.dashboard.overdueBadge : diff === 0 ? d.dashboard.dueTodayBadge : fmt(d.dashboard.dueInDaysBadge, { n: diff });
              const badgeCls = diff < 0 ? 'text-spend' : diff === 0 ? 'text-birr' : 'text-muted';
              return (
                <li key={`rec-${r.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {r.description}{' '}
                      <span className={`text-xs font-bold ${badgeCls}`}>({badge})</span>
                    </p>
                    <p className="hint">{formatDisplayDate(r.next_due_date, calendar, locale)} · <span className="amt">{formatMoney(r.amount, cur)}{Number(r.fee) > 0 ? ` + ${formatMoney(r.fee, cur)}` : ''}</span></p>
                  </div>
                  {diff <= 0 && (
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
                  )}
                </li>
              );
            })}
            {dueLoans.slice(0, 4).map((l) => {
              const diff = isoToJdn(l.due_date!) - isoToJdn(today);
              const badge = diff < 0 ? d.dashboard.overdueBadge : diff === 0 ? d.dashboard.dueTodayBadge : fmt(d.dashboard.dueInDaysBadge, { n: diff });
              const badgeCls = diff < 0 ? 'text-spend' : diff === 0 ? 'text-birr' : 'text-muted';
              return (
                <li key={`loan-${l.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {fmt(l.direction === 'lent' ? d.dashboard.loanLentReminder : d.dashboard.loanBorrowedReminder, { name: l.counterparty })}{' '}
                      <span className={`text-xs font-bold ${badgeCls}`}>({badge})</span>
                    </p>
                    <p className="hint">{formatDisplayDate(l.due_date!, calendar, locale)} · <span className="amt">{formatMoney(l.remaining, cur)}</span></p>
                  </div>
                  <Link href="/loans" className="btn-soft px-3! py-1.5! text-xs!">{d.nav.loans}</Link>
                </li>
              );
            })}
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
        {stats.map(([label, value, note, color, blurNote]) => (
          <div key={label} className="card last:col-span-2 lg:last:col-span-1">
            <p className="text-xs text-muted">{label}</p>
            <p className={`metric amt ${color}`}>{formatMoney(value, cur)}</p>
            <p className={`hint ${blurNote ? 'amt' : ''}`}>{note}</p>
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

      {ctx.isCurrent && safeData && (
        <section className="card space-y-2">
          {safeData.has_plan ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-muted">{d.dashboard.safeToSpendTitle}</p>
                  <p className={`metric amt mt-0.5! ${Number(safeData.over_by) > 0 ? 'text-spend' : 'text-birr'}`}>
                    {formatMoney(safeData.left_today, cur)}
                  </p>
                  <p className="hint amt mt-1">
                    {fmt(d.dashboard.safeToSpendStart, {
                      amount: formatMoney(safeData.start_of_today, cur),
                      spent: formatMoney(safeData.spent_today, cur),
                    })}
                    {Number(safeData.over_by) > 0 && (
                      <span className="ml-2 font-bold text-spend">
                        · {fmt(d.dashboard.safeToSpendOver, { amount: formatMoney(safeData.over_by, cur) })}
                      </span>
                    )}
                  </p>
                </div>
                <Link href="/budgets" className="btn-soft text-xs!">{d.nav.budgets}</Link>
              </div>
              <details>
                <summary className="cursor-pointer text-xs font-bold text-birr">{d.dashboard.safeToSpendExplain}</summary>
                <p className="hint amt mt-1.5">
                  {fmt(d.dashboard.safeToSpendFormula, {
                    alloc: formatMoney(safeData.needs_wants_allocation, cur),
                    before: formatMoney(safeData.spent_before_today, cur),
                    bills: formatMoney(safeData.unpaid_bills, cur),
                    days: safeData.days_left,
                    start: formatMoney(safeData.start_of_today, cur),
                    today: formatMoney(safeData.spent_today, cur),
                  })}
                </p>
              </details>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-muted">{d.dashboard.safeToSpendTitle}</p>
                <p className="hint mt-1">{d.dashboard.safeToSpendNoPlan}</p>
              </div>
              <Link href="/budgets" className="btn text-xs!">{d.dashboard.safeToSpendChoosePlan}</Link>
            </div>
          )}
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
        <DashboardCharts periodStart={ctx.start} periodEnd={ctx.end} cur={cur} locale={locale} calendar={calendar} />
      </Suspense>

      {dailyRows.length > 0 && (() => {
        const maxDay = Math.max(1, ...dailyRows.map((r) => Number(r.total)));
        return (
          <section className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2>{d.dashboard.dailySpendingTitle}</h2>
              <span className="hint">{ctx.label}</span>
            </div>
            <ul className="space-y-2.5">
              {dailyRows.map((r) => (
                <li key={r.day}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="font-semibold">{formatDisplayDate(r.day, calendar, locale)}</span>
                    <span className="amt font-bold tabular-nums text-spend">{formatMoney(r.total, cur)}</span>
                  </div>
                  <div className="bar">
                    <div className="h-full bg-spend" style={{ width: `${(Number(r.total) / maxDay) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}
    </>
  );
}

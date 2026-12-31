import Link from 'next/link';
import { BalanceTrend, Breakdown, IncomeExpense, type Month } from '@/components/Charts';
import { DateField } from '@/components/DateField';
import { requireUser } from '@/lib/auth';
import { isDate, monthLabel, todayISO } from '@/lib/dates';
import { ethPeriodBounds, ethiopianToGregorian, formatEthMonthLabel, gregorianToEthiopian } from '@/lib/ethiopian';
import { getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';

export const metadata = { title: 'Reports' };

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const p = await searchParams;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO(), cur = profile.preferred_currency;
  const defaultFrom = calendar === 'ethiopian'
    ? ethiopianToGregorian(gregorianToEthiopian(today).year, 1, 1) ?? (today.slice(0, 4) + '-01-01')
    : today.slice(0, 4) + '-01-01';
  const from = p.from && isDate(p.from) ? p.from : defaultFrom;
  const to = p.to && isDate(p.to) ? p.to : today;

  const [months, spending] = await Promise.all([
    calendar === 'ethiopian'
      ? supabase.rpc('eth_monthly_report', { p_today: today, p_months: 12 })
      : supabase.rpc('monthly_report', { p_today: today, p_months: 12 }),
    supabase.rpc('category_spending', { p_from: from, p_to: to }),
  ]);
  if (months.error || spending.error) throw new Error('Could not load reports.');
  const rows = months.data as Month[];
  const currentEth = calendar === 'ethiopian' ? ethPeriodBounds(today) : null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>{d.reports.title}</h1>
          {currentEth && <p className="hint">{d.reports.ethNote}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/reports/statement?month=${today}`} className="btn-soft">{d.reports.monthlyStatement}</Link>
          <a href="/transactions/export" className="btn-soft">{d.tx.exportCsv}</a>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card">
          <h2>{d.reports.incomeAndExpenses}</h2>
          <IncomeExpense months={rows} currency={cur} locale={locale} calendar={calendar} />
        </div>
        <div className="card">
          <h2>{d.reports.balanceTrend}</h2>
          <BalanceTrend months={rows} />
          <p className="hint">{d.reports.balanceTrendHint}</p>
        </div>
      </div>
      <div className="card">
        <h2>{d.reports.spendingByCategory}</h2>
        <form className="mt-3 grid grid-cols-1 gap-3 sm:max-w-2xl sm:grid-cols-[1fr_1fr_auto]">
          <DateField name="from" label={d.common.from} calendar={calendar} locale={locale} defaultValue={from} />
          <DateField name="to" label={d.common.to} calendar={calendar} locale={locale} defaultValue={to} />
          <button className="btn self-end">{d.common.show}</button>
        </form>
        <Breakdown rows={spending.data} currency={cur} locale={locale} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[480px] text-right text-sm tabular-nums">
          <thead>
            <tr className="text-muted">
              <th className="py-2 text-left">{d.reports.month}</th>
              <th>{d.reports.income}</th>
              <th>{d.reports.expenses}</th>
              <th>{d.reports.closingBalance}</th>
            </tr>
          </thead>
          <tbody>
            {[...rows].reverse().map((m) => (
              <tr key={m.month} className="border-t border-line">
                <td className="py-2 text-left font-semibold">
                  {calendar === 'ethiopian' && m.eth_year && m.eth_month
                    ? formatEthMonthLabel(m.eth_year, m.eth_month, locale)
                    : monthLabel(m.month, locale)}
                </td>
                <td className="amt">{formatMoney(m.income, cur)}</td>
                <td className="amt">{formatMoney(m.expense, cur)}</td>
                <td className="amt">{formatMoney(m.closing_balance, cur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

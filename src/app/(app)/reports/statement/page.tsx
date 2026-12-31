import Link from 'next/link';
import { PrintButton } from '@/components/PrintButton';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate, isDate, monthEnd, monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, ethiopianToGregorian, formatEthMonthLabel, isoToJdn, jdnToIso } from '@/lib/ethiopian';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { filteredTransactions, loadLists, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Monthly statement' };

function getStatementPeriod(anchorIso: string, today: string, calendar: 'gregorian' | 'ethiopian', locale: 'en' | 'am') {
  if (calendar === 'ethiopian') {
    const cur = ethPeriodBounds(anchorIso);
    const prev = ethPeriodBounds(jdnToIso(isoToJdn(cur.start) - 1));
    const todayEth = ethPeriodBounds(today);
    const nextStart = cur.month === 12
      ? ethiopianToGregorian(cur.year + 1, 1, 1)!
      : ethiopianToGregorian(cur.year, cur.month + 1, 1)!;
    return {
      start: cur.start,
      end: cur.end,
      prevAnchor: prev.start,
      nextAnchor: nextStart <= todayEth.start ? nextStart : null,
      label: formatEthMonthLabel(cur.year, cur.month, locale),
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
  const label = new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(start + 'T00:00:00Z'));
  return {
    start,
    end,
    prevAnchor: prevStart,
    nextAnchor: nextStart <= todayStart ? nextStart : null,
    label,
  };
}

export default async function MonthlyStatement({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const p = await searchParams;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const cur = profile.preferred_currency;
  const anchor = p.month && isDate(p.month) && p.month <= today ? p.month : today;
  const ctx = getStatementPeriod(anchor, today, calendar, locale);

  const [lists, totalsRes, catsRes, txRes] = await Promise.all([
    loadLists(supabase),
    supabase.rpc('period_totals', {
      p_from: ctx.start,
      p_to: ctx.end,
      p_prev_from: ctx.start,
      p_prev_to: ctx.end,
    }).single(),
    supabase.rpc('category_spending', { p_from: ctx.start, p_to: ctx.end }),
    filteredTransactions(supabase, { from: ctx.start, to: ctx.end }).limit(500),
  ]);
  if (totalsRes.error || catsRes.error || txRes.error) throw new Error('Could not load statement.');

  const totals = totalsRes.data as { income: number; expense: number };
  const cats = (catsRes.data ?? []) as Array<{ name: string; total: number }>;
  const txs = (txRes.data ?? []) as Tx[];
  const accMap = new Map(lists.accounts.map((a) => [a.id, a.account_name]));
  const catMap = new Map(lists.categories.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reports" className="btn-soft">{d.common.back}</Link>
          <Link href={`/reports/statement?month=${ctx.prevAnchor}`} className="btn-soft px-3! py-2! text-xs!">
            ← {d.dashboard.prevMonth}
          </Link>
          {ctx.nextAnchor && (
            <Link href={`/reports/statement?month=${ctx.nextAnchor}`} className="btn-soft px-3! py-2! text-xs!">
              {d.dashboard.nextMonth} →
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/transactions/export?from=${ctx.start}&to=${ctx.end}`} className="btn-soft">
            {d.tx.exportCsv}
          </a>
          <PrintButton label={d.reports.printPdf} />
        </div>
      </div>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-birr">MyBirr</p>
            <h1>{fmt(d.reports.statementTitle, { month: ctx.label })}</h1>
            <p className="hint">
              {formatDisplayDate(ctx.start, calendar, locale)} – {formatDisplayDate(ctx.end, calendar, locale)}
            </p>
          </div>
          <div className="text-right text-xs text-muted">
            <p className="font-bold text-ink">{profile.full_name || profile.email}</p>
            <p>{formatDisplayDate(today, calendar, locale)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-line p-3">
            <p className="text-xs text-muted">{d.reports.income}</p>
            <p className="metric text-birr">{formatMoney(totals.income, cur)}</p>
          </div>
          <div className="rounded-xl border border-line p-3">
            <p className="text-xs text-muted">{d.reports.expensesAndFees}</p>
            <p className="metric text-spend">{formatMoney(totals.expense, cur)}</p>
          </div>
        </div>
      </section>

      <section className="card space-y-2">
        <h2>{d.reports.spendingByCategory}</h2>
        {cats.length === 0 ? (
          <p className="empty">{d.reports.noSpending}</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2">{d.common.category}</th>
                <th className="py-2 text-right">{d.common.amount}</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.name} className="border-b border-line/60">
                  <td className="py-1.5 font-semibold">{c.name === 'Transfer fees' ? d.reports.transferFees : c.name}</td>
                  <td className="py-1.5 text-right">{formatMoney(c.total, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card overflow-x-auto space-y-2">
        <h2>{d.nav.transactions} ({txs.length})</h2>
        {txs.length === 0 ? (
          <p className="empty">{d.tx.noMatches}</p>
        ) : (
          <table className="w-full min-w-[520px] text-xs sm:text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="py-2">{d.common.date}</th>
                <th className="py-2">{d.common.description}</th>
                <th className="py-2">{d.common.category}</th>
                <th className="py-2">{d.common.account}</th>
                <th className="py-2 text-right">{d.common.amount}</th>
                <th className="py-2 text-right">{d.common.fee}</th>
              </tr>
            </thead>
            <tbody>
              {txs.map((t) => {
                const acc = accMap.get(t.account_id) ?? '';
                const dest = t.destination_account_id ? accMap.get(t.destination_account_id) : '';
                const cat = t.category_id ? catMap.get(t.category_id) : d.types[t.transaction_type];
                return (
                  <tr key={t.id} className="border-b border-line/60">
                    <td className="py-1.5 whitespace-nowrap">{formatDisplayDate(t.transaction_date, calendar, locale)}</td>
                    <td className="py-1.5 font-semibold">{t.description}</td>
                    <td className="py-1.5 text-muted">{cat}</td>
                    <td className="py-1.5 text-muted">{dest ? `${acc} → ${dest}` : acc}</td>
                    <td className={`py-1.5 text-right font-bold ${t.transaction_type === 'income' ? 'text-birr' : t.transaction_type === 'expense' ? 'text-spend' : 'text-move'}`}>
                      {t.transaction_type === 'income' ? '+' : t.transaction_type === 'expense' ? '-' : ''}{formatMoney(t.amount, cur)}
                    </td>
                    <td className="py-1.5 text-right text-muted">{Number(t.fee) > 0 ? formatMoney(t.fee, cur) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

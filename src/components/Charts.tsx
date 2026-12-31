import { formatChartMonth } from '@/lib/dates';
import type { CalendarMode } from '@/lib/ethiopian';
import { getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';

export type Month = {
  month: string;
  period_end?: string;
  eth_year?: number;
  eth_month?: number;
  income: number;
  expense: number;
  closing_balance: number;
};

export function Breakdown({ rows, currency, locale = 'en' }: { rows: { name: string; total: number }[]; currency: string; locale?: Locale }) {
  const d = getDict(locale);
  if (!rows.length) return <p className="empty">{d.reports.noSpending}</p>;
  const sum = rows.reduce((s, r) => s + Number(r.total), 0); // proportions only
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((r) => {
        const displayName = r.name === 'Transfer fees' ? d.reports.transferFees : r.name;
        return (
          <li key={r.name}>
            <div className="mb-1 flex justify-between gap-2 text-sm">
              <span className="font-semibold">{displayName}</span>
              <span className="amt tabular-nums">{formatMoney(r.total, currency)}</span>
            </div>
            <div className="bar"><div className="h-full bg-spend" style={{ width: `${(Number(r.total) / sum) * 100}%` }} /></div>
          </li>
        );
      })}
    </ul>
  );
}

export function IncomeExpense({
  months,
  currency,
  locale = 'en',
  calendar = 'gregorian',
}: {
  months: Month[];
  currency: string;
  locale?: Locale;
  calendar?: CalendarMode;
}) {
  const d = getDict(locale);
  const hasAny = months.some((m) => Number(m.income) > 0 || Number(m.expense) > 0);
  if (!hasAny) return <p className="empty">{d.reports.noSpending}</p>;
  const max = Math.max(1, ...months.flatMap((m) => [Number(m.income), Number(m.expense)]));
  return (
    <div className="mt-4">
      <div className="overflow-x-auto pb-1">
        <div className={months.length > 6 ? 'min-w-[440px] sm:min-w-0' : ''}>
          <div className="flex h-40 items-end gap-1.5" aria-hidden="true">
            {months.map((m) => {
              const inc = Number(m.income);
              const exp = Number(m.expense);
              return (
                <div key={m.month} className="flex h-full flex-1 items-end justify-center gap-0.5">
                  <div
                    className={`w-2/5 rounded-t bg-birr ${inc > 0 ? 'min-h-[3px]' : ''}`}
                    style={{ height: `${(inc / max) * 100}%` }}
                    title={`${d.reports.income} ${formatMoney(m.income, currency)}`}
                  />
                  <div
                    className={`w-2/5 rounded-t bg-spend ${exp > 0 ? 'min-h-[3px]' : ''}`}
                    style={{ height: `${(exp / max) * 100}%` }}
                    title={`${d.reports.expenses} ${formatMoney(m.expense, currency)}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5 text-center text-[10px] text-muted sm:text-[11px]">
            {months.map((m) => (
              <span key={m.month} className="flex-1 whitespace-nowrap">
                {formatChartMonth(m, calendar, locale)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="hint mt-2">
        <span className="font-bold text-birr">{d.reports.chartLegendGreen}</span>{d.reports.chartLegendIsIncome}
        <span className="font-bold text-spend">{d.reports.chartLegendRed}</span>{d.reports.chartLegendIsExpenses}
      </p>
    </div>
  );
}

export function BalanceTrend({ months }: { months: Month[] }) {
  const v = months.map((m) => Number(m.closing_balance));
  const min = Math.min(0, ...v), range = Math.max(...v, 1) - min;
  const points = v.map((n, i) => `${(i / Math.max(1, v.length - 1)) * 300},${95 - ((n - min) / range) * 90}`).join(' ');
  return (
    <svg viewBox="-3 0 306 100" className="mt-3 h-40 w-full" preserveAspectRatio="none" role="img" aria-label="Month-end balance over time. Values are listed in the table below.">
      <polyline points={points} fill="none" stroke="#16845b" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

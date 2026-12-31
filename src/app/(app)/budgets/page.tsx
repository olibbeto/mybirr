import Link from 'next/link';
import { addCategory, deleteBudget, rolloverBudgetToGoal, saveBudget, updateCategoryBucket } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { Breakdown } from '@/components/Charts';
import { SmartBudgetPlanner } from '@/components/SmartBudgetPlanner';
import { requireUser } from '@/lib/auth';
import {
  calculatePlanAllocations,
  generateMoneyInsights,
  recommendMethod,
  type BudgetPlan,
  type FinancialSnapshot,
} from '@/lib/budget-planner';
import { formatDisplayDate, monthEnd, monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, formatEthMonthLabel, isoToJdn, jdnToIso } from '@/lib/ethiopian';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Budgets' };

type ProgressRow = {
  category_id: string;
  name: string;
  budget_bucket: 'needs' | 'wants' | 'savings' | 'debt';
  monthly_limit: number;
  period_limit: number;
  spent: number;
};

type SummaryRow = {
  period_income: number;
  period_expense: number;
  prev_income: number;
  prev_expense: number;
  needs_spent: number;
  wants_spent: number;
  recurring_monthly_obligations: number;
  open_debt: number;
  total_goal_saved: number;
  total_goal_target: number;
};

const DEFAULT_PLAN: BudgetPlan = {
  method: '50_30_20',
  period_type: 'monthly',
  custom_start: null,
  custom_end: null,
  expected_income: 0,
  needs_pct: 50,
  wants_pct: 30,
  savings_pct: 20,
  debt_pct: 0,
};

function computePeriodRange(plan: BudgetPlan, today: string, calendar: 'gregorian' | 'ethiopian') {
  if (plan.period_type === 'daily') {
    const prevDay = jdnToIso(isoToJdn(today) - 1);
    return { from: today, to: today, prevFrom: prevDay, prevTo: prevDay, scale: 1 / 30, ethLabel: null as string | null };
  }
  if (plan.period_type === 'weekly') {
    const dt = new Date(today + 'T00:00:00Z');
    const dow = dt.getUTCDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    const from = jdnToIso(isoToJdn(today) + diff);
    const to = jdnToIso(isoToJdn(from) + 6);
    const prevFrom = jdnToIso(isoToJdn(from) - 7);
    const prevTo = jdnToIso(isoToJdn(from) - 1);
    return { from, to, prevFrom, prevTo, scale: 7 / 30, ethLabel: null as string | null };
  }
  if (plan.period_type === 'custom' && plan.custom_start && plan.custom_end && plan.custom_end >= plan.custom_start) {
    const days = Math.max(1, isoToJdn(plan.custom_end) - isoToJdn(plan.custom_start) + 1);
    const prevTo = jdnToIso(isoToJdn(plan.custom_start) - 1);
    const prevFrom = jdnToIso(isoToJdn(prevTo) - days + 1);
    return { from: plan.custom_start, to: plan.custom_end, prevFrom, prevTo, scale: days / 30, ethLabel: null as string | null };
  }
  if (calendar === 'ethiopian') {
    const cur = ethPeriodBounds(today);
    const prev = ethPeriodBounds(jdnToIso(isoToJdn(cur.start) - 1));
    return { from: cur.start, to: cur.end, prevFrom: prev.start, prevTo: prev.end, scale: 1, ethLabel: `${cur.year}-${cur.month}` };
  }
  const from = monthStart(today);
  const to = monthEnd(today);
  const prevEnd = jdnToIso(isoToJdn(from) - 1);
  const prevFrom = monthStart(prevEnd);
  return { from, to, prevFrom, prevTo: prevEnd, scale: 1, ethLabel: null as string | null };
}

export default async function Budgets() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const cur = profile.preferred_currency;

  const [lists, planRes] = await Promise.all([
    loadLists(supabase),
    supabase.from('budget_plans').select('*').maybeSingle(),
  ]);

  const plan: BudgetPlan = planRes.data ? {
    method: planRes.data.method,
    period_type: planRes.data.period_type,
    custom_start: planRes.data.custom_start,
    custom_end: planRes.data.custom_end,
    expected_income: Number(planRes.data.expected_income ?? 0),
    needs_pct: Number(planRes.data.needs_pct ?? 50),
    wants_pct: Number(planRes.data.wants_pct ?? 30),
    savings_pct: Number(planRes.data.savings_pct ?? 20),
    debt_pct: Number(planRes.data.debt_pct ?? 0),
  } : DEFAULT_PLAN;

  const range = computePeriodRange(plan, today, calendar);

  const prevPeriod = calendar === 'ethiopian'
    ? (() => {
        const curEth = ethPeriodBounds(today);
        const prev = ethPeriodBounds(jdnToIso(isoToJdn(curEth.start) - 1));
        return { key: `eth-${prev.year}-${prev.month}`, from: prev.start, to: prev.end, label: formatEthMonthLabel(prev.year, prev.month, locale) };
      })()
    : (() => {
        const prevEnd = jdnToIso(isoToJdn(monthStart(today)) - 1);
        const prevStart = monthStart(prevEnd);
        const label = new Intl.DateTimeFormat(locale === 'am' ? 'am-ET' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
          .format(new Date(prevStart + 'T00:00:00Z'));
        return { key: prevStart.slice(0, 7), from: prevStart, to: prevEnd, label };
      })();

  const [progressRes, summaryRes, spendingRes, prevSummaryRes, goalsRes, rolloverRes] = await Promise.all([
    supabase.rpc('budget_period_progress', { p_from: range.from, p_to: range.to, p_scale: range.scale }),
    supabase.rpc('budget_period_summary', { p_from: range.from, p_to: range.to, p_prev_from: range.prevFrom, p_prev_to: range.prevTo }).single(),
    supabase.rpc('category_spending', { p_from: range.from, p_to: range.to }),
    planRes.data
      ? supabase.rpc('budget_period_summary', { p_from: prevPeriod.from, p_to: prevPeriod.to, p_prev_from: prevPeriod.from, p_prev_to: prevPeriod.to }).single()
      : Promise.resolve({ data: null, error: null }),
    supabase.from('savings_goals').select('id,goal_name').order('created_at'),
    supabase.from('budget_rollovers').select('id').eq('period_key', prevPeriod.key).maybeSingle(),
  ]);
  if (progressRes.error || summaryRes.error || spendingRes.error) {
    throw new Error('Could not load budgets.');
  }

  const prevSum = prevSummaryRes.data as SummaryRow | null;
  const prevAlloc = prevSum
    ? Math.round(Math.max(0, Number(prevSum.period_income) + plan.expected_income) * ((plan.needs_pct + plan.wants_pct) / 100) * 100) / 100
    : 0;
  const prevSpent = prevSum ? Number(prevSum.needs_spent) + Number(prevSum.wants_spent) : 0;
  const prevLeftover = Math.round((prevAlloc - prevSpent) * 100) / 100;
  const goalsList = (goalsRes.data ?? []) as Array<{ id: string; goal_name: string }>;
  const canRollover = Boolean(planRes.data && !rolloverRes.error && !rolloverRes.data && prevLeftover > 0 && goalsList.length > 0);

  const progress = (progressRes.data ?? []) as ProgressRow[];
  const sum = summaryRes.data as SummaryRow;
  const topSpending = ((spendingRes.data ?? []) as Array<{ name: string; total: number }>).map((r) => ({
    name: r.name,
    total: Number(r.total),
  }));

  const allocatedTotal = progress.reduce((acc, r) => acc + Number(r.period_limit), 0);
  const snapshot: FinancialSnapshot = {
    periodIncome: Number(sum.period_income),
    expectedIncome: plan.expected_income,
    periodExpense: Number(sum.period_expense),
    prevIncome: Number(sum.prev_income),
    prevExpense: Number(sum.prev_expense),
    needsSpent: Number(sum.needs_spent),
    wantsSpent: Number(sum.wants_spent),
    recurringObligations: Number(sum.recurring_monthly_obligations) * range.scale,
    openDebt: Number(sum.open_debt),
    totalGoalSaved: Number(sum.total_goal_saved),
    totalGoalTarget: Number(sum.total_goal_target),
    allocatedTotal,
    categories: progress.map((p) => ({
      category_id: p.category_id,
      name: p.name,
      budget_bucket: p.budget_bucket,
      period_limit: Number(p.period_limit),
      spent: Number(p.spent),
    })),
    topSpending,
  };

  const alloc = calculatePlanAllocations(plan, snapshot);
  const rec = recommendMethod(snapshot);
  const insights = generateMoneyInsights(snapshot, alloc);
  const expenseCats = lists.categories.filter((c) => c.category_type === 'expense');
  const ethPeriod = calendar === 'ethiopian' && plan.period_type === 'monthly' ? ethPeriodBounds(today) : null;

  const toneBadge = {
    good: 'border-birr/30 bg-[#f2fbf7] text-deep',
    warn: 'border-spend/30 bg-[#fff5f5] text-spend',
    info: 'border-line bg-page/70 text-ink',
  } as const;

  const formatInsightText = (item: typeof insights[number]) => {
    const vars: Record<string, string | number> = { ...item.vars };
    for (const moneyKey of ['income', 'savings', 'over', 'remaining', 'amount', 'saved', 'target']) {
      if (typeof vars[moneyKey] === 'number') {
        vars[moneyKey] = formatMoney(vars[moneyKey], cur);
      }
    }
    return fmt(d.budgets.insights[item.key], vars);
  };

  const bucketLabel = (b?: string) =>
    b === 'wants' ? d.budgets.bucketWants : b === 'savings' ? d.budgets.bucketSavings : b === 'debt' ? d.budgets.bucketDebt : d.budgets.bucketNeeds;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>{d.budgets.title}</h1>
          <p className="hint">
            {d.budgets.subtitle}
            {' · '}
            {formatDisplayDate(range.from, calendar, locale)} – {formatDisplayDate(range.to, calendar, locale)}
            {ethPeriod && ` (${formatEthMonthLabel(ethPeriod.year, ethPeriod.month, locale)})`}
          </p>
        </div>
        <Link href="/goals" className="btn-soft">{d.nav.goals}</Link>
      </div>

      {/* KPI Dashboard */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card">
          <p className="text-xs text-muted">{d.budgets.kpiIncome}</p>
          <p className="metric amt text-birr">{formatMoney(alloc.effectiveIncome, cur)}</p>
          <p className="hint amt">
            {fmt(d.budgets.kpiIncomeNote, {
              recorded: formatMoney(snapshot.periodIncome, cur),
              expected: formatMoney(plan.expected_income, cur),
            })}
          </p>
        </div>
        <div className="card">
          <p className="text-xs text-muted">{d.budgets.kpiExpenses}</p>
          <p className="metric amt text-spend">{formatMoney(snapshot.periodExpense, cur)}</p>
          <p className="hint amt">{fmt(d.budgets.kpiObligations, { amount: formatMoney(alloc.committedObligations, cur) })}</p>
        </div>
        <div className="card">
          <p className="text-xs text-muted">{d.budgets.kpiSuggestedSavings}</p>
          <p className="metric amt text-deep">{formatMoney(alloc.savingsAmount, cur)}</p>
          <p className="hint amt">{d.budgets.kpiActualSavings}: {formatMoney(alloc.actualSavingsEstimate, cur)}</p>
        </div>
        <div className="card">
          <p className="text-xs text-muted">{d.budgets.kpiRemainingBudget}</p>
          <p className={`metric amt ${alloc.remainingBudget < 0 ? 'text-spend' : ''}`}>
            {formatMoney(alloc.remainingBudget, cur)}
          </p>
          <p className="hint">{fmt(d.budgets.kpiUtilization, { pct: alloc.utilizationPct })}</p>
        </div>
      </section>

      {/* Smart Budget Planner (Active Plan + Change Plan toggle) */}
      <SmartBudgetPlanner
        initialPlan={plan}
        recommendedMethod={rec.method}
        recommendedReason={rec.reasonKey}
        snapshot={snapshot}
        categories={lists.categories}
        currency={cur}
        locale={locale}
        calendar={calendar}
        today={today}
        defaultDailyRate={profile.default_daily_rate}
      />

      {/* Category Budgets & Custom Limits */}
      {canRollover && (
        <section className="card border-birr/30! bg-[#f2fbf7]! space-y-3">
          <div>
            <h2 className="text-deep">{fmt(d.budgets.rolloverTitle, { month: prevPeriod.label })}</h2>
            <p className="hint amt mt-0.5">{fmt(d.budgets.rolloverAvailable, { month: prevPeriod.label, amount: formatMoney(prevLeftover, cur) })}</p>
          </div>
          <ActionForm action={rolloverBudgetToGoal} submit={d.budgets.rolloverSubmit} workingLabel={d.common.working}>
            <input type="hidden" name="period_key" value={prevPeriod.key} />
            <input type="hidden" name="from_date" value={prevPeriod.from} />
            <input type="hidden" name="to_date" value={prevPeriod.to} />
            <label>
              {d.budgets.rolloverGoalLabel}
              <select name="goal_id" required>
                {goalsList.map((g) => (
                  <option key={g.id} value={g.id}>{g.goal_name}</option>
                ))}
              </select>
            </label>
            <label>
              {fmt(d.budgets.rolloverAmountLabel, { cur })}
              <input
                name="amount"
                inputMode="decimal"
                required
                defaultValue={String(prevLeftover)}
                placeholder={String(prevLeftover)}
              />
            </label>
          </ActionForm>
          <p className="hint font-semibold text-deep/85!">{d.budgets.rolloverNoBalanceNote}</p>
        </section>
      )}

      <section className="space-y-3">
        <h2>{d.budgets.customSectionTitle}</h2>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <div className="card">
            <ActionForm action={saveBudget} submit={d.budgets.saveBudget} workingLabel={d.common.working} reset>
              <label>{d.common.category}
                <select name="category_id">
                  {expenseCats.map((c) => <option key={c.id} value={c.id}>{c.name} ({bucketLabel(c.budget_bucket)})</option>)}
                </select>
              </label>
              <label>{fmt(d.budgets.monthlyLimit, { cur })}<input name="amount" inputMode="decimal" required placeholder="3000" /></label>
            </ActionForm>
          </div>

          <div className="card">
            <ActionForm action={addCategory} submit={d.budgets.addCategoryBtn} workingLabel={d.common.working} reset>
              <input type="hidden" name="category_type" value="expense" />
              <label className="col-span-full">{d.budgets.newCategoryName}<input name="name" required maxLength={40} placeholder="e.g. Internet, Coffee, Family" /></label>
            </ActionForm>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {progress.map((b) => {
            const limit = Number(b.period_limit);
            const spent = Number(b.spent);
            const over = spent > limit;
            const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
            return (
              <div key={b.category_id} className="card space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2>{b.name}</h2>
                    <span className="hint">{bucketLabel(b.budget_bucket)}</span>
                  </div>
                  <ActionForm action={updateCategoryBucket} submit={d.common.save} workingLabel={d.common.working} className="flex items-center gap-1.5" buttonClass="btn-soft px-2.5! py-1! text-xs!">
                    <input type="hidden" name="category_id" value={b.category_id} />
                    <select name="budget_bucket" defaultValue={b.budget_bucket} aria-label={d.budgets.bucketLabel} className="w-auto! py-1! text-xs!">
                      <option value="needs">{d.budgets.bucketNeeds}</option>
                      <option value="wants">{d.budgets.bucketWants}</option>
                      <option value="savings">{d.budgets.bucketSavings}</option>
                      <option value="debt">{d.budgets.bucketDebt}</option>
                    </select>
                  </ActionForm>
                </div>
                <p className="amt tabular-nums">{fmt(d.budgets.of, { spent: formatMoney(spent, cur), limit: formatMoney(limit, cur) })}</p>
                <div className="bar"><div className={`h-full ${over ? 'bg-spend' : 'bg-birr'}`} style={{ width: `${Math.min(100, pct)}%` }} /></div>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-xs font-bold ${over ? 'text-spend' : 'text-muted'}`}>
                    {over ? d.budgets.overLimit : fmt(d.budgets.usedPct, { pct })}
                  </p>
                  <ActionForm
                    action={deleteBudget}
                    submit={d.common.remove}
                    workingLabel={d.common.working}
                    className="grid"
                    buttonClass="btn-soft px-2.5! py-1! text-xs!"
                    confirm={fmt(d.budgets.removeConfirm, { name: b.name })}
                  >
                    <input type="hidden" name="category_id" value={b.category_id} />
                  </ActionForm>
                </div>
              </div>
            );
          })}
        </div>
        {!progress.length && <p className="empty">{d.budgets.empty}</p>}
      </section>

      {/* Money Insights & Spending Breakdown */}
      <div className="grid items-start gap-3 lg:grid-cols-[1.3fr_1fr]">
        <section className="card space-y-3">
          <div>
            <h2>{d.budgets.insightsTitle}</h2>
            <p className="hint">{d.budgets.insightsSubtitle}</p>
          </div>
          <ul className="space-y-2">
            {insights.map((item) => (
              <li key={item.id} className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${toneBadge[item.tone]}`}>
                {formatInsightText(item)}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>{d.reports.spendingByCategory}</h2>
          <Breakdown rows={topSpending.slice(0, 6)} currency={cur} locale={locale} />
        </section>
      </div>

      {/* Financial Education Guides */}
      <section className="card space-y-3">
        <h2>{d.budgets.guidesTitle}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-line bg-page/50 p-3.5 space-y-1">
            <h3 className="text-sm font-bold text-deep">{d.budgets.guides.emergencyTitle}</h3>
            <p className="hint leading-relaxed">{d.budgets.guides.emergencyBody}</p>
          </div>
          <div className="rounded-xl border border-line bg-page/50 p-3.5 space-y-1">
            <h3 className="text-sm font-bold text-deep">{d.budgets.guides.sinkingTitle}</h3>
            <p className="hint leading-relaxed">{d.budgets.guides.sinkingBody}</p>
          </div>
          <div className="rounded-xl border border-line bg-page/50 p-3.5 space-y-1">
            <h3 className="text-sm font-bold text-deep">{d.budgets.guides.needsWantsTitle}</h3>
            <p className="hint leading-relaxed">{d.budgets.guides.needsWantsBody}</p>
          </div>
        </div>
      </section>
    </>
  );
}

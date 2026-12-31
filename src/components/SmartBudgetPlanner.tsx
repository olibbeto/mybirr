'use client';
import { startTransition, useActionState, useState } from 'react';
import { applySmartBudget, saveBudgetPlan } from '@/app/actions/data';
import type { State } from '@/app/actions/state';
import {
  BUDGET_METHODS,
  buildSuggestedCategoryLimits,
  calculatePlanAllocations,
  getMethodMeta,
  type BudgetMethodId,
  type BudgetPlan,
  type FinancialSnapshot,
  type PeriodType,
} from '@/lib/budget-planner';
import type { CalendarMode } from '@/lib/ethiopian';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Category } from '@/lib/transactions';
import { DateField } from './DateField';

export function SmartBudgetPlanner({
  initialPlan,
  recommendedMethod,
  recommendedReason,
  snapshot,
  categories,
  currency,
  locale,
  calendar,
  today,
  defaultDailyRate = null,
}: {
  initialPlan: BudgetPlan;
  recommendedMethod: BudgetMethodId;
  recommendedReason: 'debt' | 'tight' | 'zero_income' | 'goals' | 'balanced';
  snapshot: FinancialSnapshot;
  categories: Category[];
  currency: string;
  locale: Locale;
  calendar: CalendarMode;
  today: string;
  defaultDailyRate?: number | null;
}) {
  const d = getDict(locale);
  const [method, setMethod] = useState<BudgetMethodId>(initialPlan.method);
  const [periodType, setPeriodType] = useState<PeriodType>(initialPlan.period_type);
  const [customStart, setCustomStart] = useState(initialPlan.custom_start ?? today);
  const [customEnd, setCustomEnd] = useState(initialPlan.custom_end ?? today);
  const [expectedIncome, setExpectedIncome] = useState(String(initialPlan.expected_income || 0));
  const [estRate, setEstRate] = useState(defaultDailyRate ? String(defaultDailyRate) : '500');
  const [estDays, setEstDays] = useState(initialPlan.period_type === 'daily' ? '1' : initialPlan.period_type === 'weekly' ? '3' : '12');
  const [needsPct, setNeedsPct] = useState(initialPlan.needs_pct);
  const [wantsPct, setWantsPct] = useState(initialPlan.wants_pct);
  const [savingsPct, setSavingsPct] = useState(initialPlan.savings_pct);
  const [debtPct, setDebtPct] = useState(initialPlan.debt_pct);

  const [saveState, saveDispatch, saving] = useActionState<State, FormData>(saveBudgetPlan, {});
  const [applyState, applyDispatch, applying] = useActionState<State, FormData>(applySmartBudget, {});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showMethods, setShowMethods] = useState(false);

  const selectMethod = (id: BudgetMethodId) => {
    setMethod(id);
    if (id !== 'custom') {
      const m = getMethodMeta(id);
      setNeedsPct(m.needsPct);
      setWantsPct(m.wantsPct);
      setSavingsPct(m.savingsPct);
      setDebtPct(m.debtPct);
    }
  };

  const parsedExpected = Math.max(0, Number(expectedIncome.replace(/[,\s]/g, '')) || 0);
  const pctTotal = needsPct + wantsPct + savingsPct + debtPct;
  const pctInvalid = pctTotal > 100;

  const alloc = calculatePlanAllocations(
    { needs_pct: needsPct, wants_pct: wantsPct, savings_pct: savingsPct, debt_pct: debtPct, expected_income: parsedExpected },
    snapshot,
  );
  const suggestedLimits = buildSuggestedCategoryLimits(categories, alloc.effectiveIncome, { needs_pct: needsPct, wants_pct: wantsPct });

  const buildFormData = () => {
    const fd = new FormData();
    fd.set('method', method);
    fd.set('period_type', periodType);
    if (periodType === 'custom') {
      fd.set('custom_start', customStart);
      fd.set('custom_end', customEnd);
    }
    fd.set('expected_income', String(parsedExpected));
    fd.set('needs_pct', String(needsPct));
    fd.set('wants_pct', String(wantsPct));
    fd.set('savings_pct', String(savingsPct));
    fd.set('debt_pct', String(debtPct));
    fd.set('allocations_json', JSON.stringify(suggestedLimits.map(({ category_id, amount }) => ({ category_id, amount }))));
    return fd;
  };

  const statusMsg = applyState.error ?? saveState.error ?? applyState.ok ?? saveState.ok;
  const statusIsErr = Boolean(applyState.error ?? saveState.error);

  const existingByCat = new Map(snapshot.categories.map((c) => [c.category_id, c]));
  const changes = suggestedLimits
    .map((item) => {
      const prev = existingByCat.get(item.category_id);
      return prev && prev.period_limit > 0 && Math.abs(prev.period_limit - item.amount) >= 0.01
        ? { id: item.category_id, name: item.name, oldAmt: prev.period_limit, newAmt: item.amount }
        : null;
    })
    .filter((x): x is { id: string; name: string; oldAmt: number; newAmt: number } => x !== null);
  const newCount = suggestedLimits.filter((item) => !existingByCat.has(item.category_id)).length;

  const handleApplyClick = () => {
    if (changes.length > 0) {
      setConfirmOpen(true);
    } else {
      startTransition(() => applyDispatch(buildFormData()));
    }
  };

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-birr">{d.budgets.activePlanLabel}</p>
            <button
              type="button"
              aria-expanded={showMethods}
              onClick={() => setShowMethods((v) => !v)}
              className="cursor-pointer rounded-full border border-birr/35 bg-birr-soft/60 px-2.5 py-0.5 text-xs font-bold text-birr hover:bg-birr-soft"
            >
              {showMethods ? `${d.budgets.hidePlans} ▴` : `${d.budgets.changePlan} ▾`}
            </button>
          </div>
          <h2>{d.budgets.methods[method].name}</h2>
          <p className="hint">{d.budgets.methods[method].summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={d.budgets.periodTitle}>
            {(['daily', 'weekly', 'monthly', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={periodType === p}
                onClick={() => {
                  setPeriodType(p);
                  if (p === 'daily') setEstDays('1');
                  else if (p === 'weekly') setEstDays('3');
                  else if (p === 'monthly') setEstDays('12');
                }}
                className={`px-3! py-1.5! text-xs! ${periodType === p ? 'btn' : 'btn-soft'}`}
              >
                {p === 'daily' ? d.budgets.periodDaily : p === 'weekly' ? d.budgets.periodWeekly : p === 'monthly' ? d.budgets.periodMonthly : d.budgets.periodCustom}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Period custom dates + expected income + daily-rate estimator */}
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          {fmt(d.budgets.expectedIncomeLabel, { cur: currency })}
          <input
            inputMode="decimal"
            value={expectedIncome}
            onChange={(e) => setExpectedIncome(e.target.value)}
            placeholder="0"
          />
        </label>
        {periodType === 'custom' && (
          <>
            <DateField name="custom_start_ui" label={d.common.from} calendar={calendar} locale={locale} value={customStart} onChange={setCustomStart} />
            <DateField name="custom_end_ui" label={d.common.to} calendar={calendar} locale={locale} value={customEnd} onChange={setCustomEnd} />
          </>
        )}
      </div>

      {showMethods && (
        <div className="space-y-4 rounded-xl border border-line bg-page/40 p-3.5">
          <details className="rounded-xl border border-line bg-white px-3.5 py-2.5">
            <summary className="cursor-pointer text-xs font-bold text-birr">{d.budgets.dailyEstimatorToggle}</summary>
            <div className="mt-2.5 grid items-end gap-2.5 sm:grid-cols-[1fr_1fr_auto]">
              <label>
                {fmt(d.budgets.dailyRateShort, { cur: currency })}
                <input inputMode="decimal" value={estRate} onChange={(e) => setEstRate(e.target.value)} placeholder="500" />
              </label>
              <label>
                {d.budgets.dailyWorkdaysShort}
                <input type="number" min={0} max={31} value={estDays} onChange={(e) => setEstDays(e.target.value)} />
              </label>
              <button
                type="button"
                className="btn-soft text-xs!"
                onClick={() => {
                  const r = Math.max(0, Number(estRate.replace(/[,\s]/g, '')) || 0);
                  const days = Math.max(0, Number(estDays) || 0);
                  setExpectedIncome(String(Math.round(r * days * 100) / 100));
                }}
              >
                {fmt(d.budgets.applyDailyEstimate, {
                  total: formatMoney(
                    Math.round((Math.max(0, Number(estRate.replace(/[,\s]/g, '')) || 0)) * (Math.max(0, Number(estDays) || 0)) * 100) / 100,
                    currency,
                  ),
                })}
              </button>
            </div>
          </details>

          {/* Recommended banner */}
          <div className="rounded-xl border border-birr/30 bg-[#f2fbf7] p-3 text-sm">
            <p className="font-bold text-deep">
              {d.budgets.recommendedBadge}: {d.budgets.methods[recommendedMethod].name}
            </p>
            <p className="hint mt-0.5 text-deep/80!">{d.budgets.reasons[recommendedReason]}</p>
          </div>

          {/* Method selector cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BUDGET_METHODS.map((m) => {
              const copy = d.budgets.methods[m.id];
              const selected = method === m.id;
              const isRec = recommendedMethod === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                    selected ? 'border-birr bg-[#f6fcfa] ring-2 ring-birr/20' : 'border-line bg-white'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <h3 className="text-sm font-extrabold text-ink">{copy.name}</h3>
                      {isRec && (
                        <span className="rounded-full bg-birr/15 px-2 py-0.5 text-[10px] font-bold text-birr">
                          {d.budgets.recommendedBadge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-birr">{copy.summary}</p>
                    <p className="hint"><b>{d.budgets.bestFor}:</b> {copy.bestFor}</p>
                    <p className="hint"><b>{d.budgets.advantages}:</b> {copy.pros}</p>
                    <p className="hint"><b>{d.budgets.limitations}:</b> {copy.cons}</p>
                    {m.sourceRef && <p className="text-[10px] text-muted">{d.budgets.sourceLabel}: {m.sourceRef}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => selectMethod(m.id)}
                    className={`mt-3 w-full py-1.5! text-xs! ${selected ? 'btn' : 'btn-soft'}`}
                  >
                    {selected ? d.budgets.activeBadge : d.budgets.useThisPlan}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Custom / editable percentage split */}
          <div className="rounded-xl border border-line bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold">{d.budgets.customPctTitle}</h3>
              <span className={`text-xs font-bold tabular-nums ${pctInvalid ? 'text-spend' : 'text-muted'}`}>
                {pctTotal}% / 100%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [d.budgets.bucketNeeds, needsPct, setNeedsPct],
                [d.budgets.bucketWants, wantsPct, setWantsPct],
                [d.budgets.bucketSavings, savingsPct, setSavingsPct],
                [d.budgets.bucketDebt, debtPct, setDebtPct],
              ].map(([label, val, setter]) => (
                <label key={label as string}>
                  {label as string} (%)
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={val as number}
                    onChange={(e) => {
                      setMethod('custom');
                      (setter as (v: number) => void)(Math.max(0, Math.min(100, Number(e.target.value) || 0)));
                    }}
                  />
                </label>
              ))}
            </div>
            {pctInvalid && <p className="text-xs font-semibold text-spend">{d.budgets.pctTotalError}</p>}
          </div>
        </div>
      )}

      {/* Automatic Allocation Visual Bar & Breakdown */}
      <div className="space-y-3 rounded-xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold">{d.budgets.allocationTitle}</h3>
          <span className="amt text-sm font-extrabold text-birr tabular-nums">
            {formatMoney(alloc.effectiveIncome, currency)}
          </span>
        </div>

        {/* Stacked proportional bar */}
        <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[#eef1f6]" aria-hidden="true">
          {needsPct > 0 && <div className="bg-birr" style={{ width: `${needsPct}%` }} title={d.budgets.bucketNeeds} />}
          {wantsPct > 0 && <div className="bg-move" style={{ width: `${wantsPct}%` }} title={d.budgets.bucketWants} />}
          {savingsPct > 0 && <div className="bg-mint" style={{ width: `${savingsPct}%` }} title={d.budgets.bucketSavings} />}
          {debtPct > 0 && <div className="bg-spend" style={{ width: `${debtPct}%` }} title={d.budgets.bucketDebt} />}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-lg bg-page p-2.5">
            <p className="text-[11px] font-bold text-birr">{d.budgets.bucketNeeds} ({needsPct}%)</p>
            <p className="amt text-base font-extrabold tabular-nums">{formatMoney(alloc.needsAmount, currency)}</p>
          </div>
          <div className="rounded-lg bg-page p-2.5">
            <p className="text-[11px] font-bold text-move">{d.budgets.bucketWants} ({wantsPct}%)</p>
            <p className="amt text-base font-extrabold tabular-nums">{formatMoney(alloc.wantsAmount, currency)}</p>
          </div>
          <div className="rounded-lg bg-page p-2.5">
            <p className="text-[11px] font-bold text-deep">{d.budgets.bucketSavings} ({savingsPct}%)</p>
            <p className="amt text-base font-extrabold tabular-nums">{formatMoney(alloc.savingsAmount, currency)}</p>
          </div>
          <div className="rounded-lg bg-page p-2.5">
            <p className="text-[11px] font-bold text-spend">{d.budgets.bucketDebt} ({debtPct}%)</p>
            <p className="amt text-base font-extrabold tabular-nums">{formatMoney(alloc.debtAmount, currency)}</p>
          </div>
        </div>

        {alloc.committedObligations > 0 && (
          <p className="hint">
            {fmt(d.budgets.disposableNote, {
              obligations: formatMoney(alloc.committedObligations, currency),
              disposable: formatMoney(alloc.disposableAfterObligations, currency),
            })}
          </p>
        )}
      </div>

      {/* Save / Apply actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={saving || applying || pctInvalid}
          onClick={() => startTransition(() => saveDispatch(buildFormData()))}
          className="btn-soft"
        >
          {saving ? d.common.working : d.budgets.savePlanBtn}
        </button>
        <button
          type="button"
          disabled={saving || applying || pctInvalid}
          onClick={handleApplyClick}
          className="btn"
        >
          {applying ? d.common.working : d.budgets.applyMethodBtn}
        </button>
        {statusMsg && (
          <p role="status" className={`text-xs font-semibold ${statusIsErr ? 'text-spend' : 'text-birr'}`}>
            {statusMsg}
          </p>
        )}
      </div>

      {confirmOpen && (
        <div className="rounded-xl border border-spend/30 bg-[#fff8f8] p-4 space-y-3" role="alertdialog" aria-labelledby="confirm-apply-title">
          <p id="confirm-apply-title" className="text-sm font-extrabold text-ink">{d.budgets.confirmApplyTitle}</p>
          <p className="hint">
            {fmt(d.budgets.confirmApplyBody, { n: changes.length, word: changes.length === 1 ? 'limit' : 'limits' })}
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line bg-white p-2.5 text-xs tabular-nums">
            {changes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-0.5">
                <span className="font-semibold text-ink">{c.name}</span>
                <span className="amt">
                  <span className="text-muted line-through">{formatMoney(c.oldAmt, currency)}</span>
                  {' → '}
                  <b className="text-birr">{formatMoney(c.newAmt, currency)}</b>
                </span>
              </li>
            ))}
          </ul>
          {newCount > 0 && (
            <p className="hint">{fmt(d.budgets.confirmApplyNewNote, { n: newCount, word: newCount === 1 ? 'limit' : 'limits' })}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={applying}
              onClick={() => {
                setConfirmOpen(false);
                startTransition(() => applyDispatch(buildFormData()));
              }}
              className="btn text-xs!"
            >
              {d.budgets.confirmApplyBtn}
            </button>
            <button type="button" onClick={() => setConfirmOpen(false)} className="btn-soft text-xs!">
              {d.common.cancel}
            </button>
          </div>
        </div>
      )}

      <p className="hint">{d.budgets.guidelineDisclaimer}</p>
    </section>
  );
}

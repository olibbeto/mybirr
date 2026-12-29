// Researched budgeting & saving methods, automatic allocation calculator,
// recommendation engine, and data-driven Money Insights.
// Sources: CFPB (consumerfinance.gov), FDIC Money Smart, Elizabeth Warren & Amelia Warren Tyagi (All Your Worth),
// Richard Jenkins (The 60% Solution), Investopedia / NerdWallet financial education references.

export type BudgetMethodId =
  | '50_30_20'
  | '70_20_10'
  | '80_20'
  | '60_30_10'
  | 'pay_yourself_first'
  | 'zero_based'
  | 'envelope'
  | 'custom';

export type PeriodType = 'daily' | 'weekly' | 'monthly' | 'custom';

export type BudgetPlan = {
  method: BudgetPlanMethodId;
  period_type: PeriodType;
  custom_start: string | null;
  custom_end: string | null;
  expected_income: number;
  needs_pct: number;
  wants_pct: number;
  savings_pct: number;
  debt_pct: number;
};

type BudgetPlanMethodId = BudgetMethodId;

export type MethodMeta = {
  id: BudgetMethodId;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  debtPct: number;
  sourceRef: string;
};

export const BUDGET_METHODS: MethodMeta[] = [
  { id: '50_30_20', needsPct: 50, wantsPct: 30, savingsPct: 20, debtPct: 0, sourceRef: 'Elizabeth Warren & Amelia Warren Tyagi — All Your Worth' },
  { id: '70_20_10', needsPct: 70, wantsPct: 0, savingsPct: 20, debtPct: 10, sourceRef: 'High cost-of-living percentage adaptation (Investopedia)' },
  { id: '80_20', needsPct: 80, wantsPct: 0, savingsPct: 20, debtPct: 0, sourceRef: 'Reverse / "Anti-Budget" framework' },
  { id: '60_30_10', needsPct: 60, wantsPct: 10, savingsPct: 20, debtPct: 10, sourceRef: 'Adapted from Richard Jenkins — The 60% Solution' },
  { id: 'pay_yourself_first', needsPct: 55, wantsPct: 25, savingsPct: 20, debtPct: 0, sourceRef: 'CFPB (consumerfinance.gov) savings-first principle' },
  { id: 'zero_based', needsPct: 50, wantsPct: 25, savingsPct: 15, debtPct: 10, sourceRef: 'Zero-Based Budgeting (CFPB / Investopedia)' },
  { id: 'envelope', needsPct: 55, wantsPct: 25, savingsPct: 20, debtPct: 0, sourceRef: 'Envelope System (FDIC Money Smart / CFPB)' },
  { id: 'custom', needsPct: 50, wantsPct: 30, savingsPct: 20, debtPct: 0, sourceRef: 'User-defined custom allocation' },
];

export function getMethodMeta(id: BudgetMethodId): MethodMeta {
  return BUDGET_METHODS.find((m) => m.id === id) ?? BUDGET_METHODS[0];
}

export type FinancialSnapshot = {
  periodIncome: number;
  expectedIncome: number;
  periodExpense: number;
  prevIncome: number;
  prevExpense: number;
  needsSpent: number;
  wantsSpent: number;
  recurringObligations: number;
  openDebt: number;
  totalGoalSaved: number;
  totalGoalTarget: number;
  allocatedTotal: number;
  categories: Array<{
    category_id: string;
    name: string;
    budget_bucket: string;
    period_limit: number;
    spent: number;
  }>;
  topSpending: Array<{ name: string; total: number }>;
};

export type AllocationResult = {
  effectiveIncome: number;
  committedObligations: number;
  disposableAfterObligations: number;
  needsAmount: number;
  wantsAmount: number;
  savingsAmount: number;
  debtAmount: number;
  unallocatedIncome: number;
  actualSavingsEstimate: number;
  remainingBudget: number;
  utilizationPct: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function calculatePlanAllocations(
  plan: Pick<BudgetPlan, 'needs_pct' | 'wants_pct' | 'savings_pct' | 'debt_pct' | 'expected_income'>,
  snap: Pick<FinancialSnapshot, 'periodIncome' | 'periodExpense' | 'recurringObligations' | 'allocatedTotal'>,
): AllocationResult {
  const effectiveIncome = Math.max(0, round2(snap.periodIncome + (plan.expected_income || 0)));
  const committedObligations = Math.max(0, round2(snap.recurringObligations));
  const disposableAfterObligations = round2(effectiveIncome - committedObligations);

  const needsAmount = round2((effectiveIncome * plan.needs_pct) / 100);
  const wantsAmount = round2((effectiveIncome * plan.wants_pct) / 100);
  const savingsAmount = round2((effectiveIncome * plan.savings_pct) / 100);
  const debtAmount = round2((effectiveIncome * plan.debt_pct) / 100);

  const unallocatedIncome = round2(Math.max(0, effectiveIncome - snap.allocatedTotal - savingsAmount - debtAmount));
  const actualSavingsEstimate = round2(Math.max(0, effectiveIncome - snap.periodExpense));
  const budgetBase = snap.allocatedTotal > 0 ? snap.allocatedTotal : round2(needsAmount + wantsAmount);
  const remainingBudget = round2(budgetBase - snap.periodExpense);
  const utilizationPct = budgetBase > 0 ? Math.round((snap.periodExpense / budgetBase) * 100) : 0;

  return {
    effectiveIncome,
    committedObligations,
    disposableAfterObligations,
    needsAmount,
    wantsAmount,
    savingsAmount,
    debtAmount,
    unallocatedIncome,
    actualSavingsEstimate,
    remainingBudget,
    utilizationPct,
  };
}

export function recommendMethod(snap: FinancialSnapshot): { method: BudgetMethodId; reasonKey: 'debt' | 'tight' | 'zero_income' | 'goals' | 'balanced' } {
  const effectiveIncome = snap.periodIncome + snap.expectedIncome;
  if (effectiveIncome <= 0) {
    return { method: 'zero_based', reasonKey: 'zero_income' };
  }
  if (snap.openDebt > effectiveIncome * 0.2) {
    return { method: '70_20_10', reasonKey: 'debt' };
  }
  if (snap.recurringObligations > effectiveIncome * 0.55 || snap.needsSpent > effectiveIncome * 0.55) {
    return { method: '70_20_10', reasonKey: 'tight' };
  }
  if (snap.totalGoalTarget > 0 && snap.totalGoalSaved < snap.totalGoalTarget) {
    return { method: 'pay_yourself_first', reasonKey: 'goals' };
  }
  return { method: '50_30_20', reasonKey: 'balanced' };
}

/** Suggests per-category monthly limits based on the chosen method & category buckets. */
export function buildSuggestedCategoryLimits(
  categories: Array<{ id: string; name: string; category_type: string; budget_bucket?: string }>,
  effectiveIncome: number,
  plan: Pick<BudgetPlan, 'needs_pct' | 'wants_pct'>,
): Array<{ category_id: string; name: string; amount: number }> {
  if (effectiveIncome <= 0) return [];
  const expenses = categories.filter((c) => c.category_type === 'expense');
  const needsCats = expenses.filter((c) => (c.budget_bucket ?? 'needs') === 'needs');
  const wantsCats = expenses.filter((c) => (c.budget_bucket ?? 'needs') !== 'needs');

  const needsPool = (effectiveIncome * (plan.needs_pct + (wantsCats.length === 0 ? plan.wants_pct : 0))) / 100;
  const wantsPool = wantsCats.length > 0 ? (effectiveIncome * plan.wants_pct) / 100 : 0;

  const out: Array<{ category_id: string; name: string; amount: number }> = [];
  if (needsCats.length > 0 && needsPool > 0) {
    const each = round2(needsPool / needsCats.length);
    for (const c of needsCats) {
      if (each > 0) out.push({ category_id: c.id, name: c.name, amount: each });
    }
  }
  if (wantsCats.length > 0 && wantsPool > 0) {
    const each = round2(wantsPool / wantsCats.length);
    for (const c of wantsCats) {
      if (each > 0) out.push({ category_id: c.id, name: c.name, amount: each });
    }
  }
  return out;
}

export type InsightItem = {
  id: string;
  tone: 'good' | 'warn' | 'info';
  key:
    | 'income_savings'
    | 'zero_income'
    | 'cat_over'
    | 'cat_near'
    | 'cat_remaining'
    | 'unallocated'
    | 'top_category'
    | 'mom_up'
    | 'mom_down'
    | 'emergency'
    | 'goals_progress';
  vars: Record<string, string | number>;
};

export function generateMoneyInsights(
  snap: FinancialSnapshot,
  alloc: AllocationResult,
): InsightItem[] {
  const items: InsightItem[] = [];

  if (alloc.effectiveIncome <= 0) {
    items.push({ id: 'zero-inc', tone: 'info', key: 'zero_income', vars: {} });
  } else {
    items.push({
      id: 'inc-sav',
      tone: 'info',
      key: 'income_savings',
      vars: { income: alloc.effectiveIncome, savings: alloc.savingsAmount },
    });
  }

  for (const c of snap.categories) {
    if (c.period_limit <= 0) continue;
    const pct = Math.round((c.spent / c.period_limit) * 100);
    if (c.spent > c.period_limit) {
      items.push({
        id: `over-${c.category_id}`,
        tone: 'warn',
        key: 'cat_over',
        vars: { category: c.name, over: round2(c.spent - c.period_limit), pct },
      });
    } else if (pct >= 80) {
      items.push({
        id: `near-${c.category_id}`,
        tone: 'warn',
        key: 'cat_near',
        vars: { category: c.name, pct },
      });
    } else if (c.period_limit - c.spent > 0 && items.length < 6) {
      items.push({
        id: `rem-${c.category_id}`,
        tone: 'good',
        key: 'cat_remaining',
        vars: { category: c.name, remaining: round2(c.period_limit - c.spent) },
      });
    }
  }

  if (alloc.effectiveIncome > 0 && alloc.unallocatedIncome > alloc.effectiveIncome * 0.1) {
    items.push({
      id: 'unalloc',
      tone: 'info',
      key: 'unallocated',
      vars: { amount: alloc.unallocatedIncome },
    });
  }

  if (snap.topSpending.length > 0) {
    const top = snap.topSpending[0];
    items.push({
      id: 'top-cat',
      tone: 'info',
      key: 'top_category',
      vars: { category: top.name, amount: round2(top.total) },
    });
  }

  if (snap.prevExpense > 0 && snap.periodExpense > 0) {
    const diffPct = Math.round(((snap.periodExpense - snap.prevExpense) / snap.prevExpense) * 100);
    if (diffPct >= 10) {
      items.push({ id: 'mom-up', tone: 'warn', key: 'mom_up', vars: { pct: diffPct } });
    } else if (diffPct <= -10) {
      items.push({ id: 'mom-dn', tone: 'good', key: 'mom_down', vars: { pct: Math.abs(diffPct) } });
    }
  }

  if (snap.totalGoalTarget > 0) {
    const pct = Math.min(100, Math.round((snap.totalGoalSaved / snap.totalGoalTarget) * 100));
    items.push({
      id: 'goals',
      tone: pct >= 50 ? 'good' : 'info',
      key: 'goals_progress',
      vars: { pct, saved: round2(snap.totalGoalSaved), target: round2(snap.totalGoalTarget) },
    });
  } else {
    items.push({ id: 'emerg', tone: 'info', key: 'emergency', vars: {} });
  }

  return items.slice(0, 7);
}

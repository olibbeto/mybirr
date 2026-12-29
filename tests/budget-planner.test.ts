import { describe, expect, it } from 'vitest';
import {
  buildSuggestedCategoryLimits,
  calculatePlanAllocations,
  generateMoneyInsights,
  recommendMethod,
  type FinancialSnapshot,
} from '../src/lib/budget-planner';

const baseSnap: FinancialSnapshot = {
  periodIncome: 20000,
  expectedIncome: 0,
  periodExpense: 12000,
  prevIncome: 20000,
  prevExpense: 10000,
  needsSpent: 8000,
  wantsSpent: 4000,
  recurringObligations: 5000,
  openDebt: 0,
  totalGoalSaved: 0,
  totalGoalTarget: 0,
  allocatedTotal: 14000,
  categories: [
    { category_id: '1', name: 'Food', budget_bucket: 'needs', period_limit: 5000, spent: 4250 },
    { category_id: '2', name: 'Entertainment', budget_bucket: 'wants', period_limit: 2000, spent: 2500 },
    { category_id: '3', name: 'Transportation', budget_bucket: 'needs', period_limit: 4000, spent: 1500 },
  ],
  topSpending: [{ name: 'Food', total: 4250 }],
};

describe('budget-planner', () => {
  it('calculates 50/30/20 on 20,000 ETB accurately', () => {
    const alloc = calculatePlanAllocations(
      { needs_pct: 50, wants_pct: 30, savings_pct: 20, debt_pct: 0, expected_income: 0 },
      baseSnap,
    );
    expect(alloc.effectiveIncome).toBe(20000);
    expect(alloc.needsAmount).toBe(10000);
    expect(alloc.wantsAmount).toBe(6000);
    expect(alloc.savingsAmount).toBe(4000);
    expect(alloc.unallocatedIncome).toBe(0);
    expect(alloc.disposableAfterObligations).toBe(15000);
    expect(alloc.remainingBudget).toBe(2000);
    expect(generateMoneyInsights(baseSnap, alloc).some((i) => i.key === 'unallocated')).toBe(false);
  });

  it('handles zero income without NaN and recommends zero_based', () => {
    const zeroSnap: FinancialSnapshot = {
      ...baseSnap,
      periodIncome: 0,
      expectedIncome: 0,
      periodExpense: 1500,
      allocatedTotal: 0,
      categories: [],
      topSpending: [],
    };
    const alloc = calculatePlanAllocations(
      { needs_pct: 50, wants_pct: 30, savings_pct: 20, debt_pct: 0, expected_income: 0 },
      zeroSnap,
    );
    expect(alloc.effectiveIncome).toBe(0);
    expect(alloc.utilizationPct).toBe(0);
    expect(recommendMethod(zeroSnap).method).toBe('zero_based');
    expect(generateMoneyInsights(zeroSnap, alloc).some((i) => i.key === 'zero_income')).toBe(true);
  });

  it('handles irregular income via expected_income and high debt recommendation', () => {
    const debtSnap: FinancialSnapshot = {
      ...baseSnap,
      periodIncome: 5000,
      expectedIncome: 5000,
      openDebt: 4000,
    };
    expect(recommendMethod(debtSnap).method).toBe('70_20_10');
    const alloc = calculatePlanAllocations(
      { needs_pct: 70, wants_pct: 0, savings_pct: 20, debt_pct: 10, expected_income: 5000 },
      debtSnap,
    );
    expect(alloc.effectiveIncome).toBe(10000);
    expect(alloc.needsAmount).toBe(7000);
    expect(alloc.savingsAmount).toBe(2000);
    expect(alloc.debtAmount).toBe(1000);
  });

  it('generates personalized insights for over-budget, near-budget, remaining, and MoM', () => {
    const alloc = calculatePlanAllocations(
      { needs_pct: 50, wants_pct: 30, savings_pct: 20, debt_pct: 0, expected_income: 0 },
      baseSnap,
    );
    const keys = generateMoneyInsights(baseSnap, alloc).map((i) => i.key);
    expect(keys).toContain('income_savings');
    expect(keys).toContain('cat_near');
    expect(keys).toContain('cat_over');
    expect(keys).toContain('cat_remaining');
    expect(keys).toContain('mom_up');
  });

  it('splits suggested category limits across Needs and Wants buckets', () => {
    const cats = [
      { id: 'n1', name: 'Food', category_type: 'expense', budget_bucket: 'needs' },
      { id: 'n2', name: 'Housing', category_type: 'expense', budget_bucket: 'needs' },
      { id: 'w1', name: 'Entertainment', category_type: 'expense', budget_bucket: 'wants' },
      { id: 'inc', name: 'Salary', category_type: 'income' },
    ];
    const limits = buildSuggestedCategoryLimits(cats, 20000, { needs_pct: 50, wants_pct: 30 });
    expect(limits).toEqual([
      { category_id: 'n1', name: 'Food', amount: 5000 },
      { category_id: 'n2', name: 'Housing', amount: 5000 },
      { category_id: 'w1', name: 'Entertainment', amount: 6000 },
    ]);
  });

  it('calculates daily-rate budget split (e.g. 500 ETB/day)', () => {
    const dailySnap: FinancialSnapshot = {
      ...baseSnap,
      periodIncome: 500,
      expectedIncome: 0,
      periodExpense: 200,
      recurringObligations: 150,
      allocatedTotal: 400,
    };
    const alloc = calculatePlanAllocations(
      { needs_pct: 50, wants_pct: 30, savings_pct: 20, debt_pct: 0, expected_income: 0 },
      dailySnap,
    );
    expect(alloc.needsAmount).toBe(250);
    expect(alloc.wantsAmount).toBe(150);
    expect(alloc.savingsAmount).toBe(100);
    expect(alloc.actualSavingsEstimate).toBe(300);
  });
});

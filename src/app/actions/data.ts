'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isDate, monthStart, todayISO } from '@/lib/dates';
import { LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n';
import { adjustOpeningForBalance, CURRENCIES, parseAmount } from '@/lib/money';
import { ACCOUNT_TYPES } from '@/lib/transactions';
import { dbState, type State } from './state';

// user_id is never read from the form: Postgres fills it from auth.uid() and RLS enforces it.
const text = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const done = (error: Parameters<typeof dbState>[0], ok: string) => {
  revalidatePath('/', 'layout');
  return dbState(error, ok);
};

export async function saveAccount(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const overdraft = fd.get('allow_overdraft') === 'on';
  const opening = parseAmount(fd.get('opening_balance'), { allowZero: true, allowNegative: overdraft });
  const name = text(fd, 'account_name');
  const type = text(fd, 'account_type');
  if (!name || !(type in ACCOUNT_TYPES)) return { error: 'Enter an account name and type.' };
  if (opening === null) return { error: 'Enter the opening balance as a number with up to 2 decimals.' };
  const row = { account_name: name, account_type: type, opening_balance: opening, allow_overdraft: overdraft };
  const id = text(fd, 'id');
  const { error } = id
    ? await supabase.from('accounts').update(row).eq('id', id).select('id').single()
    : await supabase.from('accounts').insert(row);
  return done(error, id ? 'Account saved.' : 'Account created.');
}

export async function setAccountBalance(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  if (!id) return { error: 'Account not found.' };
  const { data: existing, error: fetchErr } = await supabase
    .from('account_balances')
    .select('balance, opening_balance, allow_overdraft')
    .eq('id', id)
    .single();
  if (fetchErr || !existing) return dbState(fetchErr, '');
  const targetBalance = parseAmount(fd.get('current_balance'), {
    allowZero: true,
    allowNegative: Boolean(existing.allow_overdraft),
  });
  if (targetBalance === null) return { error: 'Enter the current balance as a number with up to 2 decimals.' };
  const opening = adjustOpeningForBalance(existing.opening_balance, existing.balance, targetBalance);
  const { error } = await supabase.from('accounts').update({ opening_balance: opening }).eq('id', id).select('id').single();
  return done(error, 'Balance updated.');
}

export async function archiveAccount(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const restore = fd.get('restore') === '1';
  const { error } = await supabase.from('accounts').update({ archived_at: restore ? null : new Date().toISOString() }).eq('id', text(fd, 'id')).select('id').single();
  return done(error, restore ? 'Account restored.' : 'Account archived.');
}

export async function deleteAccount(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  if (!id) return { error: 'Account not found.' };
  const { error } = await supabase.from('accounts').delete().eq('id', id).select('id').single();
  if (error?.code === '23503') {
    return { error: 'This account has transactions, loans, or recurring items linked to it. Delete those first or archive it instead.' };
  }
  return done(error, 'Account deleted.');
}

async function resolveCustomCategory(
  supabase: Awaited<ReturnType<typeof requireUser>>['supabase'],
  catType: 'income' | 'expense',
  rawName: string,
): Promise<string | null> {
  const name = rawName.trim().slice(0, 40);
  if (!name) return null;
  const { data: existing } = await supabase
    .from('categories')
    .select('id')
    .eq('category_type', catType)
    .ilike('name', name)
    .maybeSingle();
  if (existing?.id) return existing.id;
  const { data: created } = await supabase
    .from('categories')
    .insert({
      name,
      category_type: catType,
      ...(catType === 'expense' ? { budget_bucket: 'wants' } : {}),
    })
    .select('id')
    .single();
  return created?.id ?? null;
}

export async function saveTransaction(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const type = text(fd, 'transaction_type');
  const amount = parseAmount(fd.get('amount'));
  const rawFee = text(fd, 'fee');
  const fee = type === 'income' || !rawFee ? '0' : parseAmount(rawFee, { allowZero: true });
  const date = text(fd, 'transaction_date');
  const description = text(fd, 'description');
  if (!['income', 'expense', 'transfer'].includes(type)) return { error: 'Choose a transaction type.' };
  if (!amount) return { error: 'Enter an amount greater than zero, with up to 2 decimals.' };
  if (fee === null) return { error: 'Enter the fee as zero or a positive number with up to 2 decimals.' };
  if (!isDate(date)) return { error: 'Choose a valid date.' };
  if (date > todayISO()) return { error: 'Transaction date cannot be in the future.' };
  if (!description) return { error: 'Add a description.' };
  const transfer = type === 'transfer';
  let categoryId = transfer ? null : text(fd, 'category_id') || null;
  const customCategory = text(fd, 'custom_category_name');
  if (!transfer && customCategory && (type === 'income' || type === 'expense')) {
    const resolved = await resolveCustomCategory(supabase, type, customCategory);
    if (resolved) categoryId = resolved;
  }
  const row = {
    transaction_type: type, amount, fee, description, transaction_date: date,
    account_id: text(fd, 'account_id'),
    destination_account_id: transfer ? text(fd, 'destination_account_id') : null,
    category_id: categoryId,
  };
  if (!row.account_id) return { error: 'Choose an account.' };
  if (transfer && row.account_id === row.destination_account_id) return { error: 'Choose two different accounts.' };
  if (type === 'expense' && !row.category_id) return { error: 'Choose a category.' };
  const id = text(fd, 'id');
  const { error } = id
    ? await supabase.from('transactions').update(row).eq('id', id).select('id').single()
    : await supabase.from('transactions').insert(row);
  const state = done(error, transfer ? 'Transfer recorded.' : 'Transaction saved.');
  if (id && !error) redirect('/transactions');
  return state;
}

export async function saveDailyWork(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const rate = parseAmount(fd.get('rate'));
  const accountId = text(fd, 'account_id');
  const categoryId = text(fd, 'category_id') || null;
  const description = text(fd, 'description') || 'Daily work';
  const rawDates = fd.getAll('dates').map((v) => String(v).trim()).filter(isDate);
  const dates = Array.from(new Set(rawDates)).sort();
  const today = todayISO();

  if (!accountId) return { error: 'Choose an account.' };
  if (!rate) return { error: 'Enter a daily rate greater than zero.' };
  if (!dates.length) return { error: 'Tap at least one worked day.' };
  if (dates.some((d) => d > today)) return { error: 'Worked dates cannot be in the future.' };
  if (dates.length > 14) return { error: 'Select up to 14 days at a time.' };

  const { data: count, error } = await supabase.rpc('log_daily_work', {
    p_account: accountId,
    p_category: categoryId,
    p_description: description,
    p_rate: rate,
    p_dates: dates,
  });
  return done(error, `Recorded ${count ?? dates.length} worked ${(count ?? dates.length) === 1 ? 'day' : 'days'}.`);
}

export async function deleteTransaction(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('transactions').delete().eq('id', text(fd, 'id')).select('id').single();
  return done(error, 'Transaction deleted.');
}

// Recurring transactions
export async function saveRecurring(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const type = text(fd, 'transaction_type');
  const frequency = text(fd, 'frequency');
  const amount = parseAmount(fd.get('amount'));
  const rawFee = text(fd, 'fee');
  const fee = type === 'income' || !rawFee ? '0' : parseAmount(rawFee, { allowZero: true });
  const startDate = text(fd, 'start_date');
  const description = text(fd, 'description');
  if (!['income', 'expense', 'transfer'].includes(type)) return { error: 'Choose a transaction type.' };
  if (!['weekly', 'monthly', 'ethiopian_monthly'].includes(frequency)) return { error: 'Choose a frequency.' };
  if (!amount) return { error: 'Enter an amount greater than zero, with up to 2 decimals.' };
  if (fee === null) return { error: 'Enter the fee as zero or a positive number with up to 2 decimals.' };
  if (!isDate(startDate)) return { error: 'Choose a valid start date.' };
  if (!description) return { error: 'Add a description.' };
  const transfer = type === 'transfer';
  const row = {
    transaction_type: type,
    frequency,
    amount,
    fee,
    description,
    start_date: startDate,
    next_due_date: startDate,
    account_id: text(fd, 'account_id'),
    destination_account_id: transfer ? text(fd, 'destination_account_id') : null,
    category_id: transfer ? null : text(fd, 'category_id') || null,
  };
  if (!row.account_id) return { error: 'Choose an account.' };
  if (transfer && row.account_id === row.destination_account_id) return { error: 'Choose two different accounts.' };
  if (type === 'expense' && !row.category_id) return { error: 'Choose a category.' };
  const { error } = await supabase.from('recurring_transactions').insert(row);
  return done(error, 'Recurring schedule created.');
}

export async function toggleRecurring(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const active = fd.get('active') === '1';
  const { error } = await supabase.from('recurring_transactions').update({ active }).eq('id', text(fd, 'id')).select('id').single();
  return done(error, active ? 'Schedule resumed.' : 'Schedule paused.');
}

export async function deleteRecurring(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('recurring_transactions').delete().eq('id', text(fd, 'id')).select('id').single();
  return done(error, 'Recurring schedule deleted.');
}

export async function confirmRecurring(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  const dueDate = text(fd, 'due_date');
  if (!id || !isDate(dueDate)) return { error: 'Invalid recurring item.' };
  const { error } = await supabase.rpc('confirm_recurring', { p_recurring: id, p_due_date: dueDate });
  return done(error, 'Transaction posted.');
}

export async function skipRecurring(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  const dueDate = text(fd, 'due_date');
  if (!id || !isDate(dueDate)) return { error: 'Invalid recurring item.' };
  const { error } = await supabase.rpc('skip_recurring', { p_recurring: id, p_due_date: dueDate });
  return done(error, 'Due item skipped.');
}

// Loans and debts
export async function saveLoan(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const direction = text(fd, 'direction');
  const counterparty = text(fd, 'counterparty');
  const principal = parseAmount(fd.get('principal'));
  const loanDate = text(fd, 'loan_date');
  const dueDate = text(fd, 'due_date');
  const accountId = text(fd, 'account_id') || null;
  const notes = text(fd, 'notes');
  if (!['lent', 'borrowed'].includes(direction)) return { error: 'Choose loan direction.' };
  if (!counterparty) return { error: 'Enter the person or organization.' };
  if (!principal) return { error: 'Enter a principal amount greater than zero.' };
  if (!isDate(loanDate)) return { error: 'Choose a valid loan date.' };
  if (loanDate > todayISO()) return { error: 'Loan date cannot be in the future.' };
  if (dueDate && !isDate(dueDate)) return { error: 'Choose a valid due date.' };
  if (dueDate && dueDate < loanDate) return { error: 'Due date cannot be before the loan date.' };
  const id = text(fd, 'id');
  const row = { direction, counterparty, principal, loan_date: loanDate, due_date: dueDate || null, account_id: accountId, notes };
  const { error } = id
    ? await supabase.from('loans').update(row).eq('id', id).select('id').single()
    : await supabase.from('loans').insert(row);
  return done(error, id ? 'Loan updated.' : 'Loan recorded.');
}

export async function deleteLoan(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('loans').delete().eq('id', text(fd, 'id')).select('id').single();
  return done(error, 'Loan deleted.');
}

export async function addRepayment(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const loanId = text(fd, 'loan_id');
  const amount = parseAmount(fd.get('amount'));
  const repaymentDate = text(fd, 'repayment_date');
  const accountId = text(fd, 'account_id') || null;
  const note = text(fd, 'note');
  if (!loanId) return { error: 'Loan not found.' };
  if (!amount) return { error: 'Enter a repayment amount greater than zero.' };
  if (!isDate(repaymentDate)) return { error: 'Choose a valid repayment date.' };
  if (repaymentDate > todayISO()) return { error: 'Repayment date cannot be in the future.' };
  const { error } = await supabase.from('loan_repayments').insert({
    loan_id: loanId, amount, repayment_date: repaymentDate, account_id: accountId, note,
  });
  return done(error, 'Repayment recorded.');
}

export async function deleteRepayment(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('loan_repayments').delete().eq('id', text(fd, 'id')).select('id').single();
  return done(error, 'Repayment deleted.');
}

export async function addCategory(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const name = text(fd, 'name');
  if (!name) return { error: 'Enter a category name.' };
  const { error } = await supabase.from('categories').insert({ name, category_type: text(fd, 'category_type') });
  return done(error, 'Category added.');
}

export async function deleteCategory(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('categories').delete().eq('id', text(fd, 'id'));
  return done(error, 'Category removed.');
}

export async function saveBudget(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const amount = parseAmount(fd.get('amount'));
  if (!amount) return { error: 'Enter a limit greater than zero.' };
  const { error } = await supabase.rpc('set_budget', { p_category: text(fd, 'category_id'), p_amount: amount, p_start: monthStart(todayISO()) });
  return done(error, 'Budget saved.');
}

export async function saveBudgetPlan(_: State, fd: FormData): Promise<State> {
  const { supabase, userId } = await requireUser();
  const method = text(fd, 'method') || '50_30_20';
  const periodType = text(fd, 'period_type') || 'monthly';
  const customStart = text(fd, 'custom_start') || null;
  const customEnd = text(fd, 'custom_end') || null;
  const expected = parseAmount(fd.get('expected_income') || '0', { allowZero: true });
  const needs = Number(fd.get('needs_pct') ?? 50);
  const wants = Number(fd.get('wants_pct') ?? 30);
  const savings = Number(fd.get('savings_pct') ?? 20);
  const debt = Number(fd.get('debt_pct') ?? 0);

  const validMethods = ['50_30_20', '70_20_10', '80_20', '60_30_10', 'pay_yourself_first', 'zero_based', 'envelope', 'custom'];
  if (!validMethods.includes(method)) return { error: 'Choose a valid budgeting method.' };
  if (!['daily', 'monthly', 'weekly', 'custom'].includes(periodType)) return { error: 'Choose a valid budget period.' };
  if (expected === null) return { error: 'Enter expected income as zero or a positive number.' };
  if ([needs, wants, savings, debt].some((n) => !Number.isFinite(n) || n < 0 || n > 100) || needs + wants + savings + debt > 100.01) {
    return { error: 'Percentages must be between 0 and 100 and total at most 100%.' };
  }
  if (periodType === 'custom' && (!customStart || !customEnd || !isDate(customStart) || !isDate(customEnd) || customEnd < customStart)) {
    return { error: 'Choose a valid custom start and end date.' };
  }

  const row = {
    method,
    period_type: periodType,
    custom_start: periodType === 'custom' ? customStart : null,
    custom_end: periodType === 'custom' ? customEnd : null,
    expected_income: expected,
    needs_pct: needs,
    wants_pct: wants,
    savings_pct: savings,
    debt_pct: debt,
    updated_at: new Date().toISOString(),
  };

  const { data: existing, error: upErr } = await supabase
    .from('budget_plans')
    .update(row)
    .eq('user_id', userId)
    .select('user_id');

  if (upErr) return done(upErr, 'Budget plan saved.');
  if (!existing?.length) {
    const { error: insErr } = await supabase.from('budget_plans').insert(row);
    return done(insErr, 'Budget plan saved.');
  }
  return done(null, 'Budget plan saved.');
}

export async function applySmartBudget(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const planState = await saveBudgetPlan({}, fd);
  if (planState.error) return planState;

  const rawItems = text(fd, 'allocations_json');
  if (!rawItems) return { ok: 'Budget plan saved.' };
  let items: Array<{ category_id: string; amount: number }> = [];
  try {
    items = JSON.parse(rawItems);
  } catch {
    return { error: 'Invalid allocation payload.' };
  }
  if (!items.length) return { ok: 'Budget plan saved. Add income or expected income to auto-fill category limits.' };
  const { error } = await supabase.rpc('apply_budget_allocations', { p_items: items, p_start: monthStart(todayISO()) });
  return done(error, 'Method applied to your category budgets.');
}

export async function updateCategoryBucket(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'category_id');
  const bucket = text(fd, 'budget_bucket');
  if (!id || !['needs', 'wants', 'savings', 'debt'].includes(bucket)) return { error: 'Invalid category group.' };
  const { error } = await supabase.from('categories').update({ budget_bucket: bucket }).eq('id', id).select('id').single();
  return done(error, 'Category group updated.');
}

export async function deleteBudget(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('budgets').delete().eq('category_id', text(fd, 'category_id'));
  return done(error, 'Budget removed.');
}

export async function saveGoal(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const name = text(fd, 'name');
  const target = parseAmount(fd.get('target_amount'));
  const current = parseAmount(fd.get('current_amount') || '0', { allowZero: true });
  const date = text(fd, 'target_date');
  if (!name || !target || current === null) return { error: 'Enter a name, a target above zero and a saved amount.' };
  if (date && !isDate(date)) return { error: 'Choose a valid date.' };
  const id = text(fd, 'id');
  const row = { name, target_amount: target, target_date: date || null };
  const { error } = id
    ? await supabase.from('savings_goals').update(row).eq('id', id).select('id').single()
    : await supabase.from('savings_goals').insert({ ...row, current_amount: current });
  return done(error, 'Goal saved.');
}

export async function adjustGoal(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const amount = parseAmount(fd.get('delta'), { allowNegative: true });
  if (!amount) return { error: 'Enter an amount. Use a minus sign to take money out.' };
  const { error } = await supabase.rpc('adjust_goal', { p_goal: text(fd, 'id'), p_delta: amount });
  return done(error, 'Goal updated.');
}

export async function deleteGoal(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const { error } = await supabase.from('savings_goals').delete().eq('id', text(fd, 'id'));
  return done(error, 'Goal deleted.');
}

export async function saveExpensePreset(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  const name = text(fd, 'name');
  const accountId = text(fd, 'account_id') || null;
  let categoryId = text(fd, 'category_id') || null;
  const customCategory = text(fd, 'custom_category_name');
  if (customCategory) {
    const resolved = await resolveCustomCategory(supabase, 'expense', customCategory);
    if (resolved) categoryId = resolved;
  }
  const rawAmount = text(fd, 'amount');
  const amount = rawAmount ? parseAmount(rawAmount) : null;
  const rawFee = text(fd, 'fee');
  const fee = rawFee ? parseAmount(rawFee, { allowZero: true }) : '0';
  if (!name || name.length > 40) return { error: 'Enter a preset name (1–40 characters).' };
  if (rawAmount && !amount) return { error: 'Enter a valid amount greater than zero, or leave it blank.' };
  if (fee === null) return { error: 'Enter the fee as zero or a positive number with up to 2 decimals.' };
  const row = {
    name,
    account_id: accountId,
    category_id: categoryId,
    amount,
    fee,
  };
  const { error } = id
    ? await supabase.from('expense_presets').update(row).eq('id', id).select('id').single()
    : await supabase.from('expense_presets').insert(row);
  return done(error, 'Preset saved.');
}

export async function deleteExpensePreset(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const id = text(fd, 'id');
  if (!id) return { error: 'Preset not found.' };
  const { error } = await supabase.from('expense_presets').delete().eq('id', id);
  return done(error, 'Preset deleted.');
}

export async function rolloverBudgetToGoal(_: State, fd: FormData): Promise<State> {
  const { supabase } = await requireUser();
  const periodKey = text(fd, 'period_key');
  const from = text(fd, 'from_date');
  const to = text(fd, 'to_date');
  const goalId = text(fd, 'goal_id');
  const amount = parseAmount(fd.get('amount'));
  if (!periodKey || !isDate(from) || !isDate(to) || !goalId) {
    return { error: 'Choose a goal and valid month.' };
  }
  if (!amount) return { error: 'Enter an amount greater than zero.' };
  const { error } = await supabase.rpc('rollover_budget_to_goal', {
    p_period_key: periodKey,
    p_from: from,
    p_to: to,
    p_today: todayISO(),
    p_goal: goalId,
    p_amount: amount,
  });
  return done(error, 'Leftover budget added to goal.');
}

export async function saveProfile(_: State, fd: FormData): Promise<State> {
  const { supabase, userId, profile } = await requireUser();
  const currency = text(fd, 'preferred_currency');
  if (!(CURRENCIES as readonly string[]).includes(currency)) return { error: 'Choose a currency.' };
  const onboarding = fd.get('onboarding') === '1';
  if (!onboarding && currency !== profile.preferred_currency && fd.get('confirm_currency') !== 'on')
    return { error: 'Tick the box to confirm that amounts will be relabelled, not converted.' };
  const row: Record<string, unknown> = { preferred_currency: currency };
  if (fd.has('full_name')) row.full_name = text(fd, 'full_name');
  if (fd.has('username')) {
    const u = text(fd, 'username').replace(/^@/, '').toLowerCase();
    if (u && !/^[a-zA-Z0-9_.-]{3,30}$/.test(u)) {
      return { error: 'Username must be 3–30 characters using letters, numbers, _, ., or -.' };
    }
    row.username = u || null;
  }
  if (fd.has('calendar_mode')) {
    const cal = text(fd, 'calendar_mode');
    if (cal === 'gregorian' || cal === 'ethiopian') row.calendar_mode = cal;
  }
  if (fd.has('preferred_language')) {
    const lang = normalizeLocale(text(fd, 'preferred_language'));
    row.preferred_language = lang;
    const store = await cookies();
    store.set(LOCALE_COOKIE, lang, { path: '/', sameSite: 'lax', maxAge: 60 * 60 * 24 * 365 });
  }
  const { error } = await supabase.from('profiles').update(row).eq('id', userId);
  if (!error && onboarding) redirect('/onboarding?step=accounts');
  return done(error, 'Settings saved.');
}

export async function finishOnboarding() {
  const { supabase, userId } = await requireUser();
  const { count } = await supabase.from('accounts').select('id', { count: 'exact', head: true });
  if (!count) redirect('/onboarding?step=accounts');
  const { error } = await supabase.from('profiles').update({ onboarded_at: new Date().toISOString() }).eq('id', userId);
  if (error) throw new Error('Could not finish setup. Try again.');
  redirect('/dashboard');
}

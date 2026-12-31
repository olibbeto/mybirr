import type { SupabaseClient } from '@supabase/supabase-js';
import { isDate } from './dates';

export type Tx = {
  id: string;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  transaction_type: 'income' | 'expense' | 'transfer';
  description: string;
  amount: number;
  fee: number;
  transaction_date: string;
};
export type Account = {
  id: string; account_name: string; account_type: string; opening_balance: number;
  balance: number; currency: string; allow_overdraft: boolean; archived_at: string | null;
};
export type Category = {
  id: string;
  name: string;
  category_type: 'income' | 'expense';
  budget_bucket?: 'needs' | 'wants' | 'savings' | 'debt';
};
export type RecurringRule = {
  id: string;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  transaction_type: 'income' | 'expense' | 'transfer';
  description: string;
  amount: number;
  fee: number;
  frequency: 'weekly' | 'monthly' | 'ethiopian_monthly';
  start_date: string;
  next_due_date: string;
  anchor_day: number;
  active: boolean;
};
export type RecurringOccurrence = {
  id: string;
  recurring_id: string;
  due_date: string;
  status: 'confirmed' | 'skipped';
  transaction_id: string | null;
  created_at: string;
};
export type LoanBalance = {
  id: string;
  direction: 'lent' | 'borrowed';
  counterparty: string;
  principal: number;
  repaid: number;
  remaining: number;
  status: 'open' | 'partial' | 'paid';
  loan_date: string;
  due_date: string | null;
  account_id: string | null;
  notes: string;
};
export type LoanRepayment = {
  id: string;
  loan_id: string;
  amount: number;
  repayment_date: string;
  account_id: string | null;
  note: string;
  created_at: string;
};
export type ExpensePreset = {
  id: string;
  name: string;
  account_id: string | null;
  category_id: string | null;
  amount: number | null;
  fee?: number;
  sort_order: number;
};

export type Filters = { q?: string; type?: string; category?: string; account?: string; from?: string; to?: string; unbudgeted?: string };

export const ACCOUNT_TYPES: Record<string, string> = { bank: 'Bank', mobile_money: 'Mobile money', cash: 'Cash', other: 'Other' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function filteredTransactions(db: SupabaseClient, f: Filters, budgetedCategoryIds: string[] = []) {
  let query = db.from('transactions').select('*', { count: 'exact' })
    .order('transaction_date', { ascending: false }).order('created_at', { ascending: false }).order('id');
  if (f.q) query = query.ilike('description', `%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
  if (f.unbudgeted === '1') {
    query = query.eq('transaction_type', 'expense');
    const validIds = budgetedCategoryIds.filter((id) => UUID.test(id));
    if (validIds.length > 0) {
      query = query.or(`category_id.is.null,category_id.not.in.(${validIds.join(',')})`);
    }
  } else if (f.type && ['income', 'expense', 'transfer'].includes(f.type)) {
    query = query.eq('transaction_type', f.type);
  }
  if (f.category && UUID.test(f.category)) query = query.eq('category_id', f.category);
  if (f.account && UUID.test(f.account)) query = query.or(`account_id.eq.${f.account},destination_account_id.eq.${f.account}`);
  if (f.from && isDate(f.from)) query = query.gte('transaction_date', f.from);
  if (f.to && isDate(f.to)) query = query.lte('transaction_date', f.to);
  return query;
}

export async function loadLists(db: SupabaseClient) {
  const [a, c] = await Promise.all([
    db.from('account_balances').select('*').order('created_at'),
    db.from('categories').select('id,name,category_type,budget_bucket').order('name'),
  ]);
  if (a.error || c.error) throw new Error('Could not load your accounts and categories.');
  return { accounts: a.data as Account[], categories: c.data as Category[] };
}

export async function loadExpensePresets(db: SupabaseClient): Promise<ExpensePreset[]> {
  const { data, error } = await db
    .from('expense_presets')
    .select('id,name,account_id,category_id,amount,fee,sort_order')
    .order('sort_order')
    .order('created_at');
  if (error || !Array.isArray(data)) return [];
  return data as ExpensePreset[];
}

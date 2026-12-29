import type { SupabaseClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/auth';
import { todayISO } from '@/lib/dates';

async function fetchAll(db: SupabaseClient, table: string, orderBy = 'id') {
  const rows: unknown[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await db.from(table).select('*').order(orderBy, { ascending: true }).range(from, from + page - 1);
    if (error) throw new Error(`Export failed for ${table}.`);
    rows.push(...(data ?? []));
    if (!data || data.length < page) break;
  }
  return rows;
}

export async function GET() {
  const { supabase, profile } = await requireUser();
  try {
    const [
      accounts,
      categories,
      transactions,
      budgets,
      budget_plans,
      savings_goals,
      recurring_transactions,
      recurring_occurrences,
      loans,
      loan_repayments,
    ] = await Promise.all([
      fetchAll(supabase, 'accounts', 'created_at'),
      fetchAll(supabase, 'categories', 'created_at'),
      fetchAll(supabase, 'transactions', 'transaction_date'),
      fetchAll(supabase, 'budgets', 'created_at'),
      fetchAll(supabase, 'budget_plans', 'user_id'),
      fetchAll(supabase, 'savings_goals', 'created_at'),
      fetchAll(supabase, 'recurring_transactions', 'created_at'),
      fetchAll(supabase, 'recurring_occurrences', 'created_at'),
      fetchAll(supabase, 'loans', 'created_at'),
      fetchAll(supabase, 'loan_repayments', 'created_at'),
    ]);

    const payload = {
      app: 'MyBirr',
      schema_version: 2,
      exported_at: new Date().toISOString(),
      profile,
      data: {
        accounts,
        categories,
        transactions,
        budgets,
        budget_plans,
        savings_goals,
        recurring_transactions,
        recurring_occurrences,
        loans,
        loan_repayments,
      },
    };

    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="mybirr-export-${todayISO()}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response('Export failed. Try again.', { status: 500 });
  }
}

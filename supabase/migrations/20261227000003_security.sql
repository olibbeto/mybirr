-- Row Level Security and least-privilege grants.
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.savings_goals enable row level security;

create policy profiles_select on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

do $$
declare t text;
begin
  foreach t in array array['accounts','categories','transactions','budgets','savings_goals'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t||'_delete', t);
  end loop;
end $$;

revoke all on public.profiles, public.accounts, public.categories, public.transactions, public.budgets, public.savings_goals, public.account_balances from anon, authenticated;
grant select on public.profiles, public.account_balances to authenticated;
grant update (full_name, preferred_currency, onboarded_at) on public.profiles to authenticated;
grant select, insert, delete on public.accounts, public.categories, public.transactions, public.budgets, public.savings_goals to authenticated;
-- user_id is never updatable.
grant update (account_name, account_type, opening_balance, allow_overdraft, archived_at) on public.accounts to authenticated;
grant update (name) on public.categories to authenticated;
grant update (account_id, destination_account_id, category_id, transaction_type, description, amount, transaction_date) on public.transactions to authenticated;
grant update (amount) on public.budgets to authenticated;
grant update (name, target_amount, current_amount, target_date) on public.savings_goals to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.account_balance(uuid), public.assert_account(uuid), public.dashboard_totals(date),
  public.monthly_report(date,int), public.category_spending(date,date), public.budget_progress(date),
  public.set_budget(uuid,numeric,date), public.adjust_goal(uuid,numeric) to authenticated;

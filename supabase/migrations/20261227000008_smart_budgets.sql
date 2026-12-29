-- Smart Budget Planner: category buckets (needs/wants/savings/debt),
-- permanent budget plan preferences (RLS), period-aware reporting, and batch apply.

-- 1. Classify expense categories into needs / wants / savings / debt
alter table public.categories
  add column budget_bucket text not null default 'needs'
    check (budget_bucket in ('needs','wants','savings','debt'));

update public.categories
set budget_bucket = case
  when lower(name) in ('shopping','entertainment','personal','other') then 'wants'
  else 'needs'
end
where category_type = 'expense';

grant update (budget_bucket) on public.categories to authenticated;

-- Add Ethiopian-context expense categories for existing users
insert into public.categories (user_id, name, category_type, budget_bucket)
select p.id, v.name, 'expense', v.bucket
from public.profiles p
cross join (values ('Utilities', 'needs'), ('Family Support', 'needs')) as v(name, bucket)
on conflict (user_id, category_type, lower(name)) do nothing;

-- Keep handle_new_user in sync
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_username text := nullif(lower(btrim(coalesce(new.raw_user_meta_data->>'username', ''))), '');
begin
  insert into public.profiles (id, full_name, email, username)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data->>'full_name', ''), 100),
    coalesce(new.email, ''),
    v_username
  );
  insert into public.categories (user_id, name, category_type, budget_bucket)
  values
    (new.id, 'Transportation', 'expense', 'needs'),
    (new.id, 'Food', 'expense', 'needs'),
    (new.id, 'Education', 'expense', 'needs'),
    (new.id, 'Bills', 'expense', 'needs'),
    (new.id, 'Utilities', 'expense', 'needs'),
    (new.id, 'Health', 'expense', 'needs'),
    (new.id, 'Housing', 'expense', 'needs'),
    (new.id, 'Family Support', 'expense', 'needs'),
    (new.id, 'Shopping', 'expense', 'wants'),
    (new.id, 'Entertainment', 'expense', 'wants'),
    (new.id, 'Personal', 'expense', 'wants'),
    (new.id, 'Other', 'expense', 'wants');
  insert into public.categories (user_id, name, category_type)
  select new.id, n, 'income' from unnest(array['Salary','Business','Gift','Sold item','Family / Parents','Daily work','Other']) n;
  return new;
end $$;

-- 2. Permanent per-user Smart Budget Planner configuration
create table public.budget_plans (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  method text not null default '50_30_20'
    check (method in ('50_30_20','70_20_10','80_20','60_30_10','pay_yourself_first','zero_based','envelope','custom')),
  period_type text not null default 'monthly'
    check (period_type in ('monthly','weekly','custom')),
  custom_start date,
  custom_end date,
  expected_income numeric(14,2) not null default 0 check (expected_income >= 0),
  needs_pct numeric(5,2) not null default 50 check (needs_pct between 0 and 100),
  wants_pct numeric(5,2) not null default 30 check (wants_pct between 0 and 100),
  savings_pct numeric(5,2) not null default 20 check (savings_pct between 0 and 100),
  debt_pct numeric(5,2) not null default 0 check (debt_pct between 0 and 100),
  updated_at timestamptz not null default now(),
  check (custom_end is null or custom_start is null or custom_end >= custom_start),
  check (needs_pct + wants_pct + savings_pct + debt_pct <= 100)
);

alter table public.budget_plans enable row level security;
create policy budget_plans_select on public.budget_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy budget_plans_insert on public.budget_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy budget_plans_update on public.budget_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy budget_plans_delete on public.budget_plans for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.budget_plans from anon, authenticated;
grant select, insert, delete on public.budget_plans to authenticated;
grant update (method, period_type, custom_start, custom_end, expected_income, needs_pct, wants_pct, savings_pct, debt_pct, updated_at)
  on public.budget_plans to authenticated;

-- 3. Period-aware budget progress & summary (SECURITY INVOKER, decimal math in Postgres)
create function public.budget_period_progress(p_from date, p_to date, p_scale numeric default 1)
returns table (
  category_id uuid,
  name text,
  budget_bucket text,
  monthly_limit numeric,
  period_limit numeric,
  spent numeric
)
language sql stable set search_path = '' as $$
  select distinct on (c.name, b.category_id)
    b.category_id,
    c.name,
    c.budget_bucket,
    b.amount as monthly_limit,
    round(b.amount * greatest(coalesce(p_scale, 1), 0.01), 2) as period_limit,
    coalesce((
      select sum(t.amount + t.fee)
      from public.transactions t
      where t.category_id = b.category_id
        and t.transaction_type = 'expense'
        and t.transaction_date between p_from and p_to
    ), 0) as spent
  from public.budgets b
  join public.categories c on c.id = b.category_id
  where b.start_date <= p_to
  order by c.name, b.category_id, b.start_date desc
$$;

create function public.budget_period_summary(p_from date, p_to date, p_prev_from date, p_prev_to date)
returns table (
  period_income numeric,
  period_expense numeric,
  prev_income numeric,
  prev_expense numeric,
  needs_spent numeric,
  wants_spent numeric,
  recurring_monthly_obligations numeric,
  open_debt numeric,
  total_goal_saved numeric,
  total_goal_target numeric
)
language sql stable set search_path = '' as $$
  select
    coalesce((select sum(t.amount) from public.transactions t where t.transaction_type = 'income' and t.transaction_date between p_from and p_to), 0),
    coalesce((select sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
              from public.transactions t where t.transaction_date between p_from and p_to), 0),
    coalesce((select sum(t.amount) from public.transactions t where t.transaction_type = 'income' and t.transaction_date between p_prev_from and p_prev_to), 0),
    coalesce((select sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
              from public.transactions t where t.transaction_date between p_prev_from and p_prev_to), 0),
    coalesce((select sum(t.amount + t.fee) from public.transactions t join public.categories c on c.id = t.category_id
              where t.transaction_type = 'expense' and c.budget_bucket = 'needs' and t.transaction_date between p_from and p_to), 0),
    coalesce((select sum(t.amount + t.fee) from public.transactions t join public.categories c on c.id = t.category_id
              where t.transaction_type = 'expense' and c.budget_bucket <> 'needs' and t.transaction_date between p_from and p_to), 0),
    coalesce((select sum(case
                when r.frequency = 'weekly' then (r.amount + r.fee) * 4.33
                else (r.amount + r.fee)
              end)
              from public.recurring_transactions r where r.active and r.transaction_type = 'expense'), 0),
    coalesce((select sum(l.remaining) from public.loan_balances l where l.direction = 'borrowed' and l.remaining > 0), 0),
    coalesce((select sum(g.current_amount) from public.savings_goals g), 0),
    coalesce((select sum(g.target_amount) from public.savings_goals g), 0)
$$;

create function public.apply_budget_allocations(p_items jsonb, p_start date)
returns int
language plpgsql set search_path = '' as $$
declare
  v_item jsonb;
  v_cat uuid;
  v_amt numeric;
  v_count int := 0;
begin
  if jsonb_typeof(p_items) <> 'array' then
    raise exception 'Invalid budget allocation list.';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cat := (v_item->>'category_id')::uuid;
    v_amt := (v_item->>'amount')::numeric;
    if v_amt > 0 then
      perform public.set_budget(v_cat, round(v_amt, 2), p_start);
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end $$;

revoke execute on function
  public.budget_period_progress(date, date, numeric),
  public.budget_period_summary(date, date, date, date),
  public.apply_budget_allocations(jsonb, date)
from public, anon;

grant execute on function
  public.budget_period_progress(date, date, numeric),
  public.budget_period_summary(date, date, date, date),
  public.apply_budget_allocations(jsonb, date)
to authenticated;

-- Leftover Needs + Wants budget rollover to a Savings Goal (once per month, enforced in PostgreSQL).

do $$
begin
  alter table public.savings_goals
    add constraint savings_goals_id_user_unique unique (id, user_id);
exception
  when duplicate_object then null;
end $$;

create table public.budget_rollovers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  period_key text not null check (char_length(btrim(period_key)) between 4 and 20),
  goal_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (user_id, period_key),
  foreign key (goal_id, user_id) references public.savings_goals(id, user_id) on delete cascade
);

alter table public.budget_rollovers enable row level security;

create policy budget_rollovers_owner on public.budget_rollovers
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.budget_rollovers from anon, authenticated;
grant select, insert on public.budget_rollovers to authenticated;

create or replace function public.rollover_budget_to_goal(
  p_period_key text,
  p_from date,
  p_to date,
  p_today date,
  p_goal uuid,
  p_amount numeric
)
returns void
language plpgsql set search_path = '' as $$
declare
  v_needs_pct int;
  v_wants_pct int;
  v_expected numeric;
  v_income numeric;
  v_spent numeric;
  v_alloc numeric;
  v_leftover numeric;
begin
  if p_to >= p_today then
    raise exception 'You can only roll over leftover budget after the month ends.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter an amount greater than zero.';
  end if;

  select needs_pct, wants_pct, coalesce(expected_income, 0)
  into v_needs_pct, v_wants_pct, v_expected
  from public.budget_plans
  where user_id = auth.uid();

  if not found then
    raise exception 'Save a budget plan before rolling over leftover budget.';
  end if;

  select coalesce(sum(t.amount), 0)
  into v_income
  from public.transactions t
  where t.user_id = auth.uid()
    and t.transaction_type = 'income'
    and t.transaction_date between p_from and p_to;

  select coalesce(sum(t.amount + t.fee), 0)
  into v_spent
  from public.transactions t
  join public.categories c on c.id = t.category_id and c.user_id = t.user_id
  where t.user_id = auth.uid()
    and t.transaction_type = 'expense'
    and c.budget_bucket in ('needs', 'wants')
    and t.transaction_date between p_from and p_to;

  v_alloc := round(greatest(0, v_income + v_expected) * (v_needs_pct + v_wants_pct) / 100.0, 2);
  v_leftover := round(v_alloc - v_spent, 2);

  if v_leftover <= 0 then
    raise exception 'There is no leftover Needs and Wants budget for that month.';
  end if;
  if p_amount > v_leftover then
    raise exception 'Amount cannot exceed the leftover budget (%).', v_leftover;
  end if;

  insert into public.budget_rollovers (period_key, goal_id, amount)
  values (btrim(p_period_key), p_goal, p_amount);

  update public.savings_goals
  set current_amount = current_amount + p_amount
  where id = p_goal and user_id = auth.uid();

  if not found then
    raise exception 'Goal not found.';
  end if;
exception
  when unique_violation then
    raise exception 'Leftover budget for this month has already been added to a goal.';
end $$;

revoke execute on function public.rollover_budget_to_goal(text, date, date, date, uuid, numeric) from public, anon;
grant execute on function public.rollover_budget_to_goal(text, date, date, date, uuid, numeric) to authenticated;

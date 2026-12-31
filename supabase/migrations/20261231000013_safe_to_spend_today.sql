-- Safe-to-spend-today calculation from the user's saved budget plan (PostgreSQL decimal math, SECURITY INVOKER).

create or replace function public.safe_to_spend_today(
  p_from date,
  p_to date,
  p_today date
)
returns table (
  has_plan boolean,
  needs_wants_allocation numeric,
  spent_before_today numeric,
  spent_today numeric,
  unpaid_bills numeric,
  days_left int,
  start_of_today numeric,
  left_today numeric,
  over_by numeric
)
language sql stable set search_path = '' as $$
  with bp as (
    select
      needs_pct,
      wants_pct,
      coalesce(expected_income, 0) as expected_income
    from public.budget_plans
    limit 1
  ),
  inc as (
    select coalesce(sum(t.amount), 0) as period_income
    from public.transactions t
    where t.transaction_type = 'income'
      and t.transaction_date between p_from and p_to
  ),
  sp as (
    select
      coalesce(sum(t.amount + t.fee) filter (where t.transaction_date < p_today), 0) as before_today,
      coalesce(sum(t.amount + t.fee) filter (where t.transaction_date = p_today), 0) as on_today
    from public.transactions t
    join public.categories c on c.id = t.category_id
    where t.transaction_type = 'expense'
      and c.budget_bucket in ('needs', 'wants')
      and t.transaction_date between p_from and p_to
  ),
  bills as (
    select coalesce(sum(r.amount + r.fee), 0) as unpaid
    from public.recurring_transactions r
    left join public.categories c on c.id = r.category_id
    where r.active
      and r.transaction_type = 'expense'
      and r.next_due_date between p_from and p_to
      and coalesce(c.budget_bucket, 'needs') in ('needs', 'wants')
  ),
  calc as (
    select
      exists (select 1 from bp) as has_plan,
      coalesce((select round(greatest(0, inc.period_income + bp.expected_income) * (bp.needs_pct + bp.wants_pct) / 100.0, 2) from bp, inc), 0) as alloc,
      (select before_today from sp) as before_today,
      (select on_today from sp) as on_today,
      (select unpaid from bills) as unpaid,
      greatest(1, (p_to - p_today) + 1)::int as days_left
  ),
  daily as (
    select
      c.*,
      (c.alloc - c.before_today - c.unpaid) as pool_start,
      round(greatest(0, c.alloc - c.before_today - c.unpaid) / c.days_left, 2) as start_of_today
    from calc c
  )
  select
    d.has_plan,
    d.alloc as needs_wants_allocation,
    d.before_today as spent_before_today,
    d.on_today as spent_today,
    d.unpaid as unpaid_bills,
    d.days_left,
    d.start_of_today,
    case
      when not d.has_plan then 0
      else greatest(0, round(d.start_of_today - d.on_today, 2))
    end as left_today,
    case
      when not d.has_plan then 0
      when d.pool_start < 0 then round(abs(d.pool_start) + d.on_today, 2)
      when d.on_today > d.start_of_today then round(d.on_today - d.start_of_today, 2)
      else 0
    end as over_by
  from daily d
$$;

revoke execute on function public.safe_to_spend_today(date, date, date) from public, anon;
grant execute on function public.safe_to_spend_today(date, date, date) to authenticated;

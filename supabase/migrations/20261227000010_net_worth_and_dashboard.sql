-- Phase 2: Net worth summary & period comparison totals (PostgreSQL decimal math, SECURITY INVOKER).

create or replace function public.net_worth_summary()
returns table (
  available_balance numeric,
  owed_to_me numeric,
  i_owe numeric,
  net_worth numeric
)
language sql stable set search_path = '' as $$
  with b as (
    select coalesce(sum(balance), 0) as available_balance
    from public.account_balances
    where archived_at is null
  ), l as (
    select
      coalesce(sum(remaining) filter (where direction = 'lent' and remaining > 0), 0) as owed_to_me,
      coalesce(sum(remaining) filter (where direction = 'borrowed' and remaining > 0), 0) as i_owe
    from public.loan_balances
  )
  select
    b.available_balance,
    l.owed_to_me,
    l.i_owe,
    b.available_balance + l.owed_to_me - l.i_owe as net_worth
  from b, l
$$;

create or replace function public.period_totals(
  p_from date,
  p_to date,
  p_prev_from date,
  p_prev_to date
)
returns table (
  income numeric,
  expense numeric,
  prev_income numeric,
  prev_expense numeric
)
language sql stable set search_path = '' as $$
  select
    coalesce(sum(t.amount) filter (where t.transaction_type = 'income' and t.transaction_date between p_from and p_to), 0),
    coalesce(sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
      filter (where t.transaction_date between p_from and p_to), 0),
    coalesce(sum(t.amount) filter (where t.transaction_type = 'income' and t.transaction_date between p_prev_from and p_prev_to), 0),
    coalesce(sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
      filter (where t.transaction_date between p_prev_from and p_prev_to), 0)
  from public.transactions t
$$;

revoke execute on function
  public.net_worth_summary(),
  public.period_totals(date, date, date, date)
from public, anon;

grant execute on function
  public.net_worth_summary(),
  public.period_totals(date, date, date, date)
to authenticated;

-- Daily spending breakdown for a date range (PostgreSQL decimal math, SECURITY INVOKER).

create or replace function public.daily_spending(
  p_from date,
  p_to date
)
returns table (
  day date,
  total numeric
)
language sql stable set search_path = '' as $$
  select
    t.transaction_date as day,
    sum(
      case
        when t.transaction_type = 'expense' then t.amount + t.fee
        when t.transaction_type = 'transfer' then t.fee
        else 0
      end
    ) as total
  from public.transactions t
  where t.transaction_date between p_from and p_to
    and (t.transaction_type = 'expense' or (t.transaction_type = 'transfer' and t.fee > 0))
  group by t.transaction_date
  order by t.transaction_date desc
$$;

revoke execute on function public.daily_spending(date, date) from public, anon;
grant execute on function public.daily_spending(date, date) to authenticated;

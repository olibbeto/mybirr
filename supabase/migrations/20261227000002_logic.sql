-- Signup: create the profile and default categories. No demo balances.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name',''),100), coalesce(new.email,''));
  insert into public.categories (user_id, name, category_type)
  select new.id, n, 'expense' from unnest(array['Transportation','Food','Education','Shopping','Bills','Entertainment','Health','Housing','Personal','Other']) n;
  insert into public.categories (user_id, name, category_type)
  select new.id, n, 'income' from unnest(array['Salary','Business','Gift','Other']) n;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email,'') where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email after update of email on auth.users for each row execute function public.sync_profile_email();

-- One currency per workspace (no exchange conversion).
create function public.set_account_currency() returns trigger
language plpgsql set search_path = '' as $$
begin
  select preferred_currency into new.currency from public.profiles where id = new.user_id;
  new.currency := coalesce(new.currency, 'ETB');
  return new;
end $$;
create trigger accounts_currency before insert on public.accounts for each row execute function public.set_account_currency();

create function public.propagate_currency() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.accounts set currency = new.preferred_currency where user_id = new.id;
  return new;
end $$;
create trigger profiles_currency after update of preferred_currency on public.profiles for each row execute function public.propagate_currency();

create function public.account_balance(p_account uuid) returns numeric
language sql stable set search_path = '' as $$
  select a.opening_balance + coalesce((
    select sum(case
      when t.transaction_type = 'income' then t.amount
      when t.transaction_type = 'transfer' and t.destination_account_id = a.id then t.amount
      else -t.amount end)
    from public.transactions t
    where t.account_id = a.id or t.destination_account_id = a.id), 0)
  from public.accounts a where a.id = p_account
$$;

create view public.account_balances with (security_invoker = true) as
  select a.*, public.account_balance(a.id) as balance from public.accounts a;

-- Before a write: lock the affected accounts (serialises concurrent spending),
-- reject archived accounts and mismatched categories.
create function public.guard_transaction() returns trigger
language plpgsql set search_path = '' as $$
declare ids uuid[] := '{}'; r record;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.profiles where id = old.user_id) then
    return old; -- the whole user is being deleted
  end if;
  if tg_op <> 'INSERT' then ids := ids || array[old.account_id, old.destination_account_id]; end if;
  if tg_op <> 'DELETE' then ids := ids || array[new.account_id, new.destination_account_id]; end if;
  for r in select archived_at, account_name from public.accounts where id = any(ids) order by id for no key update loop
    if r.archived_at is not null then
      raise exception '% is archived. Restore it before changing its transactions.', r.account_name;
    end if;
  end loop;
  if tg_op = 'DELETE' then return old; end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id and c.category_type = new.transaction_type) then
    raise exception 'Choose a category that matches the transaction type.';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger transactions_guard before insert or update or delete on public.transactions for each row execute function public.guard_transaction();

create function public.assert_account(p_account uuid) returns void
language plpgsql set search_path = '' as $$
declare a public.accounts; b numeric;
begin
  if p_account is null then return; end if;
  select * into a from public.accounts where id = p_account;
  if not found then return; end if;
  b := public.account_balance(p_account);
  if not a.allow_overdraft and b < 0 then
    raise exception 'Not enough money in %. This change would leave it at %.', a.account_name, b;
  end if;
  if a.archived_at is not null and b <> 0 then
    raise exception 'Move the remaining balance out of % (now %) before archiving it.', a.account_name, b;
  end if;
end $$;

create function public.check_transaction_balances() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    perform public.assert_account(old.account_id);
    perform public.assert_account(old.destination_account_id);
  end if;
  if tg_op <> 'DELETE' then
    perform public.assert_account(new.account_id);
    perform public.assert_account(new.destination_account_id);
  end if;
  return null;
end $$;
create constraint trigger transactions_balance after insert or update or delete on public.transactions
  deferrable initially deferred for each row execute function public.check_transaction_balances();

create function public.check_account_balance() returns trigger
language plpgsql set search_path = '' as $$
begin perform public.assert_account(new.id); return null; end $$;
create constraint trigger accounts_balance after update of opening_balance, allow_overdraft, archived_at on public.accounts
  deferrable initially deferred for each row execute function public.check_account_balance();

-- Reporting. All sums happen in Postgres decimal arithmetic. SECURITY INVOKER: RLS applies.
create function public.dashboard_totals(p_month date)
returns table (total_balance numeric, income numeric, expense numeric, month_income numeric, month_expense numeric)
language sql stable set search_path = '' as $$
  select
    coalesce((select sum(balance) from public.account_balances where archived_at is null), 0),
    coalesce(sum(amount) filter (where transaction_type = 'income'), 0),
    coalesce(sum(amount) filter (where transaction_type = 'expense'), 0),
    coalesce(sum(amount) filter (where transaction_type = 'income' and date_trunc('month', transaction_date) = date_trunc('month', p_month)), 0),
    coalesce(sum(amount) filter (where transaction_type = 'expense' and date_trunc('month', transaction_date) = date_trunc('month', p_month)), 0)
  from public.transactions
$$;

create function public.monthly_report(p_today date, p_months int default 6)
returns table (month date, income numeric, expense numeric, closing_balance numeric)
language sql stable set search_path = '' as $$
  with m as (
    select (date_trunc('month', p_today) - make_interval(months => g))::date as month
    from generate_series(0, least(greatest(p_months, 1), 36) - 1) g
  )
  select m.month,
    coalesce((select sum(amount) from public.transactions t where t.transaction_type = 'income' and t.transaction_date >= m.month and t.transaction_date < m.month + interval '1 month'), 0),
    coalesce((select sum(amount) from public.transactions t where t.transaction_type = 'expense' and t.transaction_date >= m.month and t.transaction_date < m.month + interval '1 month'), 0),
    coalesce((select sum(opening_balance) from public.accounts), 0)
    + coalesce((select sum(case transaction_type when 'income' then amount when 'expense' then -amount else 0 end)
                from public.transactions t where t.transaction_date < m.month + interval '1 month'), 0)
  from m order by m.month
$$;

create function public.category_spending(p_from date, p_to date)
returns table (name text, total numeric)
language sql stable set search_path = '' as $$
  select c.name, sum(t.amount) from public.transactions t join public.categories c on c.id = t.category_id
  where t.transaction_type = 'expense' and t.transaction_date between p_from and p_to
  group by c.id, c.name order by 2 desc
$$;

create function public.budget_progress(p_month date)
returns table (category_id uuid, name text, amount numeric, spent numeric)
language sql stable set search_path = '' as $$
  select distinct on (c.name, b.category_id) b.category_id, c.name, b.amount,
    coalesce((select sum(t.amount) from public.transactions t where t.category_id = b.category_id and t.transaction_type = 'expense'
      and date_trunc('month', t.transaction_date) = date_trunc('month', p_month)), 0)
  from public.budgets b join public.categories c on c.id = b.category_id
  where b.start_date <= p_month
  order by c.name, b.category_id, b.start_date desc
$$;

create function public.set_budget(p_category uuid, p_amount numeric, p_start date) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.categories where id = p_category and category_type = 'expense') then
    raise exception 'Choose one of your expense categories.';
  end if;
  insert into public.budgets (category_id, amount, start_date) values (p_category, p_amount, date_trunc('month', p_start)::date)
  on conflict (user_id, category_id, start_date) do update set amount = excluded.amount;
end $$;

create function public.adjust_goal(p_goal uuid, p_delta numeric) returns void
language plpgsql set search_path = '' as $$
begin
  update public.savings_goals set current_amount = current_amount + p_delta where id = p_goal and current_amount + p_delta >= 0;
  if not found then raise exception 'That would take the goal below zero.'; end if;
end $$;

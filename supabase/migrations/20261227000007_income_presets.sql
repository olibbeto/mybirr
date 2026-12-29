-- One-time income categories + Daily work (Mon-Sun) batch income logging.
alter table public.profiles
  add column default_daily_rate numeric(14,2) check (default_daily_rate is null or default_daily_rate > 0);

grant update (default_daily_rate) on public.profiles to authenticated;

-- Add helpful one-time & daily-work income categories for existing users.
insert into public.categories (user_id, name, category_type)
select p.id, n, 'income'
from public.profiles p
cross join unnest(array['Sold item', 'Family / Parents', 'Daily work']) as n
on conflict (user_id, category_type, lower(name)) do nothing;

-- Keep handle_new_user in sync for future signups.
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
  insert into public.categories (user_id, name, category_type)
  select new.id, n, 'expense' from unnest(array['Transportation','Food','Education','Shopping','Bills','Entertainment','Health','Housing','Personal','Other']) n;
  insert into public.categories (user_id, name, category_type)
  select new.id, n, 'income' from unnest(array['Salary','Business','Gift','Sold item','Family / Parents','Daily work','Other']) n;
  return new;
end $$;

-- Atomic daily-work logger: creates one income transaction per worked day.
-- SECURITY INVOKER so RLS, composite FKs, and account locks apply.
create or replace function public.log_daily_work(
  p_account uuid,
  p_category uuid,
  p_description text,
  p_rate numeric,
  p_dates date[]
) returns int
language plpgsql set search_path = '' as $$
declare
  v_date date;
  v_count int := 0;
  v_desc text := left(btrim(coalesce(p_description, '')), 70);
begin
  if p_rate is null or p_rate <= 0 then
    raise exception 'Daily rate must be greater than zero.';
  end if;
  if p_dates is null or coalesce(array_length(p_dates, 1), 0) = 0 then
    raise exception 'Select at least one worked day.';
  end if;
  if array_length(p_dates, 1) > 14 then
    raise exception 'Select up to 14 days at a time.';
  end if;
  if v_desc = '' then
    v_desc := 'Daily work';
  end if;

  for v_date in select distinct d from unnest(p_dates) as d order by d loop
    insert into public.transactions (
      account_id, category_id, transaction_type, description, amount, fee, transaction_date
    ) values (
      p_account, p_category, 'income', v_desc, p_rate, 0, v_date
    );
    v_count := v_count + 1;
  end loop;

  update public.profiles set default_daily_rate = p_rate where id = auth.uid();
  return v_count;
end $$;

revoke execute on function public.log_daily_work(uuid, uuid, text, numeric, date[]) from public, anon;
grant execute on function public.log_daily_work(uuid, uuid, text, numeric, date[]) to authenticated;

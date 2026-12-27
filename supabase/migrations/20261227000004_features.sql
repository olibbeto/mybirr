-- New features migration:
-- 1. Profile language (en/am) and calendar mode (gregorian/ethiopian)
-- 2. Optional fee on expenses and transfers (counts as spending, leaves source account)
-- 3. Ethiopian calendar helpers (Pagume counted with Nehase for monthly periods)
-- 4. Recurring transactions (weekly, monthly, ethiopian_monthly) with atomic confirm/skip
-- 5. Loans and debts with partial repayments (not income/expense, no overpayment)
-- 6. Self-service account deletion (auth.uid() only)

-- ---------------------------------------------------------------------------
-- 1. Profile preferences
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column preferred_language text not null default 'en' check (preferred_language in ('en','am')),
  add column calendar_mode text not null default 'gregorian' check (calendar_mode in ('gregorian','ethiopian'));

-- ---------------------------------------------------------------------------
-- 2. Optional transaction fee + composite unique key for child references
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column fee numeric(14,2) not null default 0 check (fee >= 0),
  add constraint transactions_income_no_fee check (transaction_type <> 'income' or fee = 0),
  add constraint transactions_id_user_unique unique (id, user_id);

-- ---------------------------------------------------------------------------
-- 3. Ethiopian calendar conversion helpers (pure integer math, exact JDN)
-- Epoch: 1 Meskerem 1 EC = JDN 1724221; J2000 (2000-01-01) = JDN 2451545.
-- ---------------------------------------------------------------------------
create function public.date_to_eth(p_date date)
returns table (eth_year int, eth_month int, eth_day int)
language sql immutable set search_path = '' as $$
  with calc as (
    select ((p_date - date '2000-01-01') + 2451545 - 1723856)::int as offset_days
  ), rem as (
    select
      offset_days,
      mod(offset_days, 1461) as r,
      floor(offset_days::numeric / 1461)::int as q
    from calc
  ), norm as (
    select
      q,
      r,
      (mod(r, 365) + 365 * floor(r::numeric / 1460)::int)::int as n
    from rem
  )
  select
    4 * q + floor(r::numeric / 365)::int - floor(r::numeric / 1460)::int,
    floor(n::numeric / 30)::int + 1,
    mod(n, 30) + 1
  from norm
$$;

create function public.eth_days_in_month(p_year int, p_month int)
returns int
language sql immutable set search_path = '' as $$
  select case
    when p_month between 1 and 12 then 30
    when p_month = 13 and mod(p_year, 4) = 3 then 6
    when p_month = 13 then 5
    else 0
  end
$$;

create function public.eth_to_date(p_year int, p_month int, p_day int)
returns date
language plpgsql immutable set search_path = '' as $$
declare
  v_jdn int;
  v_max int;
begin
  if p_month < 1 or p_month > 13 then
    raise exception 'Ethiopian month must be between 1 and 13.';
  end if;
  v_max := public.eth_days_in_month(p_year, p_month);
  if p_day < 1 or p_day > v_max then
    raise exception 'Invalid Ethiopian day % for year % month %.', p_day, p_year, p_month;
  end if;
  v_jdn := 1723856 + 365 * p_year + floor(p_year::numeric / 4)::int + 30 * (p_month - 1) + p_day - 1;
  return date '2000-01-01' + (v_jdn - 2451545);
end $$;

-- Monthly period boundaries in Ethiopian calendar, counting Pagume (13) with Nehase (12).
create function public.eth_period_bounds(p_date date)
returns table (period_start date, period_end_excl date, eth_year int, eth_month int)
language plpgsql immutable set search_path = '' as $$
declare
  v_y int;
  v_m int;
  v_d int;
  v_pm int;
begin
  select e.eth_year, e.eth_month, e.eth_day into v_y, v_m, v_d from public.date_to_eth(p_date) e;
  v_pm := case when v_m = 13 then 12 else v_m end;
  period_start := public.eth_to_date(v_y, v_pm, 1);
  if v_pm = 12 then
    period_end_excl := public.eth_to_date(v_y + 1, 1, 1);
  else
    period_end_excl := public.eth_to_date(v_y, v_pm + 1, 1);
  end if;
  eth_year := v_y;
  eth_month := v_pm;
  return next;
end $$;

create function public.next_recurring_date(p_current date, p_frequency text, p_anchor_day smallint)
returns date
language plpgsql immutable set search_path = '' as $$
declare
  v_next_month date;
  v_last_day int;
  v_ey int;
  v_em int;
  v_ed int;
begin
  if p_frequency = 'weekly' then
    return p_current + 7;
  elsif p_frequency = 'monthly' then
    v_next_month := (date_trunc('month', p_current) + interval '1 month')::date;
    v_last_day := extract(day from (v_next_month + interval '1 month' - interval '1 day'))::int;
    return v_next_month + (least(greatest(coalesce(p_anchor_day, extract(day from p_current)::smallint), 1), v_last_day) - 1);
  elsif p_frequency = 'ethiopian_monthly' then
    select e.eth_year, e.eth_month, e.eth_day into v_ey, v_em, v_ed from public.date_to_eth(p_current) e;
    -- Pagume counts with Nehase: 12 regular monthly cycles per Ethiopian year.
    if v_em >= 12 then
      v_ey := v_ey + 1;
      v_em := 1;
    else
      v_em := v_em + 1;
    end if;
    return public.eth_to_date(v_ey, v_em, least(greatest(coalesce(p_anchor_day, v_ed::smallint), 1), 30));
  end if;
  raise exception 'Unsupported recurring frequency: %', p_frequency;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Loans and debts (NOT income or expense; optionally move account balance)
-- ---------------------------------------------------------------------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  direction text not null check (direction in ('lent','borrowed')),
  counterparty text not null check (char_length(btrim(counterparty)) between 1 and 80),
  principal numeric(14,2) not null check (principal > 0),
  loan_date date not null check (loan_date between date '2000-01-01' and date '2100-01-01'),
  due_date date check (due_date is null or due_date >= loan_date),
  account_id uuid,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts(id, user_id)
);
create index loans_user_due on public.loans (user_id, due_date);
create index loans_account on public.loans (account_id);

create table public.loan_repayments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  loan_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  repayment_date date not null check (repayment_date between date '2000-01-01' and date '2100-01-01'),
  account_id uuid,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  foreign key (loan_id, user_id) references public.loans(id, user_id) on delete cascade,
  foreign key (account_id, user_id) references public.accounts(id, user_id)
);
create index loan_repayments_loan on public.loan_repayments (loan_id, repayment_date desc);
create index loan_repayments_account on public.loan_repayments (account_id);

-- ---------------------------------------------------------------------------
-- 5. Recurring transactions and immutable occurrence log
-- ---------------------------------------------------------------------------
create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  account_id uuid not null,
  destination_account_id uuid,
  category_id uuid,
  transaction_type text not null check (transaction_type in ('income','expense','transfer')),
  description text not null check (char_length(btrim(description)) between 1 and 70),
  amount numeric(14,2) not null check (amount > 0),
  fee numeric(14,2) not null default 0 check (fee >= 0),
  frequency text not null check (frequency in ('weekly','monthly','ethiopian_monthly')),
  start_date date not null check (start_date between date '2000-01-01' and date '2100-01-01'),
  next_due_date date not null check (next_due_date between date '2000-01-01' and date '2100-01-01'),
  anchor_day smallint not null default 1 check (anchor_day between 1 and 31),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts(id, user_id),
  foreign key (destination_account_id, user_id) references public.accounts(id, user_id),
  foreign key (category_id, user_id) references public.categories(id, user_id),
  check ((transaction_type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id and category_id is null)
      or (transaction_type <> 'transfer' and destination_account_id is null)),
  check (transaction_type <> 'expense' or category_id is not null),
  check (transaction_type <> 'income' or fee = 0),
  check (next_due_date >= start_date)
);
create index recurring_user_due on public.recurring_transactions (user_id, active, next_due_date);

create table public.recurring_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  recurring_id uuid not null,
  due_date date not null,
  status text not null check (status in ('confirmed','skipped')),
  transaction_id uuid unique,
  created_at timestamptz not null default now(),
  unique (recurring_id, due_date),
  foreign key (recurring_id, user_id) references public.recurring_transactions(id, user_id) on delete cascade,
  foreign key (transaction_id, user_id) references public.transactions(id, user_id) on delete set null (transaction_id),
  check (status <> 'skipped' or transaction_id is null)
);
create index recurring_occurrences_user on public.recurring_occurrences (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. Updated balance calculation (includes fees AND optional loan movements)
-- ---------------------------------------------------------------------------
create or replace function public.account_balance(p_account uuid) returns numeric
language sql stable set search_path = '' as $$
  select a.opening_balance
    + coalesce((
      select sum(case
        when t.transaction_type = 'income' then t.amount
        when t.transaction_type = 'transfer' and t.destination_account_id = a.id then t.amount
        when t.transaction_type = 'transfer' and t.account_id = a.id then -(t.amount + t.fee)
        else -(t.amount + t.fee)
      end)
      from public.transactions t
      where t.account_id = a.id or t.destination_account_id = a.id), 0)
    + coalesce((
      select sum(case when l.direction = 'borrowed' then l.principal else -l.principal end)
      from public.loans l
      where l.account_id = a.id), 0)
    + coalesce((
      select sum(case when l.direction = 'lent' then r.amount else -r.amount end)
      from public.loan_repayments r
      join public.loans l on l.id = r.loan_id and l.user_id = r.user_id
      where r.account_id = a.id), 0)
  from public.accounts a where a.id = p_account
$$;

-- ---------------------------------------------------------------------------
-- 7. Triggers for loans, repayments, and recurring rules
-- ---------------------------------------------------------------------------
create function public.guard_loan() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_ids uuid[] := '{}';
  v_repaid numeric;
  r record;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.profiles where id = old.user_id) then
    return old; -- full account deletion cascade
  end if;
  if tg_op <> 'INSERT' and old.account_id is not null then v_ids := v_ids || array[old.account_id]; end if;
  if tg_op <> 'DELETE' and new.account_id is not null then v_ids := v_ids || array[new.account_id]; end if;
  if array_length(v_ids, 1) > 0 then
    for r in select archived_at, account_name from public.accounts where id = any(v_ids) order by id for no key update loop
      if r.archived_at is not null then
        raise exception '% is archived. Restore it before changing its loan entries.', r.account_name;
      end if;
    end loop;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' then
    select coalesce(sum(amount), 0) into v_repaid from public.loan_repayments where loan_id = old.id;
    if new.principal < v_repaid then
      raise exception 'Loan principal cannot be less than the amount already repaid (%).', v_repaid;
    end if;
    if new.direction <> old.direction and v_repaid > 0 then
      raise exception 'Cannot change loan direction after repayments have been recorded.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger loans_guard before insert or update or delete on public.loans
  for each row execute function public.guard_loan();

create function public.check_loan_balances() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform public.assert_account(old.account_id); end if;
  if tg_op <> 'DELETE' then perform public.assert_account(new.account_id); end if;
  return null;
end $$;
create constraint trigger loans_balance after insert or update or delete on public.loans
  deferrable initially deferred for each row execute function public.check_loan_balances();

create function public.guard_loan_repayment() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_loan public.loans;
  v_repaid numeric;
  v_ids uuid[] := '{}';
  r record;
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.profiles where id = old.user_id) then
    return old; -- full account deletion cascade
  end if;
  if tg_op <> 'INSERT' and old.account_id is not null then v_ids := v_ids || array[old.account_id]; end if;
  if tg_op <> 'DELETE' and new.account_id is not null then v_ids := v_ids || array[new.account_id]; end if;
  if array_length(v_ids, 1) > 0 then
    for r in select archived_at, account_name from public.accounts where id = any(v_ids) order by id for no key update loop
      if r.archived_at is not null then
        raise exception '% is archived. Restore it before changing its repayments.', r.account_name;
      end if;
    end loop;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.loan_id <> old.loan_id then
    raise exception 'Cannot move a repayment to another loan.';
  end if;
  -- Lock the parent loan row to serialize concurrent repayments and block overpayment.
  select * into v_loan from public.loans where id = new.loan_id and user_id = new.user_id for update;
  if not found then
    raise exception 'Loan not found.';
  end if;
  select coalesce(sum(amount), 0) into v_repaid
  from public.loan_repayments
  where loan_id = new.loan_id and (tg_op = 'INSERT' or id <> old.id);
  if v_repaid + new.amount > v_loan.principal then
    raise exception 'Repayment exceeds the remaining balance (% left).', v_loan.principal - v_repaid;
  end if;
  return new;
end $$;
create trigger loan_repayments_guard before insert or update or delete on public.loan_repayments
  for each row execute function public.guard_loan_repayment();

create function public.check_repayment_balances() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform public.assert_account(old.account_id); end if;
  if tg_op <> 'DELETE' then perform public.assert_account(new.account_id); end if;
  return null;
end $$;
create constraint trigger loan_repayments_balance after insert or update or delete on public.loan_repayments
  deferrable initially deferred for each row execute function public.check_repayment_balances();

create function public.guard_recurring() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_ids uuid[] := array[new.account_id, new.destination_account_id];
  v_ed int;
  r record;
begin
  for r in select archived_at, account_name from public.accounts where id = any(v_ids) order by id for no key update loop
    if r.archived_at is not null then
      raise exception '% is archived. Restore it before setting a recurring transaction.', r.account_name;
    end if;
  end loop;
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id and c.category_type = new.transaction_type
  ) then
    raise exception 'Choose a category that matches the transaction type.';
  end if;
  if tg_op = 'INSERT' or new.start_date <> old.start_date or new.frequency <> old.frequency then
    if new.frequency = 'monthly' then
      new.anchor_day := extract(day from new.start_date)::smallint;
    elsif new.frequency = 'ethiopian_monthly' then
      select e.eth_day into v_ed from public.date_to_eth(new.start_date) e;
      new.anchor_day := least(v_ed, 30)::smallint;
    else
      new.anchor_day := 1;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger recurring_guard before insert or update on public.recurring_transactions
  for each row execute function public.guard_recurring();

-- Atomic recurring confirmation & skip. SECURITY INVOKER so RLS applies.
create function public.confirm_recurring(p_recurring uuid, p_due_date date)
returns uuid
language plpgsql set search_path = '' as $$
declare
  r public.recurring_transactions;
  v_tx_id uuid;
begin
  select * into r from public.recurring_transactions where id = p_recurring for update;
  if not found then
    raise exception 'Recurring transaction not found.';
  end if;
  if not r.active then
    raise exception 'This recurring transaction is paused.';
  end if;
  if r.next_due_date <> p_due_date then
    raise exception 'This due item has already been processed.';
  end if;

  insert into public.transactions (
    account_id, destination_account_id, category_id,
    transaction_type, description, amount, fee, transaction_date
  ) values (
    r.account_id, r.destination_account_id, r.category_id,
    r.transaction_type, r.description, r.amount, r.fee, p_due_date
  ) returning id into v_tx_id;

  insert into public.recurring_occurrences (recurring_id, due_date, status, transaction_id)
  values (r.id, p_due_date, 'confirmed', v_tx_id);

  update public.recurring_transactions
  set next_due_date = public.next_recurring_date(r.next_due_date, r.frequency, r.anchor_day),
      updated_at = now()
  where id = r.id;

  return v_tx_id;
end $$;

create function public.skip_recurring(p_recurring uuid, p_due_date date)
returns date
language plpgsql set search_path = '' as $$
declare
  r public.recurring_transactions;
  v_next date;
begin
  select * into r from public.recurring_transactions where id = p_recurring for update;
  if not found then
    raise exception 'Recurring transaction not found.';
  end if;
  if not r.active then
    raise exception 'This recurring transaction is paused.';
  end if;
  if r.next_due_date <> p_due_date then
    raise exception 'This due item has already been processed.';
  end if;

  insert into public.recurring_occurrences (recurring_id, due_date, status, transaction_id)
  values (r.id, p_due_date, 'skipped', null);

  v_next := public.next_recurring_date(r.next_due_date, r.frequency, r.anchor_day);
  update public.recurring_transactions
  set next_due_date = v_next,
      updated_at = now()
  where id = r.id;

  return v_next;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Loan views and summaries
-- ---------------------------------------------------------------------------
create view public.loan_balances with (security_invoker = true) as
  select
    l.*,
    coalesce((select sum(r.amount) from public.loan_repayments r where r.loan_id = l.id), 0) as repaid,
    l.principal - coalesce((select sum(r.amount) from public.loan_repayments r where r.loan_id = l.id), 0) as remaining,
    case
      when coalesce((select sum(r.amount) from public.loan_repayments r where r.loan_id = l.id), 0) >= l.principal then 'paid'
      when coalesce((select sum(r.amount) from public.loan_repayments r where r.loan_id = l.id), 0) > 0 then 'partial'
      else 'open'
    end as status
  from public.loans l;

create function public.loan_summary()
returns table (total_lent numeric, total_borrowed numeric, open_lent_count bigint, open_borrowed_count bigint)
language sql stable set search_path = '' as $$
  select
    coalesce(sum(remaining) filter (where direction = 'lent' and remaining > 0), 0),
    coalesce(sum(remaining) filter (where direction = 'borrowed' and remaining > 0), 0),
    count(*) filter (where direction = 'lent' and remaining > 0),
    count(*) filter (where direction = 'borrowed' and remaining > 0)
  from public.loan_balances
$$;

-- ---------------------------------------------------------------------------
-- 9. Updated reporting functions (fees count as spending; loans never do)
-- ---------------------------------------------------------------------------
create or replace function public.dashboard_totals(p_month date)
returns table (total_balance numeric, income numeric, expense numeric, month_income numeric, month_expense numeric)
language sql stable set search_path = '' as $$
  select
    coalesce((select sum(balance) from public.account_balances where archived_at is null), 0),
    coalesce(sum(amount) filter (where transaction_type = 'income'), 0),
    coalesce(sum(case when transaction_type = 'expense' then amount + fee when transaction_type = 'transfer' then fee else 0 end), 0),
    coalesce(sum(amount) filter (where transaction_type = 'income' and date_trunc('month', transaction_date) = date_trunc('month', p_month)), 0),
    coalesce(sum(case when transaction_type = 'expense' then amount + fee when transaction_type = 'transfer' then fee else 0 end)
      filter (where date_trunc('month', transaction_date) = date_trunc('month', p_month)), 0)
  from public.transactions
$$;

create or replace function public.monthly_report(p_today date, p_months int default 6)
returns table (month date, income numeric, expense numeric, closing_balance numeric)
language sql stable set search_path = '' as $$
  with m as (
    select (date_trunc('month', p_today) - make_interval(months => g))::date as month
    from generate_series(0, least(greatest(p_months, 1), 36) - 1) g
  )
  select
    m.month,
    coalesce((select sum(t.amount) from public.transactions t where t.transaction_type = 'income' and t.transaction_date >= m.month and t.transaction_date < m.month + interval '1 month'), 0),
    coalesce((select sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
              from public.transactions t where t.transaction_date >= m.month and t.transaction_date < m.month + interval '1 month'), 0),
    coalesce((select sum(a.opening_balance) from public.accounts a), 0)
      + coalesce((select sum(case
                  when t.transaction_type = 'income' then t.amount
                  when t.transaction_type = 'expense' then -(t.amount + t.fee)
                  else -t.fee end)
                  from public.transactions t where t.transaction_date < m.month + interval '1 month'), 0)
      + coalesce((select sum(case when l.direction = 'borrowed' then l.principal else -l.principal end)
                  from public.loans l where l.account_id is not null and l.loan_date < m.month + interval '1 month'), 0)
      + coalesce((select sum(case when l.direction = 'lent' then r.amount else -r.amount end)
                  from public.loan_repayments r join public.loans l on l.id = r.loan_id and l.user_id = r.user_id
                  where r.account_id is not null and r.repayment_date < m.month + interval '1 month'), 0)
  from m order by m.month
$$;

create or replace function public.category_spending(p_from date, p_to date)
returns table (name text, total numeric)
language sql stable set search_path = '' as $$
  select name, total from (
    select c.name, sum(t.amount + t.fee) as total
    from public.transactions t
    join public.categories c on c.id = t.category_id
    where t.transaction_type = 'expense' and t.transaction_date between p_from and p_to
    group by c.id, c.name
    union all
    select 'Transfer fees'::text as name, sum(t.fee) as total
    from public.transactions t
    where t.transaction_type = 'transfer' and t.fee > 0 and t.transaction_date between p_from and p_to
    having sum(t.fee) > 0
  ) s order by total desc, name asc
$$;

create or replace function public.budget_progress(p_month date)
returns table (category_id uuid, name text, amount numeric, spent numeric)
language sql stable set search_path = '' as $$
  select distinct on (c.name, b.category_id) b.category_id, c.name, b.amount,
    coalesce((select sum(t.amount + t.fee) from public.transactions t where t.category_id = b.category_id and t.transaction_type = 'expense'
      and date_trunc('month', t.transaction_date) = date_trunc('month', p_month)), 0)
  from public.budgets b join public.categories c on c.id = b.category_id
  where b.start_date <= p_month
  order by c.name, b.category_id, b.start_date desc
$$;

-- Ethiopian calendar reporting (Pagume counted with Nehase).
create function public.eth_dashboard_totals(p_date date)
returns table (total_balance numeric, income numeric, expense numeric, month_income numeric, month_expense numeric)
language sql stable set search_path = '' as $$
  with p as (select * from public.eth_period_bounds(p_date))
  select
    coalesce((select sum(balance) from public.account_balances where archived_at is null), 0),
    coalesce(sum(t.amount) filter (where t.transaction_type = 'income'), 0),
    coalesce(sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end), 0),
    coalesce(sum(t.amount) filter (where t.transaction_type = 'income' and t.transaction_date >= p.period_start and t.transaction_date < p.period_end_excl), 0),
    coalesce(sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
      filter (where t.transaction_date >= p.period_start and t.transaction_date < p.period_end_excl), 0)
  from p
  left join public.transactions t on true
  group by p.period_start, p.period_end_excl
$$;

create function public.eth_monthly_report(p_today date, p_months int default 12)
returns table (month date, period_end date, eth_year int, eth_month int, income numeric, expense numeric, closing_balance numeric)
language sql stable set search_path = '' as $$
  with cur as (
    select eth_year, eth_month from public.eth_period_bounds(p_today)
  ), seq as (
    select
      ((cur.eth_year * 12 + (cur.eth_month - 1)) - g) as idx
    from cur, generate_series(0, least(greatest(p_months, 1), 36) - 1) g
  ), periods as (
    select
      (idx / 12)::int as ey,
      (mod(idx, 12) + 1)::int as em
    from seq
  ), bounds as (
    select
      public.eth_to_date(ey, em, 1) as period_start,
      case when em = 12 then public.eth_to_date(ey + 1, 1, 1) else public.eth_to_date(ey, em + 1, 1) end as period_end_excl,
      ey,
      em
    from periods
  )
  select
    b.period_start as month,
    (b.period_end_excl - 1)::date as period_end,
    b.ey as eth_year,
    b.em as eth_month,
    coalesce((select sum(t.amount) from public.transactions t where t.transaction_type = 'income' and t.transaction_date >= b.period_start and t.transaction_date < b.period_end_excl), 0),
    coalesce((select sum(case when t.transaction_type = 'expense' then t.amount + t.fee when t.transaction_type = 'transfer' then t.fee else 0 end)
              from public.transactions t where t.transaction_date >= b.period_start and t.transaction_date < b.period_end_excl), 0),
    coalesce((select sum(a.opening_balance) from public.accounts a), 0)
      + coalesce((select sum(case
                  when t.transaction_type = 'income' then t.amount
                  when t.transaction_type = 'expense' then -(t.amount + t.fee)
                  else -t.fee end)
                  from public.transactions t where t.transaction_date < b.period_end_excl), 0)
      + coalesce((select sum(case when l.direction = 'borrowed' then l.principal else -l.principal end)
                  from public.loans l where l.account_id is not null and l.loan_date < b.period_end_excl), 0)
      + coalesce((select sum(case when l.direction = 'lent' then r.amount else -r.amount end)
                  from public.loan_repayments r join public.loans l on l.id = r.loan_id and l.user_id = r.user_id
                  where r.account_id is not null and r.repayment_date < b.period_end_excl), 0)
  from bounds b order by b.period_start
$$;

create function public.eth_budget_progress(p_date date)
returns table (category_id uuid, name text, amount numeric, spent numeric)
language sql stable set search_path = '' as $$
  with p as (select * from public.eth_period_bounds(p_date))
  select distinct on (c.name, b.category_id) b.category_id, c.name, b.amount,
    coalesce((select sum(t.amount + t.fee) from public.transactions t where t.category_id = b.category_id and t.transaction_type = 'expense'
      and t.transaction_date >= p.period_start and t.transaction_date < p.period_end_excl), 0)
  from p
  join public.budgets b on b.start_date <= (p.period_end_excl - 1)
  join public.categories c on c.id = b.category_id
  order by c.name, b.category_id, b.start_date desc
$$;

-- ---------------------------------------------------------------------------
-- 10. Account self-deletion (deletes ONLY auth.uid(), cascades everything)
-- ---------------------------------------------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated.';
  end if;
  delete from auth.users where id = v_uid;
end $$;

-- ---------------------------------------------------------------------------
-- 11. Row Level Security and least-privilege grants
-- ---------------------------------------------------------------------------
alter table public.loans enable row level security;
alter table public.loan_repayments enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.recurring_occurrences enable row level security;

do $$
declare t text;
begin
  foreach t in array array['loans','loan_repayments','recurring_transactions'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t||'_delete', t);
  end loop;
end $$;

-- Occurrence log: append-only via confirm_recurring / skip_recurring (no update/delete grants).
create policy recurring_occurrences_select on public.recurring_occurrences for select to authenticated using ((select auth.uid()) = user_id);
create policy recurring_occurrences_insert on public.recurring_occurrences for insert to authenticated with check ((select auth.uid()) = user_id);

revoke all on public.loans, public.loan_repayments, public.recurring_transactions, public.recurring_occurrences, public.loan_balances from anon, authenticated;

grant update (preferred_language, calendar_mode) on public.profiles to authenticated;
grant update (fee) on public.transactions to authenticated;

grant select, insert, delete on public.loans, public.loan_repayments, public.recurring_transactions to authenticated;
grant select, insert on public.recurring_occurrences to authenticated;
grant select on public.loan_balances to authenticated;

-- user_id is never updatable.
grant update (direction, counterparty, principal, loan_date, due_date, account_id, notes) on public.loans to authenticated;
grant update (amount, repayment_date, account_id, note) on public.loan_repayments to authenticated;
grant update (account_id, destination_account_id, category_id, transaction_type, description, amount, fee, frequency, start_date, next_due_date, anchor_day, active) on public.recurring_transactions to authenticated;

revoke execute on function
  public.date_to_eth(date),
  public.eth_days_in_month(int, int),
  public.eth_to_date(int, int, int),
  public.eth_period_bounds(date),
  public.next_recurring_date(date, text, smallint),
  public.confirm_recurring(uuid, date),
  public.skip_recurring(uuid, date),
  public.loan_summary(),
  public.eth_dashboard_totals(date),
  public.eth_monthly_report(date, int),
  public.eth_budget_progress(date),
  public.delete_my_account()
from public, anon;

grant execute on function
  public.date_to_eth(date),
  public.eth_days_in_month(int, int),
  public.eth_to_date(int, int, int),
  public.eth_period_bounds(date),
  public.next_recurring_date(date, text, smallint),
  public.confirm_recurring(uuid, date),
  public.skip_recurring(uuid, date),
  public.loan_summary(),
  public.eth_dashboard_totals(date),
  public.eth_monthly_report(date, int),
  public.eth_budget_progress(date),
  public.delete_my_account()
to authenticated;

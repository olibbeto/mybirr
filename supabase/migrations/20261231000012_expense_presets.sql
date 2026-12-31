-- Per-user quick expense presets (up to 5 per user) with RLS and ownership checks.

create table public.expense_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(14,2) check (amount is null or amount > 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index expense_presets_user_idx on public.expense_presets (user_id, sort_order, created_at);

create or replace function public.guard_expense_preset() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.expense_presets where user_id = new.user_id) >= 5 then
      raise exception 'You can have up to 5 quick presets.';
    end if;
  end if;
  new.name := btrim(new.name);
  if new.account_id is not null and not exists (
    select 1 from public.accounts a where a.id = new.account_id and a.user_id = new.user_id
  ) then
    raise exception 'Choose one of your own accounts.';
  end if;
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id and c.category_type = 'expense'
  ) then
    raise exception 'Choose one of your own expense categories.';
  end if;
  return new;
end $$;

create trigger expense_presets_guard
  before insert or update on public.expense_presets
  for each row execute function public.guard_expense_preset();

alter table public.expense_presets enable row level security;

create policy expense_presets_owner on public.expense_presets
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.expense_presets from anon, authenticated;
grant select, insert, delete on public.expense_presets to authenticated;
grant update (name, account_id, category_id, amount, sort_order) on public.expense_presets to authenticated;

-- Seed default 3 presets (Taxi -> Transportation, Food -> Food, Water -> Personal) for existing users
insert into public.expense_presets (user_id, name, category_id, sort_order)
select
  p.id,
  seed.preset_name,
  (
    select c.id
    from public.categories c
    where c.user_id = p.id and c.category_type = 'expense' and lower(c.name) = lower(seed.cat_name)
    limit 1
  ),
  seed.ord
from public.profiles p
cross join (
  values
    ('Taxi', 'Transportation', 1),
    ('Food', 'Food', 2),
    ('Water', 'Personal', 3)
) as seed(preset_name, cat_name, ord)
where not exists (
  select 1 from public.expense_presets ep where ep.user_id = p.id
);

-- Keep handle_new_user in sync so new signups receive the 3 starter presets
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
  insert into public.expense_presets (user_id, name, category_id, sort_order)
  select
    new.id,
    seed.preset_name,
    (
      select c.id
      from public.categories c
      where c.user_id = new.id and c.category_type = 'expense' and lower(c.name) = lower(seed.cat_name)
      limit 1
    ),
    seed.ord
  from (
    values
      ('Taxi', 'Transportation', 1),
      ('Food', 'Food', 2),
      ('Water', 'Personal', 3)
  ) as seed(preset_name, cat_name, ord);
  return new;
end $$;

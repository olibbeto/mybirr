-- Tables. Money is NUMERIC(14,2). Composite (id, user_id) foreign keys make it
-- impossible to reference another user's account or category.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  email text not null default '',
  preferred_currency text not null default 'ETB' check (preferred_currency in ('ETB','USD','EUR','GBP','KES','AED','SAR')),
  onboarded_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  account_name text not null check (char_length(btrim(account_name)) between 1 and 60),
  account_type text not null default 'bank' check (account_type in ('bank','mobile_money','cash','other')),
  opening_balance numeric(14,2) not null default 0,
  currency text not null default 'ETB',
  allow_overdraft boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (allow_overdraft or opening_balance >= 0)
);
create unique index accounts_name_unique on public.accounts (user_id, lower(account_name)) where archived_at is null;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  category_type text not null check (category_type in ('income','expense')),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index categories_name_unique on public.categories (user_id, category_type, lower(name));

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  account_id uuid not null,
  destination_account_id uuid,
  category_id uuid,
  transaction_type text not null check (transaction_type in ('income','expense','transfer')),
  description text not null check (char_length(btrim(description)) between 1 and 70),
  amount numeric(14,2) not null check (amount > 0),
  transaction_date date not null check (transaction_date between date '2000-01-01' and date '2100-01-01'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, user_id) references public.accounts(id, user_id),
  foreign key (destination_account_id, user_id) references public.accounts(id, user_id),
  foreign key (category_id, user_id) references public.categories(id, user_id),
  -- A transfer is ONE row, so debit and credit can never be separated.
  check ((transaction_type = 'transfer' and destination_account_id is not null and destination_account_id <> account_id and category_id is null)
      or (transaction_type <> 'transfer' and destination_account_id is null)),
  check (transaction_type <> 'expense' or category_id is not null)
);
create index transactions_user_date on public.transactions (user_id, transaction_date desc, created_at desc);
create index transactions_account on public.transactions (account_id);
create index transactions_destination on public.transactions (destination_account_id);
create index transactions_category on public.transactions (category_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  period text not null default 'monthly' check (period = 'monthly'),
  start_date date not null check (extract(day from start_date) = 1),
  created_at timestamptz not null default now(),
  unique (user_id, category_id, start_date),
  foreign key (category_id, user_id) references public.categories(id, user_id) on delete cascade
);
create index budgets_category on public.budgets (category_id);

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  target_amount numeric(14,2) not null check (target_amount > 0),
  current_amount numeric(14,2) not null default 0 check (current_amount >= 0),
  target_date date,
  created_at timestamptz not null default now()
);
create index savings_goals_user on public.savings_goals (user_id);

-- Add optional unique username on profiles + secure login email resolver.
alter table public.profiles
  add column username text check (
    username is null or (
      char_length(username) between 3 and 30
      and username ~ '^[a-zA-Z0-9_.-]+$'
    )
  );

create unique index profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

-- Keep handle_new_user in sync so signup metadata can populate username.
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
  select new.id, n, 'income' from unnest(array['Salary','Business','Gift','Other']) n;
  return new;
end $$;

-- Allow authenticated users to set/update their own username.
grant update (username) on public.profiles to authenticated;

-- Resolve either an email or username to the account's email for password sign-in.
-- SECURITY DEFINER so anon never gets SELECT on public.profiles.
create or replace function public.resolve_login_email(p_identifier text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_ident text := lower(btrim(coalesce(p_identifier, '')));
  v_email text;
begin
  if v_ident = '' then
    return null;
  end if;
  if position('@' in v_ident) > 0 then
    return v_ident;
  end if;
  select p.email into v_email
  from public.profiles p
  where lower(p.username) = v_ident
  limit 1;
  return v_email;
end $$;

-- Check whether a username is available before calling signUp.
create or replace function public.is_username_available(p_username text)
returns boolean
language sql security definer set search_path = '' as $$
  select not exists (
    select 1 from public.profiles where lower(username) = lower(btrim(p_username))
  )
$$;

revoke execute on function public.resolve_login_email(text), public.is_username_available(text) from public;
grant execute on function public.resolve_login_email(text), public.is_username_available(text) to anon, authenticated;

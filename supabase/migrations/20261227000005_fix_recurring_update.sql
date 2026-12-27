-- Fix column-level UPDATE privilege for confirm_recurring and skip_recurring:
-- recurring_guard already sets updated_at := now(), and authenticated does not
-- have direct UPDATE grant on updated_at.
create or replace function public.confirm_recurring(p_recurring uuid, p_due_date date)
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
  set next_due_date = public.next_recurring_date(r.next_due_date, r.frequency, r.anchor_day)
  where id = r.id;

  return v_tx_id;
end $$;

create or replace function public.skip_recurring(p_recurring uuid, p_due_date date)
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
  set next_due_date = v_next
  where id = r.id;

  return v_next;
end $$;

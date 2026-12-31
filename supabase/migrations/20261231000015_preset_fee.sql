-- Add optional default fee to per-user quick expense presets.

alter table public.expense_presets
  add column if not exists fee numeric(14,2) not null default 0 check (fee >= 0);

grant update (name, account_id, category_id, amount, fee, sort_order) on public.expense_presets to authenticated;

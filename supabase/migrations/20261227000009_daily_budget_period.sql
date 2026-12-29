-- Allow 'daily' period_type on budget_plans for daily income budgeting.
alter table public.budget_plans
  drop constraint if exists budget_plans_period_type_check;

alter table public.budget_plans
  add constraint budget_plans_period_type_check
  check (period_type in ('daily','weekly','monthly','custom'));

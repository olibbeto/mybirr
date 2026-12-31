-- Two-user isolation, balance, fee, loan, recurring, Ethiopian calendar and deletion tests.
-- Runs in a transaction and rolls back.
begin;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@test.local','{"full_name":"A"}'),
 ('00000000-0000-0000-0000-00000000000b','b@test.local','{"full_name":"B"}');

create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'FAIL: %', label; end if; raise notice 'PASS: %', label; end $$;
create function pg_temp.fails(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; set constraints all immediate; exception when others then set constraints all deferred; raise notice 'PASS: % (%)', label, sqlerrm; return; end;
  raise exception 'FAIL: % was allowed', label;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';

-- 1. Core balances & fees
insert into accounts (id, account_name, opening_balance) values
 ('10000000-0000-0000-0000-000000000001','CBE Bank',1000.10), ('10000000-0000-0000-0000-000000000002','Cash',0);
insert into transactions (account_id, transaction_type, description, amount, transaction_date)
 values ('10000000-0000-0000-0000-000000000001','income','Pay',0.20,'2026-12-01');
insert into transactions (account_id, category_id, transaction_type, description, amount, fee, transaction_date)
 select '10000000-0000-0000-0000-000000000001', id, 'expense','Taxi',100.30,5.00,'2026-12-02' from categories where name='Transportation';
insert into transactions (account_id, destination_account_id, transaction_type, description, amount, fee, transaction_date)
 values ('10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','transfer','ATM',400,2.50,'2026-12-03');
set constraints all immediate; set constraints all deferred;
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000001') = 492.50, 'source balance deducts amount and fees');
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000002') = 400.00, 'destination balance gets principal only');
select pg_temp.ok((select total_balance = 892.50 and income = 0.20 and expense = 107.80 from dashboard_totals('2026-12-01')), 'fees count as spending, transfer principal does not');
select log_daily_work('10000000-0000-0000-0000-000000000002', (select id from categories where name='Daily work' and category_type='income'), 'Work', 500, array[date '2026-12-14', date '2026-12-15', date '2026-12-18']);
set constraints all immediate; set constraints all deferred;
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000002') = 1900.00, 'daily work logs one transaction per worked day');
delete from transactions where description = 'Work';
set constraints all immediate; set constraints all deferred;
select set_budget((select id from categories where name='Transportation' and category_type='expense'), 500, '2026-12-01');
select pg_temp.ok((select spent = 105.30 from budget_progress('2026-12-01') where name = 'Transportation'), 'budget includes expense fee');
select pg_temp.ok((select total = 2.50 from category_spending('2026-12-01','2026-12-31') where name = 'Transfer fees'), 'category spending includes transfer fees');
select pg_temp.fails($q$insert into transactions (account_id,transaction_type,description,amount,fee,transaction_date) values ('10000000-0000-0000-0000-000000000001','income','bad',10,1,'2026-12-04')$q$, 'income cannot have fee');
select pg_temp.fails($q$insert into transactions (account_id,destination_account_id,transaction_type,description,amount,fee,transaction_date) values ('10000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','transfer','x',400,1,'2026-12-04')$q$, 'transfer fee cannot overdraw account');
select pg_temp.fails($q$insert into transactions (account_id,transaction_type,description,amount,transaction_date) values ('10000000-0000-0000-0000-000000000001','income','x',-5,'2026-12-04')$q$, 'negative amount blocked');
select pg_temp.fails($q$update accounts set archived_at=now() where account_name='Cash'$q$, 'archive with money blocked');
select pg_temp.fails($q$update accounts set opening_balance=1 where account_name='CBE Bank'$q$, 'opening balance cannot cause overdraft');
select pg_temp.fails($q$update transactions set user_id='00000000-0000-0000-0000-00000000000b'$q$, 'ownership cannot be reassigned');

-- 2. Loans & partial repayments (not income/expense, no overpayment)
insert into loans (id, direction, counterparty, principal, loan_date, due_date, account_id) values
 ('20000000-0000-0000-0000-000000000001','lent','Abebe',100.00,'2026-12-05','2027-01-05','10000000-0000-0000-0000-000000000001'),
 ('20000000-0000-0000-0000-000000000002','borrowed','Kebede',50.00,'2026-12-06',null,'10000000-0000-0000-0000-000000000002');
set constraints all immediate; set constraints all deferred;
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000001') = 392.50, 'lent loan debits linked account');
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000002') = 450.00, 'borrowed loan credits linked account');
select pg_temp.ok((select income = 0.20 and expense = 107.80 from dashboard_totals('2026-12-01')), 'loans are not income or expense');
insert into loan_repayments (loan_id, amount, repayment_date, account_id) values
 ('20000000-0000-0000-0000-000000000001', 40.00, '2026-12-07', '10000000-0000-0000-0000-000000000001');
set constraints all immediate; set constraints all deferred;
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000001') = 432.50, 'lent repayment credits account');
select pg_temp.ok((select remaining = 60.00 and status = 'partial' from loan_balances where id = '20000000-0000-0000-0000-000000000001'), 'partial repayment updates remaining and status');
select pg_temp.fails($q$insert into loan_repayments (loan_id, amount, repayment_date) values ('20000000-0000-0000-0000-000000000001', 60.01, '2026-12-08')$q$, 'loan overpayment blocked');
select pg_temp.fails($q$update loans set principal = 30.00 where id = '20000000-0000-0000-0000-000000000001'$q$, 'cannot reduce principal below repaid');
select pg_temp.ok((select total_lent = 60.00 and total_borrowed = 50.00 from loan_summary()), 'loan summary sums remaining accurately');

-- 3. Recurring transactions (weekly, monthly, ethiopian_monthly) & double-post prevention
insert into recurring_transactions (id, account_id, category_id, transaction_type, description, amount, fee, frequency, start_date, next_due_date)
 select '30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001', id, 'expense','Rent',10.00,1.00,'ethiopian_monthly','2026-08-22','2026-08-22'
 from categories where name='Housing' and category_type='expense';
select confirm_recurring('30000000-0000-0000-0000-000000000001', '2026-08-22');
set constraints all immediate; set constraints all deferred;
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000001') = 421.50, 'confirm recurring posts amount and fee atomically');
-- 2026-08-22 is Nehase 16, 2018 EC; next ethiopian_monthly must be Meskerem 16, 2019 EC = 2026-09-26 (Pagume skipped)
select pg_temp.ok((select next_due_date = date '2026-09-26' from recurring_transactions where id = '30000000-0000-0000-0000-000000000001'), 'ethiopian_monthly jumps from Nehase to Meskerem');
select pg_temp.fails($q$select confirm_recurring('30000000-0000-0000-0000-000000000001', '2026-08-22')$q$, 'double-posting recurring item blocked');
select skip_recurring('30000000-0000-0000-0000-000000000001', '2026-09-26');
select pg_temp.ok((select count(*) = 2 from recurring_occurrences where recurring_id = '30000000-0000-0000-0000-000000000001'), 'confirmed and skipped occurrences recorded');
select pg_temp.fails($q$select skip_recurring('30000000-0000-0000-0000-000000000001', '2026-09-26')$q$, 'double-skipping blocked');
select pg_temp.fails($q$update recurring_transactions set user_id = '00000000-0000-0000-0000-00000000000b'$q$, 'recurring ownership cannot be reassigned');

-- 4. Ethiopian calendar conversion & Pagume counted with Nehase
select pg_temp.ok((select eth_year = 2019 and eth_month = 4 and eth_day = 18 from date_to_eth(date '2026-12-27')), 'date_to_eth matches 2026-12-27');
select pg_temp.ok(eth_to_date(2019, 4, 18) = date '2026-12-27', 'eth_to_date round-trips');
select pg_temp.ok((select eth_month = 12 and period_start = date '2026-08-07' and period_end_excl = date '2026-09-11' from eth_period_bounds(date '2026-09-09')), 'Pagume belongs to Nehase period');

-- 5. Two-user isolation (user B attacks user A)
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((select count(*) from accounts)=0 and (select count(*) from transactions)=0 and (select count(*) from account_balances)=0, 'B sees none of A''s core rows');
select pg_temp.ok((select count(*) from loans)=0 and (select count(*) from loan_repayments)=0 and (select count(*) from loan_balances)=0, 'B sees none of A''s loan rows');
select pg_temp.ok((select count(*) from recurring_transactions)=0 and (select count(*) from recurring_occurrences)=0, 'B sees none of A''s recurring rows');
select pg_temp.ok((select count(*) from profiles)=1 and (select count(*) from categories)=14, 'B sees only own profile and categories');
select pg_temp.ok(account_balance('10000000-0000-0000-0000-000000000001') is null, 'B cannot read A''s balance by id');
update accounts set account_name='hacked'; delete from transactions; delete from accounts;
update loans set counterparty='hacked'; delete from loans; delete from loan_repayments;
update recurring_transactions set description='hacked'; delete from recurring_transactions;
select pg_temp.fails($q$insert into accounts (user_id,account_name) values ('00000000-0000-0000-0000-00000000000a','x')$q$, 'B cannot insert account as A');
select pg_temp.fails($q$insert into transactions (account_id,transaction_type,description,amount,transaction_date) values ('10000000-0000-0000-0000-000000000001','income','x',1,'2026-12-04')$q$, 'B cannot use A''s account');
select pg_temp.fails($q$insert into loan_repayments (loan_id,amount,repayment_date) values ('20000000-0000-0000-0000-000000000001',1,'2026-12-09')$q$, 'B cannot repay A''s loan');
select pg_temp.fails($q$insert into loans (direction,counterparty,principal,loan_date,account_id) values ('lent','x',1,'2026-12-09','10000000-0000-0000-0000-000000000001')$q$, 'B cannot link loan to A''s account');
select pg_temp.fails($q$select confirm_recurring('30000000-0000-0000-0000-000000000001','2026-10-26')$q$, 'B cannot confirm A''s recurring rule');
select pg_temp.fails($q$select skip_recurring('30000000-0000-0000-0000-000000000001','2026-10-26')$q$, 'B cannot skip A''s recurring rule');

set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.ok((select count(*) from accounts where account_name <> 'hacked')=2 and (select count(*) from transactions)=4 and (select count(*) from loans where counterparty <> 'hacked')=2 and (select count(*) from recurring_transactions where description <> 'hacked')=1, 'B changed nothing of A''s');

-- 6. Anonymous has no access
set local role anon;
select pg_temp.fails('select * from public.accounts', 'anonymous has no access to accounts');
select pg_temp.fails('select * from public.loans', 'anonymous has no access to loans');
select pg_temp.fails('select * from public.recurring_transactions', 'anonymous has no access to recurring');
select pg_temp.fails('select * from public.expense_presets', 'anonymous has no access to expense_presets');
select pg_temp.fails('select * from public.budget_rollovers', 'anonymous has no access to budget_rollovers');
select pg_temp.fails('select public.delete_my_account()', 'anonymous cannot delete accounts');

-- 6b. Two-user isolation for expense_presets
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.expense_presets (name, amount) values ('A Taxi', 50);
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((select count(*) from public.expense_presets where name = 'A Taxi') = 0, 'B cannot see A''s expense presets');
update public.expense_presets set name = 'hacked' where name = 'A Taxi';
delete from public.expense_presets where name = 'A Taxi';
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select pg_temp.ok((select count(*) from public.expense_presets where name = 'A Taxi') = 1, 'B cannot update or delete A''s expense presets');

-- 6c. Two-user isolation for budget_rollovers
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.savings_goals (goal_name, target_amount) values ('A Goal', 1000);
insert into public.budget_rollovers (period_key, goal_id, amount)
select '2026-11', id, 100 from public.savings_goals where goal_name = 'A Goal' limit 1;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select pg_temp.ok((select count(*) from public.budget_rollovers where period_key = '2026-11') = 0, 'B cannot see A''s budget rollovers');
select pg_temp.fails('insert into public.budget_rollovers (period_key, goal_id, amount) values (''2026-11'', (select id from public.savings_goals limit 1), 50)', 'B cannot link a rollover to A''s goal');

-- 7. Self-service account deletion removes all user data and leaves user B untouched
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.delete_my_account();
reset role;
set constraints all immediate;
select pg_temp.ok((select count(*) from public.transactions)=0 and (select count(*) from public.loans)=0 and (select count(*) from public.recurring_transactions)=0 and (select count(*) from public.profiles where id='00000000-0000-0000-0000-00000000000a')=0, 'delete_my_account removes all of A''s data');
select pg_temp.ok((select count(*) from public.profiles where id='00000000-0000-0000-0000-00000000000b')=1, 'B is untouched after A deletes account');
rollback;

# Security test plan (two accounts)

## Automated
1. `supabase/tests/rls_and_balances.sql`: isolation and balance rules on plain PostgreSQL.
   Run `local_auth_stub.sql`, then the migrations, then this file, on an EMPTY local database. Never run the stub on Supabase.
2. `npm run test:isolation`: the same attacks through the real Supabase API, using two confirmed test users (see the script header).

## Manual, in two separate browsers (user A and user B)
| Step | Expected |
|---|---|
| A creates accounts, a transaction, a budget and a goal | Visible to A |
| B opens Dashboard, Accounts, Transactions, Budgets, Goals, Reports | None of A's records or totals |
| B opens A's `/transactions/<id>` URL | Page not found |
| B opens `/transactions?account=<A's account id>` and exports CSV | No rows |
| Signed out, open `/dashboard` or `/transactions/export` | Redirected to login |
| A logs out, then presses Back and reloads | Redirected to login |

## Why it holds
- Row Level Security on all six tables, keyed on `auth.uid()`; no access for `anon`.
- `user_id` defaults to `auth.uid()` in Postgres, is never read from a form, and cannot be updated.
- Composite foreign keys `(account_id, user_id)` block references to another user's account or category.
- The view uses `security_invoker`, and reporting functions run as the caller, so RLS applies.
- The app uses only the publishable key. No service-role key or database password is needed anywhere.

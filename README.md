# MyBirr
Know where every birr goes. A multi-user personal finance app: Next.js (App Router), TypeScript, Tailwind CSS, Supabase (Auth + PostgreSQL), deployable on Vercel.

## 1. Set up Supabase
1. Create a project at supabase.com.
2. In **SQL Editor**, run the four files in `supabase/migrations/` **in filename order**, once each.
   (Or with the CLI: `npx supabase init`, `npx supabase link`, `npx supabase db push`.)
3. **Authentication > Providers > Email**: keep "Confirm email" on.
4. **Authentication > URL Configuration**: Site URL `http://localhost:3000`, and add redirect URL `http://localhost:3000/**`.
5. **Set up custom SMTP before inviting anyone** (Authentication > Emails > SMTP Settings; Resend, Brevo, Postmark, SES and others work).
   Supabase's built-in sender only delivers to your own project team, at a very low hourly limit. Without SMTP, public sign-up does not work.
6. Recommended, once SMTP is on: edit two email templates so links also work when opened on a different device.
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`

   With the default templates, a link must be opened in the same browser that requested it. (New free projects cannot edit templates until SMTP is set up.)

## 2. Run locally (Node 20.9+, Node 22 recommended)
```bash
npm install
cp .env.example .env.local   # add your Project URL and Publishable key (Settings > API Keys)
npm run dev                  # http://localhost:3000
```
Checks: `npm test`, `npm run typecheck`, `npm run build`, `npm run test:isolation` (see `docs/SECURITY_TEST_PLAN.md`).

## 3. Push to GitHub
```bash
git init && git add . && git commit -m "MyBirr"
git branch -M main
git remote add origin https://github.com/<you>/mybirr.git
git push -u origin main
```

## 4. Deploy to Vercel
1. Vercel > **Add New > Project**, import the repository (Next.js is detected).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then deploy.
3. In Supabase URL Configuration, change Site URL to your Vercel address and add `https://<your-app>.vercel.app/**`.
4. Redeploy whenever you change the variables (they are built into the app).

## How money works
- Amounts are `NUMERIC(14,2)`; all totals are added up in PostgreSQL, not in JavaScript.
- Balance = opening balance + income − expenses − transfers out + transfers in.
- A transfer is a single database row, so it cannot debit one account without crediting the other.
- Overdraft is off unless enabled per account. The database checks this on every add, edit and delete, and locks accounts so two simultaneous expenses cannot both overspend.
- An account can be archived only at zero balance. Its history is kept.
- One currency per user. Changing it relabels amounts; there is no exchange conversion.
- "Today" and "this month" use Addis Ababa time (`src/lib/dates.ts`).
- Budgets repeat monthly until changed; unused amounts do not roll over. Savings goals do not move money.

## Added features
- **Recurring transactions** (`weekly`, `monthly`, `ethiopian_monthly`) with manual confirm/skip and atomic DB locking so items cannot double-post.
- **Loans & debts** with optional linked account movements, partial repayments, and DB-enforced no-overpayment. Loans are never counted as income or expense.
- **Optional fees** on expenses and transfers. Fees leave the source account and count as spending.
- **Ethiopian calendar** (optional) for display, date entry, monthly budgets, and reports (Pagume counted with Nehase).
- **Amharic & English** (`en` / `am`) language switch before and after login.
- **Browser-only SMS paste parser** for Ethiopian banks and Telebirr to pre-fill transactions for review before saving.
- **Installable PWA** with manifest, PNG icons, quick-add expense shortcut (`/quick-add`), and a service worker that never caches personal pages.
- **Full JSON export** (`/settings/export`) and **password-confirmed self-service account deletion** via `delete_my_account()` (no service-role key).

## Not included
Equb/iddir, changing email address, live bank or Telebirr connections, and import of data saved by the old single-file version (kept in `docs/original-mybirr.html`).

## Layout
```
src/app          pages, server actions (app/actions), email-link handler (auth/confirm), CSV export
src/components   forms, lists, charts, navigation
src/lib          Supabase server client, auth guard, money, dates, CSV, queries
src/proxy.ts     session refresh and protected routes
supabase         migrations and SQL tests
```

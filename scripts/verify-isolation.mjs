// Two-account isolation check against your real Supabase project.
// Create two CONFIRMED test users, then set TEST_A_EMAIL, TEST_A_PASSWORD, TEST_B_EMAIL, TEST_B_PASSWORD in .env.local.
import { createClient } from '@supabase/supabase-js';

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
async function signIn(who) {
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signInWithPassword({ email: process.env[`TEST_${who}_EMAIL`], password: process.env[`TEST_${who}_PASSWORD`] });
  if (error) throw new Error(`Sign in ${who}: ${error.message}`);
  return { db, id: data.user.id };
}
let failed = 0;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failed++; };

const a = await signIn('A'), b = await signIn('B');
const account = await a.db.from('accounts').insert({ account_name: `isolation-${Date.now()}`, opening_balance: '100.00' }).select().single();
if (account.error) throw account.error;
const id = account.data.id;
const tx = await a.db.from('transactions').insert({ account_id: id, transaction_type: 'income', description: 'secret', amount: '1.00', transaction_date: '2026-01-01' }).select().single();
if (tx.error) throw tx.error;

try {
  for (const table of ['accounts', 'transactions', 'account_balances', 'categories', 'budgets', 'savings_goals', 'loans', 'loan_repayments', 'loan_balances', 'recurring_transactions', 'recurring_occurrences']) {
    const r = await b.db.from(table).select('user_id').eq('user_id', a.id);
    check(!r.error && r.data.length === 0, `B cannot read A's ${table}`);
  }
  const u = await b.db.from('accounts').update({ account_name: 'hacked' }).eq('id', id).select();
  check(!u.data?.length, "B cannot rename A's account");
  const d = await b.db.from('transactions').delete().eq('id', tx.data.id).select();
  check(!d.data?.length, "B cannot delete A's transaction");
  check(Boolean((await b.db.from('accounts').insert({ user_id: a.id, account_name: 'planted' })).error), 'B cannot insert as A');
  check(Boolean((await b.db.from('transactions').insert({ account_id: id, transaction_type: 'income', description: 'x', amount: '1', transaction_date: '2026-01-01' })).error), "B cannot post into A's account");
  const anon = createClient(url, key, { auth: { persistSession: false } });
  const n = await anon.from('accounts').select('id');
  check(Boolean(n.error) || n.data.length === 0, 'Signed-out visitors read nothing');
  const after = await a.db.from('account_balances').select('account_name,balance').eq('id', id).single();
  check(after.data?.account_name !== 'hacked' && Number(after.data?.balance) === 101, "A's data is unchanged");
} finally {
  await a.db.from('transactions').delete().eq('id', tx.data.id);
  await a.db.from('accounts').delete().eq('id', id);
}
process.exit(failed ? 1 : 0);

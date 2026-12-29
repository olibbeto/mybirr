import Link from 'next/link';
import { DateField } from '@/components/DateField';
import { TransactionForm } from '@/components/TransactionForm';
import { TxList } from '@/components/TxList';
import { requireUser } from '@/lib/auth';
import { todayISO } from '@/lib/dates';
import { fmt, getDict } from '@/lib/i18n';
import { filteredTransactions, loadLists, type Filters, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Transactions' };
const SIZE = 25;

export default async function Transactions({ searchParams }: { searchParams: Promise<Filters & { page?: string }> }) {
  const { page: rawPage, ...filters } = await searchParams;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const page = Math.max(1, Math.floor(Number(rawPage)) || 1);
  const [lists, result] = await Promise.all([loadLists(supabase), filteredTransactions(supabase, filters).range((page - 1) * SIZE, page * SIZE - 1)]);
  if (result.error && result.error.code !== 'PGRST103') throw new Error('Could not load transactions.');
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]);
  const link = (n: number) => { const q = new URLSearchParams(query); q.set('page', String(n)); return `/transactions?${q}`; };
  const cur = profile.preferred_currency;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{d.tx.title}</h1>
        <div className="flex gap-2">
          <Link href="/quick-add" className="btn-soft">+ {d.common.quickAdd}</Link>
          <a className="btn-soft" href={`/transactions/export?${query}`}>{d.tx.exportCsv}{query.size ? d.tx.filtered : ''}</a>
        </div>
      </div>
      <details className="card">
        <summary className="cursor-pointer font-bold text-birr">{d.tx.addTx}</summary>
        <div className="mt-3 max-w-xl">
          <TransactionForm accounts={lists.accounts} categories={lists.categories} today={todayISO()} currency={cur} locale={locale} calendar={calendar} defaultDailyRate={profile.default_daily_rate} />
        </div>
      </details>
      <form key={query.toString()} className="card grid grid-cols-2 gap-3 md:grid-cols-4">
        <label className="col-span-2">{d.common.search}<input name="q" defaultValue={filters.q} placeholder={d.tx.descSearchPlaceholder} /></label>
        <label>{d.common.type}
          <select name="type" defaultValue={filters.type}>
            <option value="">{d.types.allActivity}</option>
            <option value="expense">{d.types.expenses}</option>
            <option value="income">{d.types.income}</option>
            <option value="transfer">{d.types.transfers}</option>
          </select>
        </label>
        <label>{d.common.category}
          <select name="category" defaultValue={filters.category}>
            <option value="">{d.tx.allCategories}</option>
            {lists.categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({d.types[c.category_type]})</option>)}
          </select>
        </label>
        <label>{d.common.account}
          <select name="account" defaultValue={filters.account}>
            <option value="">{d.tx.allAccounts}</option>
            {lists.accounts.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
          </select>
        </label>
        <DateField name="from" label={d.tx.fromDate} calendar={calendar} locale={locale} defaultValue={filters.from ?? ''} allowEmpty />
        <DateField name="to" label={d.tx.toDate} calendar={calendar} locale={locale} defaultValue={filters.to ?? ''} allowEmpty />
        <div className="flex items-end gap-2">
          <button className="btn flex-1">{d.common.filter}</button>
          <Link href="/transactions" className="btn-soft">{d.common.clear}</Link>
        </div>
      </form>
      <div className="card">
        <p className="hint">{fmt(d.tx.found, { n: result.count ?? 0 })}</p>
        <TxList items={(result.data ?? []) as Tx[]} {...lists} currency={cur} editable empty={query.size ? d.tx.noMatches : undefined} locale={locale} calendar={calendar} />
        <div className="mt-3 flex justify-between">
          {page > 1 ? <Link className="btn-soft" href={link(page - 1)}>{d.common.newer}</Link> : <span />}
          {page * SIZE < (result.count ?? 0) && <Link className="btn-soft" href={link(page + 1)}>{d.common.older}</Link>}
        </div>
      </div>
    </>
  );
}

import Link from 'next/link';
import { DateField } from '@/components/DateField';
import { TransactionForm } from '@/components/TransactionForm';
import { TxList } from '@/components/TxList';
import { requireUser } from '@/lib/auth';
import { monthEnd, monthStart, todayISO } from '@/lib/dates';
import { ethPeriodBounds, isoToJdn, jdnToIso } from '@/lib/ethiopian';
import { fmt, getDict } from '@/lib/i18n';
import { filteredTransactions, loadLists, type Filters, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Transactions' };
const SIZE = 25;

function mondayOfWeek(iso: string): string {
  const dow = new Date(iso + 'T00:00:00Z').getUTCDay();
  return jdnToIso(isoToJdn(iso) + (dow === 0 ? -6 : 1 - dow));
}

export default async function Transactions({ searchParams }: { searchParams: Promise<Filters & { page?: string }> }) {
  const { page: rawPage, ...filters } = await searchParams;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const weekFrom = mondayOfWeek(today);
  const monthBounds = calendar === 'ethiopian'
    ? { start: ethPeriodBounds(today).start, end: ethPeriodBounds(today).end }
    : { start: monthStart(today), end: monthEnd(today) };

  const page = Math.max(1, Math.floor(Number(rawPage)) || 1);
  const [lists, budgetsRes] = await Promise.all([
    loadLists(supabase),
    filters.unbudgeted === '1'
      ? supabase.from('budgets').select('category_id').lte('start_date', monthBounds.end)
      : Promise.resolve({ data: [] as Array<{ category_id: string }> }),
  ]);
  const budgetedIds = Array.from(new Set((budgetsRes.data ?? []).map((b) => b.category_id)));
  const result = await filteredTransactions(supabase, filters, budgetedIds).range((page - 1) * SIZE, page * SIZE - 1);
  if (result.error && result.error.code !== 'PGRST103') throw new Error('Could not load transactions.');
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]);
  const link = (n: number) => { const q = new URLSearchParams(query); q.set('page', String(n)); return `/transactions?${q}`; };
  const cur = profile.preferred_currency;

  const rangeHref = (from: string, to: string, active: boolean) => {
    const q = new URLSearchParams(query);
    if (active) {
      q.delete('from');
      q.delete('to');
    } else {
      q.set('from', from);
      q.set('to', to);
    }
    q.delete('page');
    return `/transactions${q.size ? `?${q}` : ''}`;
  };
  const toggleUnbudgetedHref = () => {
    const q = new URLSearchParams(query);
    if (filters.unbudgeted === '1') q.delete('unbudgeted');
    else q.set('unbudgeted', '1');
    q.delete('page');
    return `/transactions${q.size ? `?${q}` : ''}`;
  };

  const todayActive = filters.from === today && filters.to === today;
  const weekActive = filters.from === weekFrom && filters.to === today;
  const monthActive = filters.from === monthBounds.start && filters.to === today;
  const unbudgetedActive = filters.unbudgeted === '1';

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>{d.tx.title}</h1>
        <a className="btn-soft" href={`/transactions/export?${query}`}>{d.tx.exportCsv}{query.size ? d.tx.filtered : ''}</a>
      </div>
      <details className="card">
        <summary className="cursor-pointer font-bold text-birr">{d.tx.addTx}</summary>
        <div className="mt-3 max-w-xl">
          <TransactionForm accounts={lists.accounts} categories={lists.categories} today={today} currency={cur} locale={locale} calendar={calendar} defaultDailyRate={profile.default_daily_rate} />
        </div>
      </details>
      <div className="flex flex-wrap gap-2" role="group" aria-label={d.common.filter}>
        <Link href={rangeHref(today, today, todayActive)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${todayActive ? 'bg-birr text-white' : 'border border-line bg-white text-ink hover:border-birr/60'}`}>
          {d.tx.chipToday}
        </Link>
        <Link href={rangeHref(weekFrom, today, weekActive)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${weekActive ? 'bg-birr text-white' : 'border border-line bg-white text-ink hover:border-birr/60'}`}>
          {d.tx.chipWeek}
        </Link>
        <Link href={rangeHref(monthBounds.start, today, monthActive)} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${monthActive ? 'bg-birr text-white' : 'border border-line bg-white text-ink hover:border-birr/60'}`}>
          {d.tx.chipMonth}
        </Link>
        <Link href={toggleUnbudgetedHref()} className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${unbudgetedActive ? 'bg-birr text-white' : 'border border-line bg-white text-ink hover:border-birr/60'}`}>
          {d.tx.chipUnbudgeted}
        </Link>
      </div>
      <form key={query.toString()} className="card grid grid-cols-2 gap-3 md:grid-cols-4">
        {filters.unbudgeted === '1' && <input type="hidden" name="unbudgeted" value="1" />}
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

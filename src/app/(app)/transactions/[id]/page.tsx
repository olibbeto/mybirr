import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TransactionForm } from '@/components/TransactionForm';
import { requireUser } from '@/lib/auth';
import { todayISO } from '@/lib/dates';
import { getDict } from '@/lib/i18n';
import { loadLists, type Tx } from '@/lib/transactions';

export const metadata = { title: 'Edit transaction' };

export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const [{ data }, lists] = await Promise.all([supabase.from('transactions').select('*').eq('id', id).maybeSingle(), loadLists(supabase)]);
  if (!data) notFound();
  return (
    <div className="card mx-auto max-w-xl">
      <div className="mb-3 flex items-center justify-between">
        <h1>{d.tx.editTx}</h1>
        <Link href="/transactions" className="btn-soft">{d.common.cancel}</Link>
      </div>
      <TransactionForm tx={data as Tx} {...lists} today={todayISO()} currency={profile.preferred_currency} locale={locale} calendar={calendar} />
    </div>
  );
}

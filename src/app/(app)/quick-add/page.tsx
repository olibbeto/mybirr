import Link from 'next/link';
import { TransactionForm } from '@/components/TransactionForm';
import { requireUser } from '@/lib/auth';
import { todayISO } from '@/lib/dates';
import { getDict } from '@/lib/i18n';
import { loadExpensePresets, loadLists } from '@/lib/transactions';

export const metadata = { title: 'Quick add expense' };

export default async function QuickAddPage() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const [lists, presets] = await Promise.all([loadLists(supabase), loadExpensePresets(supabase)]);

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1>{d.quickAdd.title}</h1>
          <p className="hint">{d.quickAdd.subtitle}</p>
        </div>
        <Link href="/dashboard" className="btn-soft">{d.quickAdd.backToDashboard}</Link>
      </div>
      <div className="card">
        <TransactionForm
          accounts={lists.accounts}
          categories={lists.categories}
          today={todayISO()}
          currency={profile.preferred_currency}
          locale={locale}
          calendar={calendar}
          expenseOnly
          presets={presets}
        />
      </div>
    </div>
  );
}

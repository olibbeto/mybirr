import { requireUser } from '@/lib/auth';
import { toCsv } from '@/lib/csv';
import { todayISO } from '@/lib/dates';
import { filteredTransactions, loadLists, type Tx } from '@/lib/transactions';

export async function GET(request: Request) {
  const { supabase, profile } = await requireUser();
  const filters = Object.fromEntries(new URL(request.url).searchParams);
  const { accounts, categories } = await loadLists(supabase);
  const account = (id: string | null) => accounts.find((a) => a.id === id)?.account_name ?? '';
  const rows: (string | number | null)[][] = [['Date', 'Type', 'Description', `Amount ${profile.preferred_currency}`, `Fee ${profile.preferred_currency}`, 'Category', 'Account / From', 'To']];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await filteredTransactions(supabase, filters).range(from, from + page - 1);
    if (error) return new Response('Export failed. Try again.', { status: 500 });
    for (const t of data as Tx[])
      rows.push([t.transaction_date, t.transaction_type, t.description, t.amount, t.fee ?? 0, categories.find((c) => c.id === t.category_id)?.name ?? '', account(t.account_id), account(t.destination_account_id)]);
    if (data.length < page) break;
  }
  return new Response('\uFEFF' + toCsv(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="mybirr-transactions-${todayISO()}.csv"`, 'Cache-Control': 'no-store' },
  });
}

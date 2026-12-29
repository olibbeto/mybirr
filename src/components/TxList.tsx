import Link from 'next/link';
import { deleteTransaction } from '@/app/actions/data';
import { formatDisplayDate } from '@/lib/dates';
import type { CalendarMode } from '@/lib/ethiopian';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Account, Category, Tx } from '@/lib/transactions';
import { ActionForm } from './ActionForm';

const tone = { income: 'text-birr', expense: 'text-spend', transfer: 'text-move' };
const sign = { income: '+', expense: '−', transfer: '⇄' };

export function TxList({
  items,
  accounts,
  categories,
  currency,
  editable,
  empty,
  locale = 'en',
  calendar = 'gregorian',
}: {
  items: Tx[];
  accounts: Account[];
  categories: Category[];
  currency: string;
  editable?: boolean;
  empty?: string;
  locale?: Locale;
  calendar?: CalendarMode;
}) {
  const d = getDict(locale);
  const account = (id: string | null) => accounts.find((a) => a.id === id)?.account_name ?? d.common.account;
  if (!items.length) return <p className="empty">{empty ?? d.tx.empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => {
        const feeVal = Number(t.fee ?? 0);
        return (
          <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-words font-bold">{t.description}</p>
              <p className="hint">
                {formatDisplayDate(t.transaction_date, calendar, locale)},{' '}
                {t.transaction_type === 'transfer'
                  ? fmt(d.tx.fromTo, { from: account(t.account_id), to: account(t.destination_account_id) })
                  : `${categories.find((c) => c.id === t.category_id)?.name ?? d.types.income}, ${account(t.account_id)}`}
                {feeVal > 0 && <span className="amt">{` · ${d.common.fee}: ${formatMoney(feeVal, currency)}`}</span>}
              </p>
            </div>
            <p className={`amt whitespace-nowrap font-extrabold tabular-nums ${tone[t.transaction_type]}`}>
              <span className="sr-only">{d.types[t.transaction_type]} </span>
              {sign[t.transaction_type]} {formatMoney(t.amount, currency)}
            </p>
            {editable && (
              <div className="flex items-start gap-2">
                <Link href={`/transactions/${t.id}`} className="btn-soft px-2.5! py-1.5! text-xs!">{d.common.edit}</Link>
                <ActionForm
                  action={deleteTransaction}
                  submit={d.common.delete}
                  workingLabel={d.common.working}
                  className="grid max-w-40"
                  buttonClass="btn-danger px-2.5! py-1.5! text-xs!"
                  confirm={d.tx.deleteConfirm}
                >
                  <input type="hidden" name="id" value={t.id} />
                </ActionForm>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

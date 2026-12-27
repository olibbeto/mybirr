'use client';
import { useState } from 'react';
import { saveTransaction } from '@/app/actions/data';
import type { CalendarMode } from '@/lib/ethiopian';
import { getDict, type Locale } from '@/lib/i18n';
import type { ParsedSms } from '@/lib/sms-parser';
import type { Account, Category, Tx } from '@/lib/transactions';
import { ActionForm } from './ActionForm';
import { DateField } from './DateField';
import { SmsPastePanel } from './SmsPastePanel';

export function TransactionForm({
  accounts,
  categories,
  today,
  currency,
  tx,
  locale = 'en',
  calendar = 'gregorian',
  expenseOnly = false,
}: {
  accounts: Account[];
  categories: Category[];
  today: string;
  currency: string;
  tx?: Tx;
  locale?: Locale;
  calendar?: CalendarMode;
  expenseOnly?: boolean;
}) {
  const d = getDict(locale);
  const open = accounts.filter((a) => !a.archived_at);
  const [type, setType] = useState<Tx['transaction_type']>(expenseOnly ? 'expense' : (tx?.transaction_type ?? 'expense'));
  const [description, setDescription] = useState(tx?.description ?? '');
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [fee, setFee] = useState(tx && Number(tx.fee) > 0 ? String(tx.fee) : '');
  const [date, setDate] = useState(tx?.transaction_date ?? today);
  const [accountId, setAccountId] = useState(tx?.account_id ?? open[0]?.id ?? '');
  const [destId, setDestId] = useState(tx?.destination_account_id ?? open[1]?.id ?? open[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(tx?.category_id ?? '');

  const options = open.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>);
  if (!open.length) return <p className="empty">{d.tx.createAccountFirst}</p>;

  const handleSms = (parsed: ParsedSms, matchedAccountId?: string) => {
    if (!expenseOnly && parsed.transaction_type) setType(parsed.transaction_type);
    if (parsed.amount) setAmount(parsed.amount);
    if (parsed.fee) setFee(parsed.fee);
    else if (parsed.transaction_type === 'income') setFee('');
    if (parsed.date) setDate(parsed.date);
    if (parsed.description) setDescription(parsed.description);
    if (matchedAccountId) setAccountId(matchedAccountId);
  };

  const resetFields = () => {
    if (tx) return;
    setDescription('');
    setAmount('');
    setFee('');
    setDate(today);
    setCategoryId('');
  };

  const submitLabel = tx
    ? d.common.saveChanges
    : type === 'transfer'
      ? d.tx.recordTransfer
      : type === 'income'
        ? d.tx.saveIncome
        : d.tx.saveExpense;

  const placeholder =
    type === 'income' ? d.tx.descPlaceholderIncome : type === 'transfer' ? d.tx.descPlaceholderTransfer : d.tx.descPlaceholderExpense;

  return (
    <div>
      {!tx && <SmsPastePanel locale={locale} accounts={open} onParsed={handleSms} />}
      {!expenseOnly && (
        <div className="mb-3.5 grid grid-cols-3 gap-2" role="group" aria-label={d.common.type}>
          {(['expense', 'income', 'transfer'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => { setType(t); if (t !== type) setCategoryId(''); if (t === 'income') setFee(''); }}
              className={type === t ? 'btn' : 'btn-soft'}
            >
              {d.types[t]}
            </button>
          ))}
        </div>
      )}
      <ActionForm
        action={saveTransaction}
        submit={submitLabel}
        workingLabel={d.common.working}
        onSuccess={resetFields}
      >
        <input type="hidden" name="transaction_type" value={type} />
        {tx && <input type="hidden" name="id" value={tx.id} />}
        <label className="col-span-full">
          {d.common.description}
          <input
            name="description"
            required
            maxLength={70}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={placeholder}
          />
        </label>
        <label>
          {d.common.amount} ({currency})
          <input
            name="amount"
            inputMode="decimal"
            required
            autoFocus={expenseOnly}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="800"
            className={expenseOnly ? 'text-lg! font-bold!' : ''}
          />
        </label>
        {type !== 'income' ? (
          <label>
            {d.tx.feeLabel} ({currency}, {d.common.optional})
            <input
              name="fee"
              inputMode="decimal"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="0.00"
            />
          </label>
        ) : (
          <DateField
            name="transaction_date"
            label={d.common.date}
            calendar={calendar}
            locale={locale}
            value={date}
            onChange={setDate}
            required
          />
        )}
        {type !== 'income' && (
          <DateField
            name="transaction_date"
            label={d.common.date}
            calendar={calendar}
            locale={locale}
            value={date}
            onChange={setDate}
            required
            className="col-span-full"
          />
        )}
        {type !== 'transfer' && (
          <label>
            {d.common.category}
            <select
              name="category_id"
              required={type === 'expense'}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{type === 'expense' ? d.common.choose : d.common.none}</option>
              {categories.filter((c) => c.category_type === type).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className={type === 'transfer' ? 'col-span-full' : ''}>
          {type === 'transfer' ? d.common.fromAccount : d.common.account}
          <select name="account_id" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {options}
          </select>
        </label>
        {type === 'transfer' && (
          <label className="col-span-full">
            {d.common.toAccount}
            <select name="destination_account_id" required value={destId} onChange={(e) => setDestId(e.target.value)}>
              {options}
            </select>
          </label>
        )}
      </ActionForm>
      {type === 'transfer' && <p className="hint mt-3">{d.tx.transferHint}</p>}
      {type === 'expense' && <p className="hint mt-3">{d.tx.feeHint}</p>}
    </div>
  );
}

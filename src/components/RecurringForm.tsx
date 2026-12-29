'use client';
import { useState } from 'react';
import { saveRecurring } from '@/app/actions/data';
import type { CalendarMode } from '@/lib/ethiopian';
import { getDict, type Locale } from '@/lib/i18n';
import type { Account, Category, Tx } from '@/lib/transactions';
import { ActionForm } from './ActionForm';
import { DateField } from './DateField';

export function RecurringForm({
  accounts,
  categories,
  today,
  currency,
  locale,
  calendar,
}: {
  accounts: Account[];
  categories: Category[];
  today: string;
  currency: string;
  locale: Locale;
  calendar: CalendarMode;
}) {
  const d = getDict(locale);
  const open = accounts.filter((a) => !a.archived_at);
  const [type, setType] = useState<Tx['transaction_type']>('expense');
  const [freq, setFreq] = useState<'weekly' | 'monthly' | 'ethiopian_monthly'>(calendar === 'ethiopian' ? 'ethiopian_monthly' : 'monthly');
  const [startDate, setStartDate] = useState(today);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');

  if (!open.length) return <p className="empty">{d.tx.createAccountFirst}</p>;
  const options = open.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>);

  const incomePresets: Array<{ label: string; match: string[]; sampleDesc: string }> = [
    { label: d.tx.presetSalary, match: ['salary'], sampleDesc: d.tx.presetSalary },
    { label: d.tx.presetBusiness, match: ['business'], sampleDesc: d.tx.presetBusiness },
    { label: d.tx.dailyDescDefault, match: ['daily work'], sampleDesc: d.tx.dailyDescDefault },
    { label: d.tx.presetFamily, match: ['family / parents', 'family', 'gift'], sampleDesc: d.tx.presetFamily },
    { label: d.tx.presetSold, match: ['sold item', 'business'], sampleDesc: d.tx.presetSold },
    { label: d.tx.presetGift, match: ['gift'], sampleDesc: d.tx.presetGift },
  ];

  const applyPreset = (preset: typeof incomePresets[number]) => {
    const incomeCats = categories.filter((c) => c.category_type === 'income');
    const found = preset.match.map((m) => incomeCats.find((c) => c.name.toLowerCase() === m)).find(Boolean);
    if (found) setCategoryId(found.id);
    if (!description.trim()) setDescription(preset.sampleDesc);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={d.common.type}>
        {(['expense', 'income', 'transfer'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => { setType(t); setCategoryId(''); }}
            className={type === t ? 'btn' : 'btn-soft'}
          >
            {d.types[t]}
          </button>
        ))}
      </div>

      {type === 'income' && (
        <div className="space-y-1.5">
          <span className="block text-xs font-bold text-[#596579]">{d.tx.quickSources}</span>
          <div className="flex flex-wrap gap-1.5">
            {incomePresets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                className="cursor-pointer rounded-full border border-[#dce2eb] bg-page px-3 py-1 text-xs font-semibold text-ink hover:border-birr hover:text-birr"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <ActionForm
        action={saveRecurring}
        submit={d.recurring.createRule}
        workingLabel={d.common.working}
        reset
        onSuccess={() => { setStartDate(today); setDescription(''); setCategoryId(''); }}
      >
        <input type="hidden" name="transaction_type" value={type} />
        <label className="col-span-full">
          {d.common.description}
          <input
            name="description"
            required
            maxLength={70}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={type === 'income' ? d.tx.descPlaceholderIncome : d.tx.descPlaceholderExpense}
          />
        </label>
        <label>
          {d.common.amount} ({currency})
          <input name="amount" inputMode="decimal" required placeholder="5000" />
        </label>
        {type !== 'income' ? (
          <label>
            {d.common.fee} ({currency}, {d.common.optional})
            <input name="fee" inputMode="decimal" placeholder="0.00" />
          </label>
        ) : (
          <label>
            {d.recurring.frequency}
            <select name="frequency" value={freq} onChange={(e) => setFreq(e.target.value as typeof freq)}>
              <option value="weekly">{d.recurring.weekly}</option>
              <option value="monthly">{d.recurring.monthly}</option>
              <option value="ethiopian_monthly">{d.recurring.ethiopian_monthly}</option>
            </select>
          </label>
        )}
        {type !== 'income' && (
          <label>
            {d.recurring.frequency}
            <select name="frequency" value={freq} onChange={(e) => setFreq(e.target.value as typeof freq)}>
              <option value="weekly">{d.recurring.weekly}</option>
              <option value="monthly">{d.recurring.monthly}</option>
              <option value="ethiopian_monthly">{d.recurring.ethiopian_monthly}</option>
            </select>
          </label>
        )}
        <DateField
          name="start_date"
          label={d.recurring.startDate}
          calendar={freq === 'ethiopian_monthly' ? 'ethiopian' : calendar}
          locale={locale}
          value={startDate}
          onChange={setStartDate}
          required
          className={type === 'income' ? 'col-span-full' : ''}
        />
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
          <select name="account_id">{options}</select>
        </label>
        {type === 'transfer' && (
          <label className="col-span-full">
            {d.common.toAccount}
            <select name="destination_account_id" required defaultValue={open[1]?.id}>{options}</select>
          </label>
        )}
      </ActionForm>
      {freq === 'ethiopian_monthly' && <p className="hint">{d.recurring.anchorHint}</p>}
    </div>
  );
}

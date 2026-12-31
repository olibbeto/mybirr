'use client';
import { useRef, useState } from 'react';
import { saveDailyWork, saveTransaction } from '@/app/actions/data';
import { formatDisplayDate } from '@/lib/dates';
import { gregorianToEthiopian, isoToJdn, jdnToIso, type CalendarMode } from '@/lib/ethiopian';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { ParsedSms } from '@/lib/sms-parser';
import type { Account, Category, ExpensePreset, Tx } from '@/lib/transactions';
import { ActionForm } from './ActionForm';
import { DateField } from './DateField';
import { QuickPresetsPanel } from './QuickPresetsPanel';
import { SmsPastePanel } from './SmsPastePanel';

function mondayOfWeek(iso: string): string {
  const dt = new Date(iso + 'T00:00:00Z');
  const dow = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  return jdnToIso(isoToJdn(iso) + diff);
}

function addDaysIso(iso: string, days: number): string {
  return jdnToIso(isoToJdn(iso) + days);
}

export function TransactionForm({
  accounts,
  categories,
  today,
  currency,
  tx,
  locale = 'en',
  calendar = 'gregorian',
  expenseOnly = false,
  defaultDailyRate = null,
  presets = [],
}: {
  accounts: Account[];
  categories: Category[];
  today: string;
  currency: string;
  tx?: Tx;
  locale?: Locale;
  calendar?: CalendarMode;
  expenseOnly?: boolean;
  defaultDailyRate?: number | null;
  presets?: ExpensePreset[];
}) {
  const d = getDict(locale);
  const open = accounts.filter((a) => !a.archived_at);
  const [type, setType] = useState<Tx['transaction_type']>(expenseOnly ? 'expense' : (tx?.transaction_type ?? 'expense'));
  const [incomeMode, setIncomeMode] = useState<'regular' | 'daily'>('regular');
  const [description, setDescription] = useState(tx?.description ?? '');
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [fee, setFee] = useState(tx && Number(tx.fee) > 0 ? String(tx.fee) : '');
  const [date, setDate] = useState(tx?.transaction_date ?? today);
  const [accountId, setAccountId] = useState(tx?.account_id ?? open[0]?.id ?? '');
  const [destId, setDestId] = useState(tx?.destination_account_id ?? open[1]?.id ?? open[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(tx?.category_id ?? '');

  // Daily work state
  const dailyCat = categories.find((c) => c.category_type === 'income' && c.name.toLowerCase() === 'daily work');
  const [dailyRate, setDailyRate] = useState(defaultDailyRate ? String(defaultDailyRate) : '500');
  const [dailyDesc, setDailyDesc] = useState(d.tx.dailyDescDefault);
  const [dailyCatId, setDailyCatId] = useState(dailyCat?.id ?? '');
  const [weekMonday, setWeekMonday] = useState(() => mondayOfWeek(today));
  const [selectedDays, setSelectedDays] = useState<string[]>([today]);

  const [customCategory, setCustomCategory] = useState('');
  const amountInputRef = useRef<HTMLInputElement>(null);
  const [suggestedTransferDest, setSuggestedTransferDest] = useState<{ id: string; name: string } | null>(null);
  const options = open.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>);
  if (!open.length) return <p className="empty">{d.tx.createAccountFirst}</p>;

  const handlePresetApply = (preset: { name: string; account_id: string; category_id: string; amount: string; fee: string }) => {
    setType('expense');
    setDate(today);
    setDescription(preset.name);
    setAccountId(preset.account_id);
    setCategoryId(preset.category_id);
    setCustomCategory('');
    setAmount(preset.amount);
    setFee(preset.fee);
    if (!preset.amount) {
      requestAnimationFrame(() => amountInputRef.current?.focus());
    }
  };

  const handleSms = (parsed: ParsedSms, matchedAccountId?: string, matchedDestAccount?: Account) => {
    if (!expenseOnly && parsed.transaction_type) {
      setType(parsed.transaction_type);
      if (parsed.transaction_type === 'income') setIncomeMode('regular');
    }
    if (parsed.amount) setAmount(parsed.amount);
    if (parsed.fee) setFee(parsed.fee);
    else if (parsed.transaction_type === 'income') setFee('');
    if (parsed.date) setDate(parsed.date <= today ? parsed.date : today);
    if (parsed.description) setDescription(parsed.description);
    setAccountId(matchedAccountId ?? '');
    if (!expenseOnly && matchedDestAccount) {
      setSuggestedTransferDest({ id: matchedDestAccount.id, name: matchedDestAccount.account_name });
    } else {
      setSuggestedTransferDest(null);
    }
  };

  const resetFields = () => {
    if (tx) return;
    setDescription('');
    setAmount('');
    setFee('');
    setDate(today);
    setCategoryId('');
  };

  const incomePresets: Array<{ label: string; match: string[]; sampleDesc: string }> = [
    { label: d.tx.presetSold, match: ['sold item', 'business'], sampleDesc: d.tx.presetSold },
    { label: d.tx.presetFamily, match: ['family / parents', 'family', 'gift'], sampleDesc: d.tx.presetFamily },
    { label: d.tx.presetGift, match: ['gift'], sampleDesc: d.tx.presetGift },
    { label: d.tx.presetSalary, match: ['salary'], sampleDesc: d.tx.presetSalary },
    { label: d.tx.presetBusiness, match: ['business'], sampleDesc: d.tx.presetBusiness },
  ];

  const applyPreset = (preset: typeof incomePresets[number]) => {
    const incomeCats = categories.filter((c) => c.category_type === 'income');
    const found = preset.match.map((m) => incomeCats.find((c) => c.name.toLowerCase() === m)).find(Boolean);
    if (found) setCategoryId(found.id);
    if (!description.trim()) setDescription(preset.sampleDesc);
  };

  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysIso(weekMonday, i));
  const toggleDay = (iso: string) => {
    setSelectedDays((prev) => (prev.includes(iso) ? prev.filter((x) => x !== iso) : [...prev, iso].sort()));
  };
  const numericRate = Number(dailyRate.replace(/[,\s]/g, ''));
  const validRate = Number.isFinite(numericRate) && numericRate > 0 ? numericRate : 0;
  const totalDaily = selectedDays.length * validRate;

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
      {!tx && expenseOnly && (
        <QuickPresetsPanel
          presets={presets}
          accounts={accounts}
          categories={categories}
          currency={currency}
          locale={locale}
          onApply={handlePresetApply}
        />
      )}
      {!tx && <SmsPastePanel locale={locale} accounts={open} onParsed={handleSms} />}
      {!tx && !expenseOnly && suggestedTransferDest && type !== 'transfer' && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-birr/30 bg-birr-soft/50 px-3 py-2 text-xs"
        >
          <span className="font-semibold text-ink">
            {fmt(d.sms.suggestTransfer, { name: suggestedTransferDest.name })}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setType('transfer');
                setDestId(suggestedTransferDest.id);
                setCategoryId('');
                setSuggestedTransferDest(null);
              }}
              className="btn px-2.5! py-1! text-xs!"
            >
              {d.sms.switchTransfer}
            </button>
            <button
              type="button"
              onClick={() => setSuggestedTransferDest(null)}
              className="btn-soft px-2.5! py-1! text-xs!"
            >
              {d.sms.keepExpense}
            </button>
          </div>
        </div>
      )}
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

      {!tx && type === 'income' && (
        <div className="mb-3.5 grid grid-cols-2 gap-2" role="group" aria-label={d.types.income}>
          <button
            type="button"
            aria-pressed={incomeMode === 'regular'}
            onClick={() => setIncomeMode('regular')}
            className={`px-3! py-2! text-xs! ${incomeMode === 'regular' ? 'btn' : 'btn-soft'}`}
          >
            {d.tx.incomeRegular}
          </button>
          <button
            type="button"
            aria-pressed={incomeMode === 'daily'}
            onClick={() => setIncomeMode('daily')}
            className={`px-3! py-2! text-xs! ${incomeMode === 'daily' ? 'btn' : 'btn-soft'}`}
          >
            {d.tx.incomeDailyWork}
          </button>
        </div>
      )}

      {!tx && type === 'income' && incomeMode === 'daily' ? (
        <div className="space-y-3">
          <ActionForm
            action={saveDailyWork}
            submit={fmt(d.tx.saveDailyWork, {
              days: selectedDays.length,
              dayWord: selectedDays.length === 1 ? d.tx.daySingular : d.tx.dayPlural,
            })}
            workingLabel={d.common.working}
            onSuccess={() => setSelectedDays([])}
          >
            <label>
              {fmt(d.tx.dailyRate, { cur: currency })}
              <input
                name="rate"
                inputMode="decimal"
                required
                value={dailyRate}
                onChange={(e) => setDailyRate(e.target.value)}
                placeholder="500"
              />
            </label>
            <label>
              {d.common.account}
              <select name="account_id" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {options}
              </select>
            </label>
            <label>
              {d.common.description}
              <input
                name="description"
                required
                maxLength={70}
                value={dailyDesc}
                onChange={(e) => setDailyDesc(e.target.value)}
              />
            </label>
            <label>
              {d.common.category}
              <select name="category_id" value={dailyCatId} onChange={(e) => setDailyCatId(e.target.value)}>
                <option value="">{d.common.none}</option>
                {categories.filter((c) => c.category_type === 'income').map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>

            <div className="col-span-full space-y-2 rounded-xl border border-line bg-page/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#596579]">
                  {d.tx.weekLabel}: {formatDisplayDate(weekMonday, calendar, locale)} – {formatDisplayDate(addDaysIso(weekMonday, 6), calendar, locale)}
                </span>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setWeekMonday(addDaysIso(weekMonday, -7))} className="btn-soft px-2.5! py-1! text-xs!">{d.tx.prevWeek}</button>
                  <button type="button" onClick={() => setWeekMonday(mondayOfWeek(today))} className="btn-soft px-2.5! py-1! text-xs!">{d.tx.thisWeek}</button>
                  <button type="button" onClick={() => setWeekMonday(addDaysIso(weekMonday, 7))} className="btn-soft px-2.5! py-1! text-xs!">{d.tx.nextWeek}</button>
                </div>
              </div>
              <p className="hint">{d.tx.selectDaysHint}</p>
              <div className="grid grid-cols-7 gap-1.5">
                {weekDates.map((iso, idx) => {
                  const active = selectedDays.includes(iso);
                  const disabled = iso > today;
                  const dayNum = calendar === 'ethiopian' ? gregorianToEthiopian(iso).day : Number(iso.slice(8, 10));
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      onClick={() => toggleDay(iso)}
                      className={`flex flex-col items-center rounded-xl border py-2 text-xs font-bold transition ${
                        disabled
                          ? 'cursor-not-allowed border-line bg-page/60 text-muted/50'
                          : active
                            ? 'cursor-pointer border-birr bg-birr text-white shadow-[0_4px_12px_rgba(22,132,91,0.22)]'
                            : 'cursor-pointer border-[#dce2eb] bg-white text-ink hover:border-birr/60'
                      }`}
                    >
                      <span>{d.tx.weekdaysShort[idx]}</span>
                      <span className={`mt-0.5 text-[11px] tabular-nums ${active ? 'text-white/90' : 'text-muted'}`}>{dayNum}</span>
                    </button>
                  );
                })}
              </div>
              {selectedDays.map((iso) => (
                <input key={iso} type="hidden" name="dates" value={iso} />
              ))}
              {selectedDays.length > 0 && validRate > 0 && (
                <p className="pt-1 text-sm font-extrabold text-birr tabular-nums">
                  {fmt(d.tx.dailySummary, {
                    days: selectedDays.length,
                    dayWord: selectedDays.length === 1 ? d.tx.daySingular : d.tx.dayPlural,
                    rate: formatMoney(validRate, currency),
                    total: formatMoney(totalDaily, currency),
                  })}
                </p>
              )}
              <p className="hint">{d.tx.dailyCreatesNote}</p>
            </div>
          </ActionForm>
        </div>
      ) : (
        <>
          {!tx && type === 'income' && (
            <div className="mb-3 space-y-1.5">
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
                ref={amountInputRef}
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
                maxDate={today}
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
                maxDate={today}
                required
                className="col-span-full"
              />
            )}
            {type !== 'transfer' && (
              <>
                <label>
                  {d.common.category}
                  <select
                    name="category_id"
                    required={type === 'expense'}
                    value={categoryId}
                    onChange={(e) => { setCategoryId(e.target.value); setCustomCategory(''); }}
                  >
                    <option value="">{type === 'expense' ? d.common.choose : d.common.none}</option>
                    {categories.filter((c) => c.category_type === type).map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                {categories.find((c) => c.id === categoryId && c.category_type === type)?.name.toLowerCase() === 'other' && (
                  <label className="col-span-full">
                    {d.quickAdd.customCategoryLabel}
                    <input
                      name="custom_category_name"
                      maxLength={40}
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder={d.quickAdd.customCategoryPlaceholder}
                    />
                  </label>
                )}
              </>
            )}
            <label className={type === 'transfer' ? 'col-span-full' : ''}>
              {type === 'transfer' ? d.common.fromAccount : d.common.account}
              <select name="account_id" required value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accountId === '' && <option value="">{d.common.choose}</option>}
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
        </>
      )}
    </div>
  );
}

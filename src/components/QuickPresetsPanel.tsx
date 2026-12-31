'use client';
import { useState } from 'react';
import { deleteExpensePreset, saveExpensePreset } from '@/app/actions/data';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import type { Account, Category, ExpensePreset } from '@/lib/transactions';
import { ActionForm } from './ActionForm';

export function QuickPresetsPanel({
  presets,
  accounts,
  categories,
  currency,
  locale,
  onApply,
}: {
  presets: ExpensePreset[];
  accounts: Account[];
  categories: Category[];
  currency: string;
  locale: Locale;
  onApply: (preset: { name: string; account_id: string; category_id: string; amount: string; fee: string }) => void;
}) {
  const d = getDict(locale);
  const openAccounts = accounts.filter((a) => !a.archived_at);
  const expenseCategories = categories.filter((c) => c.category_type === 'expense');

  const [editing, setEditing] = useState<ExpensePreset | 'new' | null>(null);
  const [selectedCatId, setSelectedCatId] = useState('');
  const [reason, setReason] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);

  const isAccountValid = (id: string | null) => Boolean(id && openAccounts.some((a) => a.id === id));
  const isCategoryValid = (id: string | null) => Boolean(id && expenseCategories.some((c) => c.id === id));
  const selectedCatIsOther = expenseCategories.find((c) => c.id === selectedCatId)?.name.toLowerCase() === 'other';

  const openEditor = (target: ExpensePreset | 'new', msg: string | null = null) => {
    setReason(msg);
    setEditing(target);
    setSelectedCatId(target !== 'new' && isCategoryValid(target.category_id) ? target.category_id! : '');
  };

  const handleTap = (p: ExpensePreset) => {
    const accOk = isAccountValid(p.account_id);
    const catOk = isCategoryValid(p.category_id);
    if (!accOk || !catOk) {
      let msg = fmt(d.quickAdd.setupPresetPrompt, { name: p.name });
      if (p.account_id && !accOk) msg = d.quickAdd.presetAccountMissing;
      else if (p.category_id && !catOk) msg = d.quickAdd.presetCategoryMissing;
      openEditor(p, msg);
      return;
    }
    setEditing(null);
    setReason(null);
    onApply({
      name: p.name,
      account_id: p.account_id!,
      category_id: p.category_id!,
      amount: p.amount ? String(p.amount) : '',
      fee: p.fee && Number(p.fee) > 0 ? String(p.fee) : '',
    });
  };

  return (
    <div className="mb-4 space-y-2.5 rounded-xl border border-line bg-page/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#596579]">{d.quickAdd.presetsTitle}</span>
        <div className="flex flex-wrap gap-1.5">
          {presets.length < 5 && (
            <button
              type="button"
              onClick={() => openEditor('new')}
              className="cursor-pointer text-xs font-bold text-birr hover:underline"
            >
              + {d.quickAdd.addPreset}
            </button>
          )}
          {presets.length > 0 && (
            <button
              type="button"
              onClick={() => { setManaging((v) => !v); setEditing(null); setReason(null); }}
              className="cursor-pointer text-xs font-semibold text-muted hover:text-ink"
            >
              {managing ? d.quickAdd.doneManaging : d.quickAdd.managePresets}
            </button>
          )}
        </div>
      </div>

      {presets.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {presets.slice(0, 5).map((p) => {
            const acc = openAccounts.find((a) => a.id === p.account_id);
            const cat = expenseCategories.find((c) => c.id === p.category_id);
            const needsSetup = !acc || !cat;
            return (
              <div key={p.id} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => (managing ? openEditor(p) : handleTap(p))}
                  className={`flex min-h-[54px] cursor-pointer flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition ${
                    needsSetup
                      ? 'border-dashed border-birr/50 bg-white hover:border-birr'
                      : 'border-[#dce2eb] bg-white hover:border-birr hover:bg-birr-soft/30'
                  }`}
                >
                  <span className="truncate text-sm font-extrabold text-ink">{p.name}</span>
                  <span className="truncate text-[11px] text-muted">
                    {needsSetup
                      ? d.quickAdd.presetTapSetup
                      : p.amount
                        ? `${formatMoney(p.amount, currency)}${p.fee && Number(p.fee) > 0 ? ` + ${formatMoney(p.fee, currency)}` : ''} · ${cat.name}`
                        : `${cat.name} · ${acc.account_name}`}
                  </span>
                </button>
                {managing && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEditor(p)}
                      className="btn-soft flex-1 px-2! py-1! text-[11px]!"
                    >
                      {d.common.edit}
                    </button>
                    <ActionForm
                      action={deleteExpensePreset}
                      submit={d.common.delete}
                      workingLabel={d.common.working}
                      className="flex-1 grid"
                      buttonClass="btn-danger px-2! py-1! text-[11px]!"
                    >
                      <input type="hidden" name="id" value={p.id} />
                    </ActionForm>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="rounded-xl border border-birr/30 bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-deep">
              {editing === 'new' ? d.quickAdd.addPreset : `${d.quickAdd.editPreset}: ${editing.name}`}
            </p>
            <button
              type="button"
              onClick={() => { setEditing(null); setReason(null); }}
              className="cursor-pointer text-xs font-semibold text-muted hover:text-ink"
            >
              {d.common.cancel}
            </button>
          </div>
          {reason && <p className="text-xs font-semibold text-birr">{reason}</p>}
          <ActionForm
            key={editing === 'new' ? 'new' : editing.id}
            action={saveExpensePreset}
            submit={d.quickAdd.savePreset}
            workingLabel={d.common.working}
            onSuccess={() => { setEditing(null); setReason(null); }}
            className="fields"
          >
            {editing !== 'new' && <input type="hidden" name="id" value={editing.id} />}
            <label className="col-span-full">
              {d.quickAdd.presetName}
              <input
                name="name"
                required
                maxLength={40}
                defaultValue={editing === 'new' ? '' : editing.name}
                placeholder="Taxi"
              />
            </label>
            <label>
              {d.common.account}
              <select
                name="account_id"
                required
                defaultValue={editing !== 'new' && isAccountValid(editing.account_id) ? editing.account_id! : ''}
              >
                <option value="">{d.common.choose}</option>
                {openAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.account_name}</option>
                ))}
              </select>
            </label>
            <label>
              {d.common.category}
              <select
                name="category_id"
                required
                value={selectedCatId}
                onChange={(e) => setSelectedCatId(e.target.value)}
              >
                <option value="">{d.common.choose}</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            {selectedCatIsOther && (
              <label className="col-span-full">
                {d.quickAdd.customCategoryLabel}
                <input
                  name="custom_category_name"
                  maxLength={40}
                  placeholder={d.quickAdd.customCategoryPlaceholder}
                />
              </label>
            )}
            <label>
              {fmt(d.quickAdd.presetAmountOptional, { cur: currency })}
              <input
                name="amount"
                inputMode="decimal"
                defaultValue={editing !== 'new' && editing.amount ? String(editing.amount) : ''}
                placeholder="0.00"
              />
            </label>
            <label>
              {fmt(d.quickAdd.presetFeeOptional, { cur: currency })}
              <input
                name="fee"
                inputMode="decimal"
                defaultValue={editing !== 'new' && editing.fee && Number(editing.fee) > 0 ? String(editing.fee) : ''}
                placeholder="0.00"
              />
            </label>
          </ActionForm>
        </div>
      )}

      {!editing && presets.length > 0 && <p className="hint">{d.quickAdd.presetsHint}</p>}
    </div>
  );
}

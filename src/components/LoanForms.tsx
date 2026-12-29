'use client';
import { useState } from 'react';
import { addRepayment, saveLoan } from '@/app/actions/data';
import type { CalendarMode } from '@/lib/ethiopian';
import { getDict, type Locale } from '@/lib/i18n';
import type { Account } from '@/lib/transactions';
import { ActionForm } from './ActionForm';
import { DateField } from './DateField';

export function NewLoanForm({
  accounts,
  today,
  currency,
  locale,
  calendar,
}: {
  accounts: Account[];
  today: string;
  currency: string;
  locale: Locale;
  calendar: CalendarMode;
}) {
  const d = getDict(locale);
  const open = accounts.filter((a) => !a.archived_at);
  const [loanDate, setLoanDate] = useState(today);
  const [dueDate, setDueDate] = useState('');

  return (
    <ActionForm
      action={saveLoan}
      submit={d.loans.createLoan}
      workingLabel={d.common.working}
      reset
      onSuccess={() => { setLoanDate(today); setDueDate(''); }}
    >
      <label className="col-span-full">
        {d.common.type}
        <select name="direction" defaultValue="lent">
          <option value="lent">{d.loans.lent}</option>
          <option value="borrowed">{d.loans.borrowed}</option>
        </select>
      </label>
      <label>
        {d.loans.counterparty}
        <input name="counterparty" required maxLength={80} />
      </label>
      <label>
        {d.loans.principal} ({currency})
        <input name="principal" inputMode="decimal" required placeholder="1000" />
      </label>
      <DateField name="loan_date" label={d.loans.loanDate} calendar={calendar} locale={locale} value={loanDate} onChange={setLoanDate} maxDate={today} required />
      <DateField name="due_date" label={d.loans.dueDate} calendar={calendar} locale={locale} value={dueDate} onChange={setDueDate} allowEmpty />
      <label className="col-span-full">
        {d.loans.accountOptional}
        <select name="account_id" defaultValue="">
          <option value="">{d.loans.noAccountEffect}</option>
          {open.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
        </select>
      </label>
      <label className="col-span-full">
        {d.common.notes} ({d.common.optional})
        <input name="notes" maxLength={300} />
      </label>
    </ActionForm>
  );
}

export function RepaymentForm({
  loanId,
  remaining,
  defaultAccountId,
  accounts,
  today,
  currency,
  locale,
  calendar,
}: {
  loanId: string;
  remaining: number;
  defaultAccountId: string | null;
  accounts: Account[];
  today: string;
  currency: string;
  locale: Locale;
  calendar: CalendarMode;
}) {
  const d = getDict(locale);
  const open = accounts.filter((a) => !a.archived_at);
  const [repayDate, setRepayDate] = useState(today);

  return (
    <ActionForm
      action={addRepayment}
      submit={d.loans.addRepayment}
      workingLabel={d.common.working}
      buttonClass="btn-soft"
      reset
      onSuccess={() => setRepayDate(today)}
    >
      <input type="hidden" name="loan_id" value={loanId} />
      <label>
        {d.loans.repaymentAmount} ({currency})
        <input name="amount" inputMode="decimal" required placeholder={String(remaining)} />
      </label>
      <DateField name="repayment_date" label={d.loans.repaymentDate} calendar={calendar} locale={locale} value={repayDate} onChange={setRepayDate} maxDate={today} required />
      <label className="col-span-full">
        {d.loans.accountOptional}
        <select name="account_id" defaultValue={defaultAccountId ?? ''}>
          <option value="">{d.loans.noAccountEffect}</option>
          {open.map((a) => <option key={a.id} value={a.id}>{a.account_name}</option>)}
        </select>
      </label>
      <label className="col-span-full">
        {d.common.notes} ({d.common.optional})
        <input name="note" maxLength={200} />
      </label>
    </ActionForm>
  );
}

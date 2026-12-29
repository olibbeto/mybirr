import { deleteLoan, deleteRepayment } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { NewLoanForm, RepaymentForm } from '@/components/LoanForms';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate, todayISO } from '@/lib/dates';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';
import { loadLists, type LoanBalance, type LoanRepayment } from '@/lib/transactions';

export const metadata = { title: 'Loans' };

export default async function LoansPage() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const today = todayISO();
  const cur = profile.preferred_currency;

  const [lists, loansRes, repRes, sumRes] = await Promise.all([
    loadLists(supabase),
    supabase.from('loan_balances').select('*').order('created_at', { ascending: false }),
    supabase.from('loan_repayments').select('*').order('repayment_date', { ascending: false }).order('created_at', { ascending: false }),
    supabase.rpc('loan_summary').single(),
  ]);
  if (loansRes.error || repRes.error || sumRes.error) throw new Error('Could not load loans.');

  const loans = loansRes.data as LoanBalance[];
  const repayments = repRes.data as LoanRepayment[];
  const sum = sumRes.data as { total_lent: number; total_borrowed: number; open_lent_count: number; open_borrowed_count: number };
  const accountName = (id: string | null) => (id ? lists.accounts.find((a) => a.id === id)?.account_name ?? '' : '');

  return (
    <>
      <div>
        <h1>{d.loans.title}</h1>
        <p className="hint">{d.loans.subtitle}</p>
      </div>

      <section className="grid grid-cols-2 gap-3 max-w-2xl">
        <div className="card">
          <p className="text-xs text-muted">{d.loans.owedToYou}</p>
          <p className="metric amt text-birr">{formatMoney(sum.total_lent, cur)}</p>
          <p className="hint">{fmt(d.loans.openCount, { n: sum.open_lent_count })}</p>
        </div>
        <div className="card">
          <p className="text-xs text-muted">{d.loans.youOwe}</p>
          <p className="metric amt text-spend">{formatMoney(sum.total_borrowed, cur)}</p>
          <p className="hint">{fmt(d.loans.openCount, { n: sum.open_borrowed_count })}</p>
        </div>
      </section>

      <div className="grid items-start gap-3 lg:grid-cols-[1fr_1.5fr]">
        <section className="card">
          <h2 className="mb-3">{d.loans.newLoan}</h2>
          <NewLoanForm accounts={lists.accounts} today={today} currency={cur} locale={locale} calendar={calendar} />
        </section>

        <section className="space-y-3">
          {!loans.length ? (
            <div className="card"><p className="empty">{d.loans.noLoans}</p></div>
          ) : (
            loans.map((loan) => {
              const items = repayments.filter((r) => r.loan_id === loan.id);
              const overdue = loan.status !== 'paid' && loan.due_date && loan.due_date < today;
              const pct = Math.min(100, (Number(loan.repaid) / Number(loan.principal)) * 100);
              return (
                <div key={loan.id} className="card space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-[16px]">
                        {loan.counterparty}{' '}
                        <span className={`text-xs font-bold ${loan.direction === 'lent' ? 'text-birr' : 'text-spend'}`}>
                          ({loan.direction === 'lent' ? d.loans.lentShort : d.loans.borrowedShort})
                        </span>
                      </p>
                      <p className="hint">
                        {d.loans.loanDate}: {formatDisplayDate(loan.loan_date, calendar, locale)}
                        {loan.due_date && ` · ${d.loans.dueDate.split(' (')[0]}: ${formatDisplayDate(loan.due_date, calendar, locale)}`}
                        {loan.account_id && ` · ${accountName(loan.account_id)}`}
                      </p>
                      {loan.notes && <p className="hint mt-0.5">{loan.notes}</p>}
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="amt font-extrabold">{formatMoney(loan.remaining, cur)}</p>
                      <p className={`text-xs font-bold ${overdue ? 'text-spend' : loan.status === 'paid' ? 'text-birr' : 'text-muted'}`}>
                        {overdue ? d.loans.overdue : d.loans[loan.status]}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-muted tabular-nums">
                      <span className="amt">{d.loans.repaid}: {formatMoney(loan.repaid, cur)}</span>
                      <span className="amt">{d.loans.principal}: {formatMoney(loan.principal, cur)}</span>
                    </div>
                    <div className="bar"><div className="h-full bg-birr" style={{ width: `${pct}%` }} /></div>
                  </div>

                  {loan.status !== 'paid' && (
                    <details>
                      <summary className="cursor-pointer text-sm font-bold text-birr">{d.loans.addRepayment}</summary>
                      <div className="mt-2">
                        <RepaymentForm
                          loanId={loan.id}
                          remaining={Number(loan.remaining)}
                          defaultAccountId={loan.account_id}
                          accounts={lists.accounts}
                          today={today}
                          currency={cur}
                          locale={locale}
                          calendar={calendar}
                        />
                      </div>
                    </details>
                  )}

                  {items.length > 0 && (
                    <div className="border-t border-line pt-2">
                      <p className="mb-1 text-xs font-bold text-muted">{d.loans.repaymentHistory}</p>
                      <ul className="space-y-1.5">
                        {items.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>
                              <b className="amt">{formatMoney(r.amount, cur)}</b> · {formatDisplayDate(r.repayment_date, calendar, locale)}
                              {r.account_id && ` · ${accountName(r.account_id)}`}
                              {r.note && <span className="hint"> — {r.note}</span>}
                            </span>
                            <ActionForm
                              action={deleteRepayment}
                              submit={d.common.delete}
                              workingLabel={d.common.working}
                              className="grid"
                              buttonClass="btn-danger px-2! py-1! text-xs!"
                              confirm={d.loans.deleteRepaymentConfirm}
                            >
                              <input type="hidden" name="id" value={r.id} />
                            </ActionForm>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex justify-end border-t border-line pt-2">
                    <ActionForm
                      action={deleteLoan}
                      submit={d.common.delete}
                      workingLabel={d.common.working}
                      className="grid"
                      buttonClass="btn-danger px-2.5! py-1.5! text-xs!"
                      confirm={d.loans.deleteLoanConfirm}
                    >
                      <input type="hidden" name="id" value={loan.id} />
                    </ActionForm>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}

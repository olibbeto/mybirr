import { adjustGoal, deleteGoal, saveGoal } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { DateField } from '@/components/DateField';
import { requireUser } from '@/lib/auth';
import { formatDisplayDate } from '@/lib/dates';
import { fmt, getDict } from '@/lib/i18n';
import { formatMoney } from '@/lib/money';

export const metadata = { title: 'Savings goals' };
type Goal = { id: string; name: string; target_amount: number; current_amount: number; target_date: string | null };

export default async function Goals() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const { data, error } = await supabase.from('savings_goals').select('*').order('created_at');
  if (error) throw new Error('Could not load goals.');
  const cur = profile.preferred_currency;
  const fields = (g?: Goal) => (
    <>
      {g && <input type="hidden" name="id" value={g.id} />}
      <label>{d.goals.goalName}<input name="name" required maxLength={60} defaultValue={g?.name} /></label>
      <label>{fmt(d.goals.target, { cur })}<input name="target_amount" inputMode="decimal" required defaultValue={g?.target_amount} /></label>
      {!g && <label>{d.goals.alreadySaved}<input name="current_amount" inputMode="decimal" defaultValue="0" /></label>}
      <DateField name="target_date" label={d.goals.targetDate} calendar={calendar} locale={locale} defaultValue={g?.target_date ?? ''} allowEmpty />
    </>
  );
  return (
    <>
      <div><h1>{d.goals.title}</h1><p className="hint">{d.goals.subtitle}</p></div>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {(data as Goal[]).map((g) => (
          <div key={g.id} className="card space-y-2">
            <h2>{g.name}</h2>
            <p className="amt">
              {fmt(d.goals.of, { current: formatMoney(g.current_amount, cur), target: formatMoney(g.target_amount, cur) })}
              {g.target_date && fmt(d.goals.by, { date: formatDisplayDate(g.target_date, calendar, locale) })}
            </p>
            <div className="bar"><div className="h-full bg-birr" style={{ width: `${Math.min(100, (g.current_amount / g.target_amount) * 100)}%` }} /></div>
            <ActionForm action={adjustGoal} submit={d.goals.updateSaved} workingLabel={d.common.working} reset className="grid gap-2" buttonClass="btn-soft">
              <input type="hidden" name="id" value={g.id} />
              <label>{d.goals.deltaLabel}<input name="delta" inputMode="text" required /></label>
            </ActionForm>
            <details>
              <summary className="cursor-pointer text-sm font-bold text-birr">{d.goals.editGoal}</summary>
              <ActionForm action={saveGoal} submit={d.common.saveChanges} workingLabel={d.common.working} className="fields mt-2">{fields(g)}</ActionForm>
              <ActionForm action={deleteGoal} submit={d.goals.deleteGoal} workingLabel={d.common.working} className="mt-2 grid" buttonClass="btn-danger" confirm={fmt(d.goals.deleteConfirm, { name: g.name })}>
                <input type="hidden" name="id" value={g.id} />
              </ActionForm>
            </details>
          </div>
        ))}
        <div className="card">
          <h2 className="mb-3">{d.goals.newGoal}</h2>
          <ActionForm action={saveGoal} submit={d.goals.createGoal} workingLabel={d.common.working} reset>{fields()}</ActionForm>
        </div>
      </div>
    </>
  );
}

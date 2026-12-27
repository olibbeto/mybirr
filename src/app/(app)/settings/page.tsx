import { deleteAccount, setPassword } from '@/app/actions/auth';
import { addCategory, deleteCategory, saveProfile } from '@/app/actions/data';
import { ActionForm } from '@/components/ActionForm';
import { requireUser } from '@/lib/auth';
import { fmt, getDict } from '@/lib/i18n';
import { CURRENCIES } from '@/lib/money';
import { loadLists } from '@/lib/transactions';

export const metadata = { title: 'Settings' };

export default async function Settings() {
  const { supabase, profile, locale, calendar } = await requireUser();
  const d = getDict(locale);
  const { categories } = await loadLists(supabase);
  return (
    <>
      <h1>{d.settings.title}</h1>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3">{d.settings.profile}</h2>
          <ActionForm action={saveProfile} submit={d.settings.saveSettings} workingLabel={d.common.working} className="grid gap-3">
            <label>{d.auth.fullName}<input name="full_name" maxLength={100} defaultValue={profile.full_name} /></label>
            <label>{d.auth.username}<input name="username" minLength={3} maxLength={30} pattern="[a-zA-Z0-9_.\-]{3,30}" defaultValue={profile.username ?? ''} placeholder="abebe_b" /></label>
            <label>{d.auth.email}<input disabled value={profile.email} /></label>
            <label>{d.settings.languageLabel}
              <select name="preferred_language" defaultValue={locale}>
                <option value="en">{d.langEnglish}</option>
                <option value="am">{d.langAmharic}</option>
              </select>
            </label>
            <label>{d.settings.calendarLabel}
              <select name="calendar_mode" defaultValue={calendar}>
                <option value="gregorian">{d.calendarGregorian}</option>
                <option value="ethiopian">{d.calendarEthiopian}</option>
              </select>
            </label>
            <label>{d.settings.currency}
              <select name="preferred_currency" defaultValue={profile.preferred_currency}>
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" name="confirm_currency" />{d.settings.confirmCurrency}</label>
          </ActionForm>
        </div>

        <div className="card">
          <h2 className="mb-3">{d.settings.passwordTitle}</h2>
          <ActionForm action={setPassword} submit={d.auth.updatePassword} workingLabel={d.common.working} reset className="grid gap-3">
            <label>{d.auth.currentPassword}<input name="current" type="password" required autoComplete="current-password" /></label>
            <label>{d.auth.newPassword}<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
            <label>{d.auth.repeatPassword}<input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
          </ActionForm>
        </div>

        <div className="card lg:col-span-2">
          <h2 className="mb-3">{d.settings.categoriesTitle}</h2>
          <ActionForm action={addCategory} submit={d.settings.addCategory} workingLabel={d.common.working} reset>
            <label>{d.settings.name}<input name="name" required maxLength={40} /></label>
            <label>{d.settings.usedFor}
              <select name="category_type">
                <option value="expense">{d.types.expenses}</option>
                <option value="income">{d.types.income}</option>
              </select>
            </label>
          </ActionForm>
          <ul className="mt-4 grid gap-x-6 sm:grid-cols-2">
            {categories.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-2 border-t border-line py-2">
                <span>{c.name} <span className="hint">{d.types[c.category_type]}</span></span>
                <ActionForm
                  action={deleteCategory}
                  submit={d.common.remove}
                  workingLabel={d.common.working}
                  className="grid max-w-52 justify-items-end"
                  buttonClass="btn-soft px-2.5! py-1! text-xs!"
                  confirm={fmt(d.settings.removeCategoryConfirm, { name: c.name })}
                >
                  <input type="hidden" name="id" value={c.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>

        <div className="card space-y-3">
          <h2>{d.settings.dataTitle}</h2>
          <p className="hint">{d.settings.exportJsonHint}</p>
          <a href="/settings/export" className="btn-soft">{d.settings.exportJson}</a>
        </div>

        <div className="card space-y-3 border-spend/30!">
          <h2 className="text-spend">{d.settings.dangerTitle}</h2>
          <p className="hint">{d.settings.dangerBody}</p>
          <ActionForm
            action={deleteAccount}
            submit={d.settings.deleteAccountBtn}
            workingLabel={d.common.working}
            className="grid gap-3"
            buttonClass="btn-danger"
            confirm={d.settings.deleteAccountPrompt}
          >
            <label>{d.auth.currentPassword}<input name="password" type="password" required autoComplete="current-password" /></label>
            <label>{d.settings.deleteConfirmWord}<input name="confirm_word" required placeholder="DELETE" autoComplete="off" /></label>
          </ActionForm>
        </div>
      </div>
    </>
  );
}

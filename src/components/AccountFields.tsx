import { fmt, getDict, type Locale } from '@/lib/i18n';
import { ACCOUNT_TYPES, type Account } from '@/lib/transactions';

export function AccountFields({ currency, account, locale = 'en' }: { currency: string; account?: Account; locale?: Locale }) {
  const d = getDict(locale);
  return (
    <>
      {account && <input type="hidden" name="id" value={account.id} />}
      <label>
        {d.accounts.accountName}
        <input name="account_name" required maxLength={60} defaultValue={account?.account_name} placeholder="CBE Bank, Telebirr, Cash…" list="account-names" />
      </label>
      <datalist id="account-names">
        {[
          'CBE Bank',
          'Telebirr',
          'Cash',
          'Zemen Bank',
          'Dashen Bank',
          'Awash Bank',
          'Bank of Abyssinia',
          'Wegagen Bank',
          'Hibret Bank',
          'Nib International Bank',
          'Cooperative Bank of Oromia',
          'Oromia Bank',
          'Bunna Bank',
          'Berhan Bank',
          'Abay Bank',
          'Enat Bank',
          'Lion International Bank',
          'Addis International Bank',
          'Amhara Bank',
          'Hijra Bank',
          'ZamZam Bank',
          'CBE Birr',
          'M-Pesa',
          'Amole',
        ].map((n) => <option key={n} value={n} />)}
      </datalist>
      <label>
        {d.common.type}
        <select name="account_type" defaultValue={account?.account_type ?? 'bank'}>
          {Object.keys(ACCOUNT_TYPES).map((v) => (
            <option key={v} value={v}>{d.accountTypes[v as keyof typeof d.accountTypes]}</option>
          ))}
        </select>
      </label>
      {account ? (
        <label className="col-span-full">
          {fmt(d.accounts.currentBalance, { cur: currency })}
          <input
            key={`${account.id}-${account.balance}`}
            name="current_balance"
            inputMode="decimal"
            required
            defaultValue={account.balance}
            placeholder="0.00"
          />
          <span className="hint mt-1 block">{d.accounts.balanceAdjustHint}</span>
        </label>
      ) : (
        <label className="col-span-full">
          {d.accounts.openingBalance.replace('{amount}', `(${currency})`)}
          <input name="opening_balance" inputMode="decimal" required placeholder="0.00" />
        </label>
      )}
      <label className="check col-span-full">
        <input type="checkbox" name="allow_overdraft" defaultChecked={account?.allow_overdraft} />
        {d.accounts.allowOverdraft}
      </label>
    </>
  );
}

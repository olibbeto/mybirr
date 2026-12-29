'use client';
import { useState } from 'react';
import { fmt, getDict, type Locale } from '@/lib/i18n';
import { parseBankSms, type ParsedSms } from '@/lib/sms-parser';
import type { Account } from '@/lib/transactions';

export function SmsPastePanel({
  locale,
  accounts,
  onParsed,
}: {
  locale: Locale;
  accounts: Account[];
  onParsed: (parsed: ParsedSms, matchedAccountId?: string, matchedDestAccount?: Account) => void;
}) {
  const d = getDict(locale);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const handleParse = () => {
    const parsed = parseBankSms(text);
    if (!parsed.rawMatched) {
      setMsg({ text: d.sms.noMatch, ok: false });
      return;
    }
    let matched: Account | undefined;
    if (parsed.sourceHint) {
      const hint = parsed.sourceHint.toLowerCase();
      matched = accounts.find((a) => !a.archived_at && a.account_name.toLowerCase().includes(hint));
    }
    let matchedDest: Account | undefined;
    if (parsed.destinationHint) {
      const destHint = parsed.destinationHint.toLowerCase();
      matchedDest = accounts.find(
        (a) => !a.archived_at && a.id !== matched?.id && a.account_name.toLowerCase().includes(destHint),
      );
    }
    onParsed(parsed, matched?.id, matchedDest);
    const extra = matched ? ' ' + fmt(d.sms.accountMatched, { name: matched.account_name }) : ' ' + d.sms.chooseSource;
    setMsg({ text: d.sms.matched + extra, ok: true });
  };

  return (
    <details className="mb-3 rounded-xl border border-line bg-page/60 p-3">
      <summary className="cursor-pointer text-sm font-bold text-birr">{d.sms.toggle}</summary>
      <div className="mt-2.5 space-y-2">
        <p className="hint">{d.sms.hint}</p>
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={d.sms.placeholder}
          className="text-sm"
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleParse} className="btn-soft px-3! py-2! text-xs!">{d.sms.parseBtn}</button>
          {text && (
            <button type="button" onClick={() => { setText(''); setMsg(null); }} className="btn-soft px-3! py-2! text-xs!">
              {d.sms.clear}
            </button>
          )}
        </div>
        {msg && <p role="status" className={`text-xs font-semibold ${msg.ok ? 'text-birr' : 'text-spend'}`}>{msg.text}</p>}
      </div>
    </details>
  );
}

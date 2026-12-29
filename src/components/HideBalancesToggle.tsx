'use client';
import { useEffect, useState } from 'react';
import { getDict, type Locale } from '@/lib/i18n';

const KEY = 'mybirr_hide_balances';

export function HideBalancesToggle({ locale }: { locale: Locale }) {
  const d = getDict(locale);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) === '1';
      setHidden(saved);
      document.documentElement.dataset.hideBalances = saved ? 'true' : 'false';
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    document.documentElement.dataset.hideBalances = next ? 'true' : 'false';
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? d.common.showBalances : d.common.hideBalances}
      title={hidden ? d.common.showBalances : d.common.hideBalances}
      className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/8 px-2.5 text-xs font-semibold text-white transition hover:bg-white/16"
    >
      {hidden ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" x2="22" y1="2" y2="22" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      )}
      <span className="hidden sm:inline">{hidden ? d.common.showBalances : d.common.hideBalances}</span>
    </button>
  );
}

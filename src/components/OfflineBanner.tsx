'use client';
import { useEffect, useState } from 'react';
import { getDict, type Locale } from '@/lib/i18n';

export function OfflineBanner({ locale }: { locale: Locale }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (!offline) return null;
  const d = getDict(locale);
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#f59e0b]/40 bg-[#fffbeb] px-4 py-2 text-center text-xs font-bold text-[#92400e] print:hidden"
    >
      {d.common.offlineBanner}
    </div>
  );
}

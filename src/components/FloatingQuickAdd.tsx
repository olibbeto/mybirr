'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getDict, type Locale } from '@/lib/i18n';

function isFormOpenOrFocused(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.body.dataset.drawerOpen === 'true') return true;
  const active = document.activeElement;
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return true;
  const openDetails = document.querySelectorAll('details[open]');
  for (const el of openDetails) {
    if (el.querySelector('form')) return true;
  }
  return false;
}

export function FloatingQuickAdd({ locale }: { locale: Locale }) {
  const path = usePathname();
  const d = getDict(locale);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const sync = () => setHidden(isFormOpenOrFocused());
    sync();
    window.addEventListener('mybirr:drawer', sync);
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', sync);
    document.addEventListener('toggle', sync, true);
    return () => {
      window.removeEventListener('mybirr:drawer', sync);
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', sync);
      document.removeEventListener('toggle', sync, true);
    };
  }, [path]);

  if (path === '/quick-add') return null;

  return (
    <Link
      href="/quick-add"
      aria-label={d.common.quickAdd}
      tabIndex={hidden ? -1 : 0}
      aria-hidden={hidden}
      className={`fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 flex h-14 w-14 items-center justify-center rounded-full bg-birr text-white shadow-[0_10px_24px_rgba(22,132,91,0.38)] transition-all duration-200 hover:brightness-105 active:scale-95 md:hidden ${
        hidden ? 'pointer-events-none scale-90 opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </Link>
  );
}

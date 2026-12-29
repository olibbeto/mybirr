'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { logout } from '@/app/actions/auth';
import { getDict, type Locale } from '@/lib/i18n';
import { Brand } from './Brand';
import { NAV_LINKS, NavIcon } from './Nav';

export function MobileNavDrawer({
  locale,
  userLabel,
}: {
  locale: Locale;
  userLabel: string;
}) {
  const path = usePathname();
  const d = getDict(locale);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Close automatically on route change
  useEffect(() => {
    setOpen(false);
  }, [path]);

  // Lock background scroll, notify FAB, and handle Escape key
  useEffect(() => {
    document.body.dataset.drawerOpen = open ? 'true' : 'false';
    window.dispatchEvent(new Event('mybirr:drawer'));
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.dataset.drawerOpen = 'false';
      window.dispatchEvent(new Event('mybirr:drawer'));
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="md:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={locale === 'am' ? 'የአሰሳ ምናሌ ክፈት' : 'Open navigation menu'}
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-[10px] bg-white/10 text-white transition hover:bg-white/20"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16" />
          <path d="M4 12h16" />
          <path d="M4 17h16" />
        </svg>
      </button>

      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={close}
        className={`fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] transition-opacity duration-250 ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Left-side Navigation Drawer */}
      <aside
        id="mobile-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={locale === 'am' ? 'ዋና አሰሳ' : 'Main navigation'}
        aria-hidden={!open}
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(82vw,310px)] flex-col bg-navy text-white shadow-2xl transition-transform duration-250 ease-out pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] ${
          open ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 pb-4">
          <div className="min-w-0">
            <Brand locale={locale} />
            <p className="mt-1.5 truncate text-xs text-[#c4cfdf]">{userLabel}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label={locale === 'am' ? 'ምናሌ ዝጋ' : 'Close navigation menu'}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-white/10 text-white transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <nav aria-label="Mobile" className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
          {NAV_LINKS.map((l) => {
            const active = path.startsWith('/' + l);
            return (
              <Link
                key={l}
                href={'/' + l}
                prefetch
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-semibold transition ${
                  active
                    ? 'border-l-4 border-mint bg-white/12 text-white'
                    : 'text-[#c4cfdf] hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className={active ? 'text-mint' : 'text-[#9aa8bf]'}>
                  <NavIcon id={l} />
                </span>
                <span className="truncate">{d.nav[l]}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-white/10 px-4 pt-3">
          <Link
            href="/quick-add"
            onClick={() => setOpen(false)}
            className="btn w-full"
          >
            + {d.common.quickAdd}
          </Link>
          <form action={logout}>
            <button
              type="submit"
              className="btn w-full bg-white/10! text-white! hover:bg-white/15!"
            >
              {d.common.logOut}
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}

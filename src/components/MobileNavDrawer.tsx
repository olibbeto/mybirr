'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { logout } from '@/app/actions/auth';
import { getDict, type Locale } from '@/lib/i18n';
import { Brand } from './Brand';
import { NavIcon, type NavLinkId } from './Nav';

function getInitials(label: string): string {
  const clean = label.trim();
  if (!clean) return 'MB';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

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

  const groups: Array<{ label: string; items: readonly NavLinkId[] }> = [
    { label: d.nav.groupMoney, items: ['dashboard', 'transactions', 'accounts'] },
    { label: d.nav.groupPlanning, items: ['budgets', 'goals', 'recurring', 'loans'] },
    { label: d.nav.groupMore, items: ['reports', 'settings'] },
  ];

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
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(82vw,300px)] flex-col bg-navy text-white shadow-2xl transition-transform duration-250 ease-out pt-[max(0.85rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] ${
          open ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 pb-3">
          <div className="min-w-0">
            <Brand locale={locale} />
            <div className="mt-2.5 flex items-center gap-2">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-birr text-[11px] font-extrabold text-white"
              >
                {getInitials(userLabel)}
              </span>
              <p className="truncate text-xs font-medium text-[#d5deec]">{userLabel}</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            aria-label={locale === 'am' ? 'ምናሌ ዝጋ' : 'Close navigation menu'}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-white/10 text-white transition hover:bg-white/20"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <nav aria-label="Mobile" className="flex-1 space-y-3 overflow-y-auto px-3 py-2.5">
          {groups.map((group) => (
            <div key={group.label} className="space-y-0.5">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#8291a9]">
                {group.label}
              </p>
              {group.items.map((l) => {
                const active = path.startsWith('/' + l);
                return (
                  <Link
                    key={l}
                    href={'/' + l}
                    prefetch
                    onClick={() => setOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                      active
                        ? 'border-l-[3px] border-mint bg-white/12 text-white'
                        : 'text-[#c4cfdf] hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <span className={active ? 'text-mint' : 'text-[#9aa8bf]'}>
                      <NavIcon id={l} className="h-4 w-4 shrink-0" />
                    </span>
                    <span className="truncate">{d.nav[l]}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 pt-2.5">
          <Link
            href="/quick-add"
            onClick={() => setOpen(false)}
            className="btn px-3! py-2! text-xs!"
          >
            + {d.common.quickAdd}
          </Link>
          <form action={logout}>
            <button
              type="submit"
              className="cursor-pointer px-2 py-1.5 text-xs font-semibold text-[#b7c2d4] underline-offset-2 hover:text-white hover:underline"
            >
              {d.common.logOut}
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}

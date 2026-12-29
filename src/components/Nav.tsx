'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getDict, type Locale } from '@/lib/i18n';

export const NAV_LINKS = [
  'dashboard',
  'transactions',
  'recurring',
  'loans',
  'accounts',
  'budgets',
  'goals',
  'reports',
  'settings',
] as const;

export type NavLinkId = (typeof NAV_LINKS)[number];

export function NavIcon({ id, className = 'h-5 w-5 shrink-0' }: { id: NavLinkId; className?: string }) {
  const props = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  };

  switch (id) {
    case 'dashboard':
      return <svg {...props}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>;
    case 'transactions':
      return <svg {...props}><path d="M7 16V4m0 0L3 8m4-4 4 4" /><path d="M17 8v12m0 0 4-4m-4 4-4-4" /></svg>;
    case 'recurring':
      return <svg {...props}><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" /><path d="M16 16h5v5" /></svg>;
    case 'loans':
      return <svg {...props}><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></svg>;
    case 'accounts':
      return <svg {...props}><path d="M3 21h18" /><path d="M3 10h18" /><path d="M5 6l7-3 7 3" /><path d="M4 10v11" /><path d="M20 10v11" /><path d="M8 14v3" /><path d="M12 14v3" /><path d="M16 14v3" /></svg>;
    case 'budgets':
      return <svg {...props}><path d="M21.21 15.89A10 10 0 1 1 8 2.83" /><path d="M22 12A10 10 0 0 0 12 2v10z" /></svg>;
    case 'goals':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></svg>;
    case 'reports':
      return <svg {...props}><path d="M3 3v18h18" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></svg>;
    case 'settings':
      return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
  }
}

export function Nav({ locale }: { locale: Locale }) {
  const path = usePathname();
  const d = getDict(locale);
  return (
    <div className="hidden border-t border-white/8 md:block">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-[1120px] items-center gap-1 overflow-x-auto px-4 pt-1.5 lg:gap-1.5 lg:px-5"
      >
        {NAV_LINKS.map((l) => {
          const active = path.startsWith('/' + l);
          return (
            <Link
              key={l}
              href={'/' + l}
              prefetch
              aria-current={active ? 'page' : undefined}
              className={`group relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-t-lg px-2.5 py-2.5 text-[13px] font-semibold tracking-[0.01em] transition-colors duration-150 lg:px-3 lg:text-[13.5px] ${
                active
                  ? 'bg-white/8 text-white'
                  : 'text-[#b7c2d4] hover:bg-white/5 hover:text-white'
              }`}
            >
              <NavIcon
                id={l}
                className={`hidden h-4 w-4 shrink-0 transition-colors duration-150 xl:block ${
                  active ? 'text-mint' : 'text-[#8c9ab2] group-hover:text-white'
                }`}
              />
              <span>{d.nav[l]}</span>
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute right-2 bottom-0 left-2 h-[2.5px] rounded-full transition-all duration-150 ${
                  active ? 'bg-mint opacity-100' : 'bg-white/30 opacity-0 group-hover:opacity-40'
                }`}
              />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

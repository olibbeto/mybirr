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

export function Nav({ locale }: { locale: Locale }) {
  const path = usePathname();
  const d = getDict(locale);
  return (
    <nav aria-label="Main" className="mx-auto hidden max-w-[1120px] gap-1 overflow-x-auto px-3 md:flex">
      {NAV_LINKS.map((l) => {
        const active = path.startsWith('/' + l);
        return (
          <Link
            key={l}
            href={'/' + l}
            prefetch
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap border-b-[3px] px-3 py-2.5 text-sm font-semibold ${active ? 'border-mint text-white' : 'border-transparent text-[#b7c2d4] hover:text-white'}`}
          >
            {d.nav[l]}
          </Link>
        );
      })}
    </nav>
  );
}

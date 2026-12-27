'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getDict, type Locale } from '@/lib/i18n';

const links = ['dashboard', 'transactions', 'recurring', 'loans', 'accounts', 'budgets', 'goals', 'reports', 'settings'] as const;

export function Nav({ locale }: { locale: Locale }) {
  const path = usePathname();
  const d = getDict(locale);
  return (
    <nav aria-label="Main" className="mx-auto flex max-w-[1120px] gap-1 overflow-x-auto px-3">
      {links.map((l) => {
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

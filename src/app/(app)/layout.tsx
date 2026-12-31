import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { logout } from '@/app/actions/auth';
import { Brand } from '@/components/Brand';
import { FloatingQuickAdd } from '@/components/FloatingQuickAdd';
import { HideBalancesToggle } from '@/components/HideBalancesToggle';
import { LocaleSwitch } from '@/components/LocaleSwitch';
import { MobileNavDrawer } from '@/components/MobileNavDrawer';
import { Nav } from '@/components/Nav';
import { OfflineBanner } from '@/components/OfflineBanner';
import { requireUser } from '@/lib/auth';
import { getDict } from '@/lib/i18n';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { profile, locale } = await requireUser();
  if (!profile.onboarded_at) redirect('/onboarding');
  const d = getDict(locale);
  const userLabel = profile.full_name || profile.email;
  return (
    <>
      <header className="bg-navy text-white shadow-[0_2px_12px_rgba(16,24,39,0.18)] print:hidden">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5 sm:px-5 md:pt-4 md:pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <MobileNavDrawer locale={locale} userLabel={userLabel} />
            <Link href="/dashboard" className="rounded-lg focus-visible:outline-mint">
              <Brand locale={locale} />
            </Link>
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Link
              href="/quick-add"
              className="hidden h-8 items-center rounded-lg bg-birr px-3 text-xs font-bold text-white shadow-xs transition hover:brightness-105 sm:inline-flex"
            >
              + {d.common.quickAdd}
            </Link>
            <HideBalancesToggle locale={locale} />
            <LocaleSwitch locale={locale} dark />
            <span className="hidden max-w-[180px] truncate rounded-full border border-white/10 bg-white/6 px-3 py-1 text-xs font-medium text-[#d5deec] lg:inline-flex">
              {userLabel}
            </span>
            <form action={logout} className="hidden md:block">
              <button className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/8 px-3 text-xs font-semibold text-white transition hover:bg-white/16">
                {d.common.logOut}
              </button>
            </form>
          </div>
        </div>
        <Nav locale={locale} />
      </header>
      <OfflineBanner locale={locale} />
      <main className="mx-auto max-w-[1120px] space-y-5 px-3 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-[18px] md:pb-12">{children}</main>
      <FloatingQuickAdd locale={locale} />
      <footer className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-[11px] text-muted print:hidden">{d.footerNote}</footer>
    </>
  );
}

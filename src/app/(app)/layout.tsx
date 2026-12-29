import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { logout } from '@/app/actions/auth';
import { Brand } from '@/components/Brand';
import { LocaleSwitch } from '@/components/LocaleSwitch';
import { MobileNavDrawer } from '@/components/MobileNavDrawer';
import { Nav } from '@/components/Nav';
import { requireUser } from '@/lib/auth';
import { getDict } from '@/lib/i18n';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { profile, locale } = await requireUser();
  if (!profile.onboarded_at) redirect('/onboarding');
  const d = getDict(locale);
  const userLabel = profile.full_name || profile.email;
  return (
    <>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-5 md:pt-5">
          <div className="flex min-w-0 items-center gap-3">
            <MobileNavDrawer locale={locale} userLabel={userLabel} />
            <Brand locale={locale} />
          </div>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href="/quick-add" className="hidden rounded-[9px] bg-birr px-3 py-1.5 text-xs font-bold text-white hover:brightness-95 sm:inline-flex">
              + {d.common.quickAdd}
            </Link>
            <LocaleSwitch locale={locale} dark />
            <span className="hidden truncate text-sm text-[#c4cfdf] md:block">{userLabel}</span>
            <form action={logout} className="hidden md:block">
              <button className="btn bg-white/10! px-3! py-1.5! text-xs!">{d.common.logOut}</button>
            </form>
          </div>
        </div>
        <Nav locale={locale} />
      </header>
      <main className="mx-auto max-w-[1120px] space-y-5 px-3 py-6 pb-12 sm:px-[18px]">{children}</main>
      <footer className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-[11px] text-muted">{d.footerNote}</footer>
    </>
  );
}

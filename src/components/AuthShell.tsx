import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n';
import { Brand } from './Brand';
import { LocaleSwitch } from './LocaleSwitch';

export function AuthShell({ title, locale = 'en', children }: { title: string; locale?: Locale; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-navy px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-start justify-between gap-3 text-white">
          <Brand locale={locale} />
          <LocaleSwitch locale={locale} dark />
        </div>
        <main className="card space-y-4 p-6!"><h1>{title}</h1>{children}</main>
      </div>
    </div>
  );
}

'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setLocale } from '@/app/actions/auth';
import type { Locale } from '@/lib/i18n';

export function LocaleSwitch({ locale, dark = false }: { locale: Locale; dark?: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const next: Locale = locale === 'en' ? 'am' : 'en';

  return (
    <button
      type="button"
      disabled={pending}
      aria-label={locale === 'en' ? 'Switch language to Amharic' : 'ቋንቋውን ወደ እንግሊዝኛ ቀይር'}
      onClick={() => {
        const fd = new FormData();
        fd.set('locale', next);
        start(async () => {
          await setLocale(fd);
          router.refresh();
        });
      }}
      className={`inline-flex h-8 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition disabled:opacity-60 ${
        dark
          ? 'border border-white/12 bg-white/8 text-white hover:bg-white/16'
          : 'bg-[#eef1f6] text-[#293449] hover:bg-[#e2e6ee]'
      }`}
    >
      {next === 'am' ? 'አማርኛ' : 'English'}
    </button>
  );
}

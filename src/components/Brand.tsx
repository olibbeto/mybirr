import { getDict, type Locale } from '@/lib/i18n';

export function Brand({ locale = 'en' }: { locale?: Locale }) {
  const d = getDict(locale);
  return (
    <div>
      <p className="text-[22px] font-extrabold tracking-tight">My<span className="text-mint">Birr</span></p>
      <p className="text-xs text-[#b7c2d4]">{d.brandTagline}</p>
    </div>
  );
}

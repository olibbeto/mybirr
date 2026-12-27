import Link from 'next/link';
import { getDict } from '@/lib/i18n';
import { getRequestLocale } from '@/lib/i18n/server';

export default async function NotFound() {
  const locale = await getRequestLocale();
  const d = getDict(locale);
  return (
    <main className="mx-auto max-w-md p-8 text-center">
      <h1>{d.common.notFound}</h1>
      <Link className="btn mt-4" href="/dashboard">{d.common.goDashboard}</Link>
    </main>
  );
}

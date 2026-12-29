import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PwaRegister } from '@/components/PwaRegister';
import { getRequestLocale } from '@/lib/i18n/server';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'MyBirr — Personal Finance', template: '%s | MyBirr' },
  description: 'Know where every birr goes.',
  applicationName: 'MyBirr',
  appleWebApp: { capable: true, title: 'MyBirr', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};
export const viewport: Viewport = { themeColor: '#101827', viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getRequestLocale();
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('mybirr_hide_balances')==='1'){document.documentElement.dataset.hideBalances='true'}}catch{}",
          }}
        />
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}

import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'MyBirr — Personal Finance',
    short_name: 'MyBirr',
    description: 'Know where every birr goes.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#101827',
    theme_color: '#101827',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      {
        name: 'Quick add expense',
        short_name: 'Add expense',
        description: 'Record a new expense quickly',
        url: '/quick-add',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}

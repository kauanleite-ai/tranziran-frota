import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/offline',
    name: 'Tranziran Frota',
    short_name: 'TRZ Frota',
    description: 'Checklists e operação de frota Tranziran, inclusive offline.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F7F8FA',
    theme_color: '#0B1B3A',
    categories: ['business', 'productivity'],
    icons: [
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}

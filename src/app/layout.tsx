import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ToastProvider } from '@/components/ui/Toast'
import { PwaRuntime } from '@/components/offline/PwaRuntime'

export const metadata: Metadata = {
  title: 'Tranziran Frota — Checklist e Auditoria',
  description: 'Sistema de Checklist e Auditoria de Frota Tranziran',
  applicationName: 'Tranziran Frota',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'TRZ Frota',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0B1B3A',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <ToastProvider>
          <PwaRuntime />
          {children}
        </ToastProvider>
      </body>
    </html>
  )
}

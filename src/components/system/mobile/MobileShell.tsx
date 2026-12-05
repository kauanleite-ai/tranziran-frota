'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ClipboardList,
  CloudOff,
  Home,
  TriangleAlert,
  User,
} from 'lucide-react'

import { cn } from '@/utils'
import { useMobileNavigationCodes } from './MobileNavigationContext'
import { visibleMobileNavigationHrefs } from '@/lib/navigation-redesign'

const tabs = [
  {
    label: 'Início',
    href: '/mobile',
    icon: Home,
  },
  {
    label: 'Checklists',
    href: '/mobile/checklists',
    icon: ClipboardList,
  },
  {
    label: 'Ocorrências',
    href: '/mobile/ocorrencias',
    icon: TriangleAlert,
  },
  {
    label: 'Sincronização',
    href: '/mobile/offline',
    icon: CloudOff,
  },
  {
    label: 'Perfil',
    href: '/mobile/perfil',
    icon: User,
  },
]

export function MobileShell({
  children,
  hideTabs = false,
  rotaOrdens,
}: {
  children: ReactNode
  hideTabs?: boolean
  rotaOrdens?: string
}) {
  const pathname = usePathname()
  const allowedCodes = useMobileNavigationCodes()
  const visibleHrefs = visibleMobileNavigationHrefs(allowedCodes, rotaOrdens)
  const visibleTabs = visibleHrefs.flatMap((href) => {
    if (rotaOrdens && href === rotaOrdens) {
      return [{ label: 'Ordens de serviço', href, icon: ClipboardList }]
    }

    const tab = tabs.find((item) => item.href === href)
    return tab ? [tab] : []
  })

  function estaAtivo(href: string) {
    if (href === '/mobile') {
      return pathname === '/mobile'
    }

    return pathname.startsWith(href)
  }

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[480px] flex-col overflow-hidden bg-surface-muted">
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </main>

      {!hideTabs && (
        <nav
          aria-label="Navegação mobile"
          className="z-40 flex shrink-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]"
        >
          {visibleTabs.map((tab) => {
            const ativo = estaAtivo(tab.href)
            const Icon = tab.icon

            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={ativo ? 'page' : undefined}
                className={cn(
                  'relative flex h-tabbar flex-1 flex-col items-center justify-center gap-1 transition-colors',
                  ativo
                    ? 'text-navy-900'
                    : 'text-ink-faint'
                )}
              >
                {ativo && (
                  <span
                    aria-hidden
                    className="absolute top-0 h-[2px] w-8 bg-navy-800"
                  />
                )}

                <Icon
                  className="h-5 w-5"
                  strokeWidth={ativo ? 2 : 1.75}
                />

                <span
                  className={cn(
                    'text-[10px] leading-none',
                    ativo && 'font-semibold'
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            )
          })}
        </nav>
      )}
    </div>
  )
}

'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Search,
  Settings,
  Truck,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/utils'

interface NavItem {
  href: string
  label: string
  icon: typeof LayoutDashboard
  modulos: string[]
}

const FROTA_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    modulos: ['dashboard', 'frota'],
  },
  {
    href: '/veiculos',
    label: 'Veículos',
    icon: Truck,
    modulos: ['frota'],
  },
  {
    href: '/motoristas',
    label: 'Motoristas',
    icon: Users,
    modulos: ['frota'],
  },
  {
    href: '/templates',
    label: 'Templates',
    icon: ListChecks,
    modulos: ['checklist'],
  },
  {
    href: '/checklists',
    label: 'Checklists',
    icon: ClipboardCheck,
    modulos: ['checklist'],
  },
  {
    href: '/auditorias',
    label: 'Auditorias',
    icon: Search,
    modulos: ['checklist'],
  },
  {
    href: '/ocorrencias',
    label: 'Ocorrências',
    icon: AlertTriangle,
    modulos: ['frota'],
  },
  {
    href: '/documentos',
    label: 'Documentos',
    icon: FileText,
    modulos: ['frota'],
  },
]

interface SidebarProps {
  userName?: string
  userPerfil?: string
  allowedModules?: string[]
}

export function Sidebar({
  userName,
  userPerfil,
  allowedModules = [],
}: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)

  const isAdmin = userPerfil === 'admin'
  const moduleSet = new Set(allowedModules)

  const frotaItemsVisiveis = FROTA_ITEMS.filter((item) => {
    if (isAdmin) return true

    return item.modulos.some((codigo) => moduleSet.has(codigo))
  })

  const podeAdministracao =
    isAdmin || moduleSet.has('administracao')

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  function renderItem(item: NavItem) {
    const isActive =
      item.href === '/dashboard'
        ? pathname === '/dashboard'
        : pathname.startsWith(item.href)

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          'trz-sidebar-item',
          isActive && 'is-active',
          collapsed && 'is-collapsed'
        )}
        title={collapsed ? item.label : undefined}
      >
        <item.icon className="h-[15px] w-[15px] shrink-0" />

        {!collapsed && (
          <span className="truncate">
            {item.label}
          </span>
        )}
      </Link>
    )
  }

  return (
    <aside
      data-collapsed={collapsed ? 'true' : 'false'}
      className={cn(
        'trz-erp-sidebar peer fixed left-0 top-0 z-50 flex h-screen flex-col transition-[width] duration-200',
        collapsed ? 'w-16' : 'w-56'
      )}
    >
      <div className="flex min-h-14 items-center gap-2.5 border-b border-white/10 px-3">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-white/10 bg-white/10">
          <Truck className="h-4 w-4 text-white" />
        </div>

        {!collapsed && (
          <div className="min-w-0">
            <p className="trz-brand-title truncate">
              Tranziran
            </p>

            <p className="trz-brand-subtitle truncate">
              Frota Operacional
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            'ml-auto grid h-7 w-7 place-items-center rounded text-slate-400 transition-colors hover:bg-white/10 hover:text-white',
            collapsed && 'mx-auto'
          )}
          aria-label={
            collapsed
              ? 'Expandir menu'
              : 'Recolher menu'
          }
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-4">
        {frotaItemsVisiveis.length > 0 && (
          <div>
            {!collapsed && (
              <p className="trz-sidebar-section-label">
                Frota
              </p>
            )}

            <div className="space-y-1">
              {frotaItemsVisiveis.map(renderItem)}
            </div>
          </div>
        )}

        {podeAdministracao && (
          <div
            className={cn(
              'mt-5 border-t border-white/10 pt-4',
              collapsed && 'mt-3 pt-3'
            )}
          >
            {!collapsed && (
              <p className="trz-sidebar-section-label">
                Administração
              </p>
            )}

            <Link
              href="/configuracoes"
              className={cn(
                'trz-sidebar-item',
                pathname.startsWith('/configuracoes') &&
                  'is-active',
                collapsed && 'is-collapsed'
              )}
              title={
                collapsed
                  ? 'Configurações'
                  : undefined
              }
            >
              <Settings className="h-[15px] w-[15px] shrink-0" />

              {!collapsed && (
                <span className="truncate">
                  Configurações
                </span>
              )}
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-white/10 p-2.5">
        {!collapsed && (
          <div className="px-2 pb-2">
            <p className="truncate text-[11px] font-semibold text-white">
              {userName || 'Usuário'}
            </p>

            <p className="mt-0.5 truncate text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              {userPerfil || 'Perfil'}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          className={cn(
            'trz-sidebar-item w-full border-0 bg-transparent text-slate-400 hover:text-red-300',
            collapsed && 'is-collapsed'
          )}
          title={collapsed ? 'Sair' : undefined}
        >
          <LogOut className="h-[15px] w-[15px] shrink-0" />

          {!collapsed && <span>Sair</span>}
        </button>
      </div>
    </aside>
  )
}
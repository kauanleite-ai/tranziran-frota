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

  const podeAdministracao = isAdmin || moduleSet.has('administracao')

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
          'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
          isActive
            ? 'bg-blue-600 text-white'
            : 'text-slate-400 hover:text-white hover:bg-slate-800',
          collapsed && 'justify-center px-2'
        )}
        title={collapsed ? item.label : undefined}
      >
        <item.icon className="w-4 h-4 shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 h-screen bg-slate-900 flex flex-col transition-all duration-200 z-50',
        collapsed ? 'w-16' : 'w-60'
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-800">
        <div className="shrink-0 w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
          <Truck className="w-4 h-4 text-white" />
        </div>

        {!collapsed && (
          <div className="min-w-0">
            <p className="text-white font-bold text-sm leading-none truncate">
              Tranziran
            </p>

            <p className="text-slate-400 text-xs mt-0.5 truncate">
              Gestão de Frota
            </p>
          </div>
        )}

        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            'ml-auto p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors',
            collapsed && 'mx-auto'
          )}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Navegacao */}
      <nav className="flex-1 overflow-y-auto py-4 px-2">
        {frotaItemsVisiveis.length > 0 && (
          <div>
            {!collapsed && (
              <p className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Frota
              </p>
            )}

            <div className="space-y-0.5">
              {frotaItemsVisiveis.map(renderItem)}
            </div>
          </div>
        )}

        {podeAdministracao && (
          <div
            className={cn(
              'mt-5 pt-4 border-t border-slate-800',
              collapsed && 'mt-3 pt-3'
            )}
          >
            {!collapsed && (
              <p className="px-3 pb-2 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Administração
              </p>
            )}

            <Link
              href="/configuracoes"
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                pathname.startsWith('/configuracoes')
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800',
                collapsed && 'justify-center px-2'
              )}
              title={collapsed ? 'Configurações' : undefined}
            >
              <Settings className="w-4 h-4 shrink-0" />

              {!collapsed && (
                <span className="truncate">
                  Configurações
                </span>
              )}
            </Link>
          </div>
        )}
      </nav>

      {/* Usuario */}
      <div className="border-t border-slate-800 p-3">
        {!collapsed && (
          <div className="px-1 pb-2">
            <p className="text-white text-xs font-medium truncate">
              {userName || 'Usuário'}
            </p>

            <p className="text-slate-500 text-xs truncate capitalize">
              {userPerfil || 'Perfil'}
            </p>
          </div>
        )}

        <button
          onClick={handleLogout}
          className={cn(
            'flex items-center gap-2 w-full px-3 py-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg text-sm transition-colors',
            collapsed && 'justify-center px-2'
          )}
          title={collapsed ? 'Sair' : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sair</span>}
        </button>
      </div>
    </aside>
  )
}
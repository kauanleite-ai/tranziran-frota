'use client'

import Image from 'next/image'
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
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
          isActive
            ? 'bg-[#1b4eb4] text-white shadow-[0_10px_24px_rgba(27,78,180,0.28)]'
            : 'text-slate-300 hover:bg-white/6 hover:text-white',
          collapsed && 'justify-center px-2'
        )}
        title={collapsed ? item.label : undefined}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    )
  }

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 z-50 flex h-screen flex-col border-r border-white/10 bg-[#071a3d] text-white transition-all duration-300',
        collapsed ? 'w-20' : 'w-64'
      )}
    >
      <div className="border-b border-white/10 px-3 py-3">
        {!collapsed ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="inline-flex rounded-2xl bg-white px-3 py-2 shadow-[0_10px_24px_rgba(0,0,0,0.20)]">
                  <Image
                    src="/branding/logo-tranziran.png"
                    alt="Tranziran"
                    width={170}
                    height={44}
                    priority
                    className="h-8 w-auto object-contain object-left"
                  />
                </div>

                <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-white/75">
                  Frota Operacional
                </p>
              </div>

              <button
                onClick={() => setCollapsed(true)}
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Recolher menu"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="rounded-2xl bg-white p-2 shadow-[0_10px_24px_rgba(0,0,0,0.20)]">
              <Image
                src="/branding/logo-trz.png"
                alt="Tranziran"
                width={36}
                height={36}
                priority
                className="h-8 w-8 object-contain"
              />
            </div>

            <button
              onClick={() => setCollapsed(false)}
              className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Expandir menu"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-4">
        {frotaItemsVisiveis.length > 0 && (
          <div>
            {!collapsed && (
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-white/45">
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
              collapsed && 'mt-4 pt-3'
            )}
          >
            {!collapsed && (
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-white/45">
                Administração
              </p>
            )}

            <Link
              href="/configuracoes"
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                pathname.startsWith('/configuracoes')
                  ? 'bg-[#1b4eb4] text-white shadow-[0_10px_24px_rgba(27,78,180,0.28)]'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white',
                collapsed && 'justify-center px-2'
              )}
              title={collapsed ? 'Configurações' : undefined}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Configurações</span>}
            </Link>
          </div>
        )}
      </nav>

      <div className="border-t border-white/10 p-3">
        {!collapsed && (
          <div className="mb-2 rounded-xl bg-white/5 px-3 py-2">
            <p className="truncate text-xs font-medium text-white">
              {userName || 'Usuário'}
            </p>
            <p className="truncate text-xs capitalize text-white/55">
              {userPerfil || 'Perfil'}
            </p>
          </div>
        )}

        <button
          onClick={handleLogout}
          className={cn(
            'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors',
            'text-slate-300 hover:bg-white/6 hover:text-red-300',
            collapsed && 'justify-center px-2'
          )}
          title={collapsed ? 'Sair' : undefined}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sair</span>}
        </button>
      </div>
    </aside>
  )
}

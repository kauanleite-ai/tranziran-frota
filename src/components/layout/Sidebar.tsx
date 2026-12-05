'use client'

import Image from 'next/image'
import Link from 'next/link'

import {
  usePathname,
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  Truck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

import {
  useId,
  useMemo,
  useState,
} from 'react'

import {
  createClient,
} from '@/lib/supabase/client'

import {
  cn,
} from '@/utils'
import {
  activeNavigationHref,
  type NavigationSection,
  type NavigationIconName,
  visibleNavigationSections,
} from '@/lib/navigation-redesign'
import { useToast } from '@/components/ui/Toast'


const NAVIGATION_ICONS: Record<NavigationIconName, LucideIcon> = {
  alert: AlertTriangle,
  checklist: ClipboardCheck,
  clock: Clock,
  dashboard: LayoutDashboard,
  document: FileText,
  search: Search,
  settings: Settings,
  truck: Truck,
  users: Users,
  wrench: Wrench,
}


const SECTION_ICONS: Record<string, NavigationIconName> = {
  'Visão geral': 'dashboard',
  'Inspeção': 'checklist',
  'Ordens de serviço': 'wrench',
  'Gestão de frota': 'truck',
  'Rotinas': 'clock',
  'Consulta': 'document',
  'Administração': 'settings',
}

function NavigationGroup({ section, activeHref, pathname, collapsed, onExpand }: {
  section: NavigationSection
  activeHref?: string
  pathname: string
  collapsed: boolean
  onExpand: () => void
}) {
  const groupActive = section.items.some((item) => item.href === activeHref)
  const [open, setOpen] = useState(groupActive)
  const id = useId()
  const Icon = NAVIGATION_ICONS[SECTION_ICONS[section.label] ?? 'document']
  const single = section.items.length === 1
  const expanded = open && !collapsed

  function renderLink(item: NavigationSection['items'][number], nested = false) {
    const ItemIcon = NAVIGATION_ICONS[item.icon]
    const active = item.href === activeHref
    return (
      <Link key={item.href} href={item.href} prefetch={false} aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        aria-current={active ? (pathname === item.href ? 'page' : 'location') : undefined}
        className={cn('relative flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium',
          active ? 'bg-[#294363] text-white' : 'text-[#D2DEED] hover:bg-white/10 hover:text-white',
          collapsed && 'justify-center px-0', nested && 'pl-3 text-[13px]')}>
        {active && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-[#E60024]" />}
        <ItemIcon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        {!collapsed && <span className="min-w-0 flex-1 leading-snug">{item.label}</span>}
      </Link>
    )
  }

  if (single) return renderLink(section.items[0])
  return (
    <div>
      <button type="button" aria-expanded={expanded} aria-controls={id}
        aria-label={collapsed ? section.label : undefined} title={collapsed ? section.label : undefined}
        onClick={() => {
          if (collapsed) { onExpand(); setOpen(true) }
          else setOpen((value) => !value)
        }}
        className={cn('flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-semibold',
          groupActive ? 'bg-white/[0.07] text-white' : 'text-[#D2DEED] hover:bg-white/10 hover:text-white',
          collapsed && 'justify-center px-0')}>
        <Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        {!collapsed && <><span className="min-w-0 flex-1">{section.label}</span>
          {expanded ? <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" /> : <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />}</>}
      </button>
      <div id={id} hidden={!expanded} className="ml-3 mt-1 space-y-1 border-l border-white/15 pl-2">
        {expanded && section.items.map((item) => renderLink(item, true))}
      </div>
    </div>
  )
}

interface SidebarProps {
  userName?: string
  userPerfil?: string
  allowedModules?: string[]
}


function iniciais(
  nome?: string
) {

  if (!nome) {
    return 'U'
  }


  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(
      (parte) =>
        parte[0]
          ?.toUpperCase()
    )
    .join('')
}


export function Sidebar({
  userName,
  userPerfil,
  allowedModules = [],
}: SidebarProps) {

  const pathname =
    usePathname()

  const router =
    useRouter()

  const [
    collapsed,
    setCollapsed,
  ] =
    useState(false)


  const secoesVisiveis =
    useMemo(
      () =>
        visibleNavigationSections(
          userPerfil,
          allowedModules
        ),
      [
        userPerfil,
        allowedModules,
      ]
    )


  const activeHref = activeNavigationHref(pathname, secoesVisiveis)
  const toast = useToast()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      const { error } = await createClient().auth.signOut()
      if (error) throw error
      router.replace('/login')
      router.refresh()
    } catch {
      toast.error('Não foi possível sair. Tente novamente.')
      setLoggingOut(false)
    }
  }

  return (
    <aside
      className={cn(
        'trz-sidebar sticky left-0 top-0 z-40 flex h-screen shrink-0 flex-col',
        'border-r border-white/10 bg-[#10233D] text-white',
        'transition-[width] duration-200',
        collapsed
          ? 'w-[72px]'
          : 'w-[248px]'
      )}
    >

      <div
        className="
          flex h-20
          shrink-0
          items-center
          border-b
          border-white/10
          px-3
        "
      >

        {
          collapsed
            ? (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed(
                      false
                    )
                  }
                  aria-label="Expandir menu"
                  aria-expanded={false}
                  aria-controls="trz-navigation"
                  className="
                    relative mx-auto
                    grid h-touch w-touch
                    place-items-center
                    rounded-[7px]
                    bg-white
                  "
                >

                  <Image
                    src="/branding/logo-trz.png"
                    alt=""
                    width={30}
                    height={30}
                    priority
                    className="
                      h-7 w-7
                      object-contain
                    "
                  />

                  <ChevronRight
                    className="absolute right-0.5 h-3 w-3 text-navy-700"
                  />

                </button>
              )
            : (
                <div
                  className="
                    flex w-full
                    items-center
                    gap-2
                  "
                >

                  <div
                    className="
                      flex h-9
                      min-w-0 flex-1
                      items-center
                      rounded-[6px]
                      border-l-[3px] border-[#E60024]
                      bg-white
                      px-2.5
                    "
                  >

                    <Image
                      src="/branding/logo-tranziran.png"
                      alt="Tranziran"
                      width={164}
                      height={32}
                      priority
                      className="
                        h-7 w-auto
                        max-w-full
                        object-contain
                        object-left
                      "
                    />

                  </div>


                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed(
                        true
                      )
                    }
                    aria-label="Recolher menu"
                    aria-expanded={true}
                    aria-controls="trz-navigation"
                    className="
                      grid h-touch w-touch
                      shrink-0
                      place-items-center
                      rounded-[6px]
                      text-[#A6B8CE]
                      transition-colors
                      hover:bg-white/10
                      hover:text-white
                    "
                  >
                    <ChevronLeft
                      className="h-4 w-4"
                    />
                  </button>

                </div>
              )
        }

      </div>


      <nav id="trz-navigation" aria-label="Navegação principal"
        className="trz-r3-sidebar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!collapsed && <p className="px-2.5 pb-2 text-[11px] font-semibold uppercase tracking-widest text-[#A6B8CE]">Operação</p>}
        {secoesVisiveis.map((secao) => (
          <NavigationGroup key={`${pathname}:${secao.label}`} section={secao}
            activeHref={activeHref} pathname={pathname} collapsed={collapsed}
            onExpand={() => setCollapsed(false)} />
        ))}
      </nav>


      <div
        className="
          shrink-0
          border-t
          border-white/10
          p-2
        "
      >

        <div
          className={cn(
            'flex items-center rounded-[6px]',
            collapsed
              ? 'justify-center'
              : 'gap-2 px-1'
          )}
        >

          <div
            className="
              grid h-8 w-8
              shrink-0
              place-items-center
              rounded-full
              bg-white/10
              text-[11px]
              font-semibold
              text-white
            "
          >
            {iniciais(userName)}
          </div>


          {
            !collapsed &&
            (
              <div
                className="
                  min-w-0
                  flex-1
                "
              >

                <p
                  className="
                    truncate
                    text-xs
                    font-medium
                    text-white
                  "
                >
                  {
                    userName ||
                    'Usuário'
                  }
                </p>


                <p
                  className="
                    truncate
                    text-[10px]
                    capitalize
                    text-[#A6B8CE]
                  "
                >
                  {
                    userPerfil ||
                    'Perfil'
                  }
                </p>

              </div>
            )
          }


          <button
            type="button"
            onClick={
              handleLogout
            }
            disabled={loggingOut}
            title="Sair"
            aria-label={loggingOut ? "Saindo" : "Sair"}
            className={cn(
              'grid h-touch w-touch shrink-0 place-items-center rounded-[6px]',
              'text-[#A6B8CE] transition-colors',
              'hover:bg-white/[0.06] hover:text-red-300',
              collapsed &&
                'hidden'
            )}
          >
            <LogOut
              className="h-4 w-4"
              strokeWidth={1.75}
            />
          </button>

        </div>


        {
          collapsed &&
          (
            <button
              type="button"
              onClick={
                handleLogout
              }
              disabled={loggingOut}
              title="Sair"
              aria-label={loggingOut ? "Saindo" : "Sair"}
              className="
                mx-auto mt-1
                grid h-touch w-touch
                place-items-center
                rounded-[6px]
                text-[#A6B8CE]
                hover:bg-white/[0.06]
                hover:text-red-300
              "
            >
              <LogOut
                className="h-4 w-4"
              />
            </button>
          )
        }

      </div>

    </aside>
  )
}

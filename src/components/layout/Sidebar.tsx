'use client'

import Image from 'next/image'
import Link from 'next/link'

import {
  usePathname,
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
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
  navigationItemIsActive,
  type NavigationIconName,
  visibleNavigationSections,
} from '@/lib/navigation-redesign'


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


  async function handleLogout() {

    const supabase =
      createClient()


    await supabase
      .auth
      .signOut()


    router.push(
      '/login'
    )
  }


  function ativo(
    href: string
  ) {

    return navigationItemIsActive(
      pathname,
      href
    )
  }


  return (
    <aside
      className={cn(
        'trz-sidebar sticky left-0 top-0 z-40 flex h-screen shrink-0 flex-col',
        'border-r border-white/10 bg-navy-900 text-white',
        'transition-[width] duration-200',
        collapsed
          ? 'w-[72px]'
          : 'w-sidebar'
      )}
    >

      <div
        className="
          flex h-16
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
                      bg-white
                      px-2.5
                    "
                  >

                    <Image
                      src="/branding/logo-tranziran.png"
                      alt="Tranziran"
                      width={126}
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
                    className="
                      grid h-touch w-touch
                      shrink-0
                      place-items-center
                      rounded-[6px]
                      text-white/45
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


      <nav
        className="
          trz-r3-sidebar-scroll
          min-h-0 flex-1
          overflow-y-auto
          px-2 py-3
        "
      >

        {
          secoesVisiveis.map(
            (
              secao,
              indice
            ) => (

              <div
                key={
                  secao.label
                }
                className={cn(
                  indice > 0 &&
                    'mt-5'
                )}
              >

                {
                  !collapsed &&
                  (
                    <p
                      className="
                        mb-1.5
                        px-2
                        text-[10px]
                        font-semibold
                        uppercase
                        tracking-[0.12em]
                        text-white/35
                      "
                    >
                      {
                        secao.label
                      }
                    </p>
                  )
                }


                <div className="space-y-0.5">

                  {
                    secao.items.map(
                      (
                        item
                      ) => {

                        const Icon =
                          NAVIGATION_ICONS[item.icon]

                        const isActive =
                          ativo(
                            item.href
                          )


                        return (
                          <Link
                            key={
                              item.href
                            }
                            href={
                              item.href
                            }
                            title={
                              collapsed
                                ? item.label
                                : undefined
                            }
                            className={cn(
                              'relative flex min-h-touch items-center gap-2.5 rounded-[6px] px-2.5',
                              'text-[13px] font-medium transition-colors duration-100',
                              isActive
                                ? 'bg-white/10 text-white'
                                : 'text-white/62 hover:bg-white/[0.06] hover:text-white',
                              collapsed &&
                                'justify-center px-0'
                            )}
                          >

                            {
                              isActive &&
                              (
                                <span
                                  className="
                                    absolute
                                    left-0 top-2
                                    h-5 w-[2px]
                                    rounded-r-full
                                    bg-white
                                  "
                                />
                              )
                            }


                            <Icon
                              className="
                                h-4 w-4
                                shrink-0
                              "
                              strokeWidth={
                                isActive
                                  ? 2
                                  : 1.7
                              }
                            />


                            {
                              !collapsed &&
                              (
                                <span className="truncate">
                                  {
                                    item.label
                                  }
                                </span>
                              )
                            }

                          </Link>
                        )
                      }
                    )
                  }

                </div>

              </div>
            )
          )
        }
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
                    text-white/40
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
            title="Sair"
            aria-label="Sair"
            className={cn(
              'grid h-touch w-touch shrink-0 place-items-center rounded-[6px]',
              'text-white/40 transition-colors',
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
              title="Sair"
              aria-label="Sair"
              className="
                mx-auto mt-1
                grid h-touch w-touch
                place-items-center
                rounded-[6px]
                text-white/40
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

export type NavigationIconName =
  | 'alert'
  | 'checklist'
  | 'clock'
  | 'dashboard'
  | 'document'
  | 'search'
  | 'settings'
  | 'truck'
  | 'users'
  | 'wrench'

export type NavigationItem = {
  href: string
  label: string
  icon: NavigationIconName
  modules: string[]
  adminOnly?: boolean
  excludeField?: boolean
}

export type NavigationSection = {
  label: string
  items: NavigationItem[]
}

export const NAVIGATION_SECTIONS: NavigationSection[] = [
  {
    label: 'Visão geral',
    items: [
      { href: '/dashboard', label: 'Visão geral', icon: 'dashboard', modules: ['dashboard', 'frota'] },
    ],
  },
  {
    label: 'Inspeção',
    items: [
      { href: '/checklists', label: 'Checklists', icon: 'checklist', modules: ['checklist'] },
      { href: '/templates', label: 'Modelos de checklist', icon: 'checklist', modules: ['checklist'], excludeField: true },
    ],
  },
  {
    label: 'Ordens de serviço',
    items: [
      { href: '/frota/os', label: 'Frota', icon: 'checklist', modules: ['frota'] },
      { href: '/manutencao/os', label: 'Manutenção de cavalos', icon: 'wrench', modules: ['manutencao_cavalos'] },
      { href: '/manutencao-leves/os', label: 'Manutenção de leves', icon: 'wrench', modules: ['manutencao_leves'] },
      { href: '/manutencao-carretas/os', label: 'Carretas', icon: 'truck', modules: ['manutencao_carretas'] },
      { href: '/borracharia/os', label: 'Borracharia', icon: 'wrench', modules: ['borracharia'] },
      { href: '/lavagem/os', label: 'Lavagem', icon: 'truck', modules: ['lavagem'] },
      { href: '/rastreamento/os', label: 'Rastreamento', icon: 'search', modules: ['rastreamento'] },
      { href: '/abastecimento/os', label: 'Abastecimento', icon: 'wrench', modules: ['abastecimento'] },
    ],
  },
  {
    label: 'Gestão de frota',
    items: [
      { href: '/veiculos', label: 'Veículos', icon: 'truck', modules: ['frota'] },
      { href: '/motoristas', label: 'Motoristas', icon: 'users', modules: ['frota'] },
      { href: '/manutencao-carretas', label: 'Gestão de carretas', icon: 'truck', modules: ['manutencao_carretas'] },
      { href: '/manutencao', label: 'Painel de manutenção', icon: 'wrench', modules: ['manutencao_cavalos'] },
      { href: '/borracharia', label: 'Painel de borracharia', icon: 'wrench', modules: ['borracharia'] },
      { href: '/lavagem', label: 'Painel de lavagem', icon: 'truck', modules: ['lavagem'] },
      { href: '/rastreamento', label: 'Painel de rastreamento', icon: 'search', modules: ['rastreamento'] },
    ],
  },
  {
    label: 'Rotinas',
    items: [
      { href: '/frota/rotina', label: 'Rotina da frota', icon: 'clock', modules: ['frota'] },
      { href: '/manutencao-carretas/rotina', label: 'Rotina de carretas', icon: 'clock', modules: ['manutencao_carretas'] },
      { href: '/abastecimento/rotina', label: 'Rotina de abastecimento', icon: 'clock', modules: ['abastecimento'] },
    ],
  },
  {
    label: 'Consulta',
    items: [
      { href: '/registro-vida', label: 'Linha de Vida', icon: 'clock', modules: ['registro_vida'] },
      { href: '/documentos', label: 'Documentos', icon: 'document', modules: ['frota'] },
      { href: '/ocorrencias', label: 'Ocorrências', icon: 'alert', modules: ['frota'] },
      { href: '/auditorias', label: 'Auditorias', icon: 'checklist', modules: [], adminOnly: true },
    ],
  },
]

const ADMINISTRATION_SECTION: NavigationSection = {
  label: 'Administração',
  items: [
    { href: '/configuracoes', label: 'Configurações', icon: 'settings', modules: ['administracao'] },
  ],
}

export function canShowAdministration(profile?: string) {
  return profile === 'admin'
}

export function visibleNavigationSections(profile?: string, modules: string[] = []): NavigationSection[] {
  const admin = profile === 'admin'
  const allowed = new Set(modules)
  const field = profile === 'coordenador' || profile === 'supervisor' || profile === 'motorista'
  const sections = NAVIGATION_SECTIONS
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        if (admin) return true
        if (item.adminOnly || (field && item.excludeField)) return false
        if (field && item.href === '/dashboard') return allowed.has('dashboard')
        return item.modules.some((module) => allowed.has(module))
      }),
    }))
    .filter((section) => section.items.length > 0)

  return canShowAdministration(profile)
    ? [...sections, ADMINISTRATION_SECTION]
    : sections
}

export function navigationItemIsActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Escolhe um único destino: uma fila ou rotina específica prevalece sobre o painel pai. */
export function activeNavigationHref(pathname: string, sections: NavigationSection[]) {
  return sections.flatMap((section) => section.items)
    .filter((item) => navigationItemIsActive(pathname, item.href))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href
}

export function visibleMobileNavigationHrefs(
  modules: string[] | null,
  ordersRoute?: string,
) {
  if (ordersRoute) {
    return [ordersRoute, '/mobile/perfil']
  }

  const allowed = modules === null ? null : new Set(modules)

  return [
    '/mobile',
    ...(!allowed || allowed.has('checklist') ? ['/mobile/checklists'] : []),
    ...(!allowed || allowed.has('frota') ? ['/mobile/ocorrencias'] : []),
    ...(!allowed || allowed.has('checklist') ? ['/mobile/offline'] : []),
    '/mobile/perfil',
  ]
}

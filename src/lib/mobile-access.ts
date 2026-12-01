export const NO_MOBILE_MODULE_MESSAGE = 'Este usuário não possui nenhum módulo disponível no ambiente mobile.'

export type MobileModule = {
  id: string
  codigo: string
  nome: string
  ativo: boolean
  possui_mobile: boolean
  rota_mobile: string | null
}

export type MobileGrant = {
  modulo_id: string
  ativo: boolean
  pode_visualizar: boolean
}

export function isValidMobileRoute(route: string | null): route is string {
  return !!route && /^\/mobile(?:\/[a-z0-9-]+)*$/.test(route)
}

export function authorizedMobileModules(modules: MobileModule[], grants: MobileGrant[]): MobileModule[] {
  const visible = new Set(grants.filter((grant) => grant.ativo && grant.pode_visualizar).map((grant) => grant.modulo_id))
  return modules.filter((module) => module.ativo && module.possui_mobile && isValidMobileRoute(module.rota_mobile) && visible.has(module.id))
}

export function assertMobileEligibility(mobile: boolean, modules: MobileModule[], grants: MobileGrant[]): void {
  if (mobile && authorizedMobileModules(modules, grants).length === 0) throw new Error(NO_MOBILE_MODULE_MESSAGE)
}

export function mobileModeUpdateFields(mobile: boolean, modules: MobileModule[], grants: MobileGrant[]): { somente_mobile: boolean } {
  assertMobileEligibility(mobile, modules, grants)
  return { somente_mobile: mobile }
}

export function mobileLanding(profile: string | null, mobile: boolean): string {
  if (mobile || profile === 'motorista') return '/mobile'
  return '/dashboard'
}

export function isAllowedMobilePath(path: string, modules: MobileModule[]): boolean {
  if (path === '/mobile' || path === '/mobile/perfil' || path === '/mobile/configuracoes/usuarios') return true
  if (path.startsWith('/mobile/checklists') || path === '/mobile/historico' || path === '/mobile/offline' || path.startsWith('/mobile/custodia')) {
    return modules.some((module) => module.codigo === 'checklist')
  }
  if (path.startsWith('/mobile/ocorrencias')) return modules.some((module) => module.codigo === 'frota')
  return modules.some((module) => module.rota_mobile !== '/mobile' && (path === module.rota_mobile || path.startsWith(`${module.rota_mobile}/`)))
}

export function mobileRedirect(path: string, landing: string, modules: MobileModule[]): string | null {
  if (!path.startsWith('/mobile')) return landing
  return isAllowedMobilePath(path, modules) ? null : landing === path ? '/mobile' : landing
}

import { describe, expect, it } from 'vitest'

import {
  activeNavigationHref,
  canShowAdministration,
  visibleMobileNavigationHrefs,
  navigationItemIsActive,
  visibleNavigationSections,
} from '../src/lib/navigation-redesign'

function visibleHrefs(profile: string, modules: string[]) {
  return visibleNavigationSections(profile, modules)
    .flatMap((section) => section.items.map((item) => item.href))
}

describe('navegação operacional por permissão', () => {
  it('mantém o perfil de checklist dentro da inspeção autorizada', () => {
    const sections = visibleNavigationSections('coordenador', ['checklist'])

    expect(sections.map((section) => section.label)).toEqual(['Inspeção'])
    expect(visibleHrefs('coordenador', ['checklist'])).toEqual([
      '/checklists',
    ])
  })

  it('não expõe Administração para um perfil operacional', () => {
    const hrefs = visibleHrefs('gestor', ['dashboard', 'frota', 'registro_vida'])

    expect(hrefs).toContain('/dashboard')
    expect(hrefs).toContain('/registro-vida')
    expect(hrefs).not.toContain('/configuracoes')
    expect(canShowAdministration('gestor')).toBe(false)
  })

  it('mantém todos os destinos do shell para o administrador', () => {
    const hrefs = visibleHrefs('admin', [])

    expect(hrefs).toEqual(expect.arrayContaining([
      '/dashboard',
      '/checklists',
      '/manutencao-carretas',
      '/registro-vida',
      '/configuracoes',
    ]))
    expect(canShowAdministration('admin')).toBe(true)
  })

  it('marca como ativa a rota exata ou um descendente real', () => {
    expect(navigationItemIsActive('/manutencao-carretas/os', '/manutencao-carretas')).toBe(true)
    expect(navigationItemIsActive('/manutencao-carretas', '/manutencao')).toBe(false)
    expect(navigationItemIsActive('/checklists', '/checklists')).toBe(true)
  })

  it('oferece fila e painel com rótulos distintos, sem destinos duplicados', () => {
    const sections = visibleNavigationSections('admin', [])
    const hrefs = sections.flatMap((section) => section.items.map((item) => item.href))
    expect(new Set(hrefs).size).toBe(hrefs.length)
    const filas = sections.find((section) => section.label === 'Ordens de serviço')?.items
    expect(filas?.length).toBe(8)
    expect(filas?.every((item) => item.href.endsWith('/os'))).toBe(true)
    expect(hrefs).toContain('/manutencao-carretas')
    expect(hrefs).toContain('/auditorias')
  })

  it('não mostra filas de outros setores nem auditorias administrativas a um gestor', () => {
    const hrefs = visibleHrefs('gestor', ['manutencao_carretas'])
    expect(hrefs).toContain('/manutencao-carretas/os')
    expect(hrefs).toContain('/manutencao-carretas')
    expect(hrefs).not.toContain('/manutencao/os')
    expect(hrefs).not.toContain('/auditorias')
  })

  it('seleciona a rota mais específica e não destaca dois grupos', () => {
    const sections = visibleNavigationSections('admin', [])
    expect(activeNavigationHref('/manutencao-carretas/os', sections)).toBe('/manutencao-carretas/os')
    expect(activeNavigationHref('/manutencao-carretas/rotina', sections)).toBe('/manutencao-carretas/rotina')
    expect(activeNavigationHref('/checklists/123', sections)).toBe('/checklists')
    expect(activeNavigationHref('/os/123', sections)).toBeUndefined()
  })

  it('não anuncia dashboard ao perfil de campo sem o módulo exigido pelo proxy', () => {
    expect(visibleHrefs('coordenador', ['frota'])).not.toContain('/dashboard')
    expect(visibleHrefs('coordenador', ['dashboard'])).toContain('/dashboard')
  })

  it('mantém Perfil, e não Offline, na navegação de uma OS setorial', () => {
    expect(visibleMobileNavigationHrefs(['manutencao_carretas'], '/mobile/carretas')).toEqual([
      '/mobile/carretas',
      '/mobile/perfil',
    ])
    expect(visibleMobileNavigationHrefs(['checklist'])).toContain('/mobile/offline')
    expect(visibleMobileNavigationHrefs(['frota'])).not.toContain('/mobile/offline')
  })
})

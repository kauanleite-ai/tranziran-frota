import { describe, expect, it } from 'vitest'

import {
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
      '/templates',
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

  it('mantém Perfil, e não Offline, na navegação de uma OS setorial', () => {
    expect(visibleMobileNavigationHrefs(['manutencao_carretas'], '/mobile/carretas')).toEqual([
      '/mobile/carretas',
      '/mobile/perfil',
    ])
    expect(visibleMobileNavigationHrefs(['checklist'])).toContain('/mobile/offline')
    expect(visibleMobileNavigationHrefs(['frota'])).not.toContain('/mobile/offline')
  })
})

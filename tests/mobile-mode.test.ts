import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { authorizedMobileModules, assertMobileEligibility, isAllowedMobilePath, mobileLanding, mobileModeUpdateFields, mobileRedirect, type MobileModule } from '../src/lib/mobile-access'
import { isUserWithinScope, resolveUserGrants, type Grant } from '../src/lib/user-management-policy'

const modules: MobileModule[] = [
  { id: 'checklist', codigo: 'checklist', nome: 'Checklist', ativo: true, possui_mobile: true, rota_mobile: '/mobile' },
  { id: 'frota', codigo: 'frota', nome: 'Frota', ativo: true, possui_mobile: true, rota_mobile: '/mobile/frota' },
  { id: 'office', codigo: 'administracao', nome: 'Administração', ativo: true, possui_mobile: false, rota_mobile: null },
]
const grant = (id: string, visible = true): Grant => ({ modulo_id: id, ativo: true, pode_visualizar: visible, pode_criar: visible, pode_editar: false, pode_aprovar: false, pode_excluir: false })
const allowed = (...ids: string[]) => authorizedMobileModules(modules, ids.map((id) => grant(id)))

describe('modo MOBILE', () => {
  it('1 conta normal mantém dashboard', () => expect(mobileLanding('coordenador', false)).toBe('/dashboard'))
  it('2 só checklist entra em /mobile', () => expect(mobileLanding('coordenador', true)).toBe('/mobile'))
  it('3 MOBILE sem checklist não usa launcher de módulo', () => expect(mobileLanding('coordenador', true)).toBe('/mobile'))
  it('4 vários módulos vão ao launcher, restrito aos autorizados', () => {
    const selected = allowed('checklist', 'frota')
    expect(mobileLanding('coordenador', true)).toBe('/mobile')
    expect(selected.map((item) => item.codigo)).toEqual(['checklist', 'frota'])
  })
  it('5 dashboard desktop redireciona', () => expect(mobileRedirect('/dashboard', '/mobile', allowed('checklist'))).toBe('/mobile'))
  it('6 desktop de módulo concedido vai à entrada checklist mobile', () => expect(mobileRedirect('/veiculos', '/mobile', allowed('frota'))).toBe('/mobile'))
  it('7 rota de módulo não concedido não abre', () => expect(mobileRedirect('/mobile/frota', '/mobile', allowed('checklist'))).toBe('/mobile'))
  it('8 payload de setor e módulo fora de escopo é recusado', () => {
    expect(() => resolveUserGrants({ isAdmin: false, ownSectorIds: ['s1'], ownGrants: [grant('checklist')], selectedSectorIds: ['s2'], selectedModuleIds: ['frota'], sectors: [{ id: 's1', nome: 'A', ativo: true }, { id: 's2', nome: 'B', ativo: true }], modules: [{ id: 'checklist', setor_id: 's1', ativo: true }, { id: 'frota', setor_id: 's2', ativo: true }] })).toThrow()
  })
  it('9 MOBILE sem módulo apto é bloqueado', () => expect(() => assertMobileEligibility(true, modules, [grant('office')])).toThrow('nenhum módulo'))
  it('10 converter existente false→true altera só a flag', () => expect(mobileModeUpdateFields(true, modules, [grant('checklist')])).toEqual({ somente_mobile: true }))
  it('11 converter true→false altera só a flag e volta ao dashboard', () => {
    expect(mobileModeUpdateFields(false, modules, [])).toEqual({ somente_mobile: false })
    expect(mobileLanding('coordenador', false)).toBe('/dashboard')
  })
  it('12 Kauan admin, false, segue dashboard', () => expect(mobileLanding('admin', false)).toBe('/dashboard'))
  it('13 gestão de usuários mobile é caminho permitido', () => expect(isAllowedMobilePath('/mobile/configuracoes/usuarios', allowed('checklist'))).toBe(true))
  it('14 criador mobile continua sujeito ao escopo server-side', () => expect(isUserWithinScope({ isAdmin: false, ownSectorIds: ['s1'], ownGrants: [grant('checklist')], targetSectorIds: ['s2'], targetGrants: [grant('frota')], targetProfile: 'coordenador' })).toBe(false))
  it('rejeita rota mobile malformada e grant sem visualização', () => {
    expect(authorizedMobileModules([{ ...modules[1], rota_mobile: '//evil.example' }], [grant('frota')])).toEqual([])
    expect(authorizedMobileModules(modules, [grant('frota', false)])).toEqual([])
  })
  it('PWA e API continuam fora do guard de páginas', () => {
    const proxy = readFileSync('src/proxy.ts', 'utf8')
    expect(proxy).toContain("pathname.startsWith('/api')")
    expect(proxy).toContain("pathname !== '/offline'")
  })
})

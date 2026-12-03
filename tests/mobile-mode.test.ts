import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { authorizedMobileModules, assertMobileEligibility, mobileModeUpdateFields, type MobileModule } from '../src/lib/mobile-access'
import { destinoEntradaERP, moduloDesktop } from '../src/lib/entrada-erp'
import { isUserWithinScope, resolveUserGrants, type Grant } from '../src/lib/user-management-policy'

const modules: MobileModule[] = [
  { id: 'checklist', codigo: 'checklist', nome: 'Checklist', ativo: true, possui_mobile: true, rota_mobile: '/mobile' },
  { id: 'frota', codigo: 'frota', nome: 'Frota', ativo: true, possui_mobile: true, rota_mobile: '/mobile/frota' },
  { id: 'office', codigo: 'administracao', nome: 'Administração', ativo: true, possui_mobile: false, rota_mobile: null },
]
const grant = (id: string, visible = true): Grant => ({ modulo_id: id, ativo: true, pode_visualizar: visible, pode_criar: visible, pode_editar: false, pode_aprovar: false, pode_excluir: false })
const allowed = (...ids: string[]) => authorizedMobileModules(modules, ids.map((id) => grant(id)))

describe('modo MOBILE', () => {
  it('desktop com dashboard concedido entra no dashboard', () => expect(destinoEntradaERP('gestor', false, ['dashboard'], [])).toBe('/dashboard'))
  it('conta de campo com checklist entra no novo checklist mobile', () => expect(destinoEntradaERP('motorista', true, ['checklist'], [])).toBe('/mobile/checklists/novo'))
  it('operador no desktop com checklist entra na interface web', () => expect(destinoEntradaERP('coordenador', false, ['checklist'], [])).toBe('/checklists'))
  it('catálogo mobile respeita os módulos concedidos', () => {
    const selected = allowed('checklist', 'frota')
    expect(selected.map((item) => item.codigo)).toEqual(['checklist', 'frota'])
  })
  it('desktop resolve rotas pelo módulo do recurso', () => {
    expect(moduloDesktop('/veiculos/1')).toBe('frota')
    expect(moduloDesktop('/dashboard')).toBe('dashboard')
  })
  it('8 payload de setor e módulo fora de escopo é recusado', () => {
    expect(() => resolveUserGrants({ isAdmin: false, ownSectorIds: ['s1'], ownGrants: [grant('checklist')], selectedSectorIds: ['s2'], selectedModuleIds: ['frota'], sectors: [{ id: 's1', nome: 'A', ativo: true }, { id: 's2', nome: 'B', ativo: true }], modules: [{ id: 'checklist', setor_id: 's1', ativo: true }, { id: 'frota', setor_id: 's2', ativo: true }] })).toThrow()
  })
  it('9 MOBILE sem módulo apto é bloqueado', () => expect(() => assertMobileEligibility(true, modules, [grant('office')])).toThrow('nenhum módulo'))
  it('10 converter existente false→true altera só a flag', () => expect(mobileModeUpdateFields(true, modules, [grant('checklist')])).toEqual({ somente_mobile: true }))
  it('11 converter true→false altera só a flag', () => {
    expect(mobileModeUpdateFields(false, modules, [])).toEqual({ somente_mobile: false })
  })
  it('o admin continua no dashboard', () => expect(destinoEntradaERP('admin', false, [], [])).toBe('/dashboard'))
  it('14 criador mobile continua sujeito ao escopo server-side', () => expect(isUserWithinScope({ isAdmin: false, ownSectorIds: ['s1'], ownGrants: [grant('checklist')], targetSectorIds: ['s2'], targetGrants: [grant('frota')], targetProfile: 'coordenador' })).toBe(false))
  it('rejeita rota mobile malformada e grant sem visualização', () => {
    expect(authorizedMobileModules([{ ...modules[1], rota_mobile: '//evil.example' }], [grant('frota')])).toEqual([])
    expect(authorizedMobileModules(modules, [grant('frota', false)])).toEqual([])
  })
  it('PWA e API continuam fora do guard de páginas', () => {
    const proxy = readFileSync('src/proxy.ts', 'utf8')
    expect(proxy).toContain("pathname.startsWith('/api')")
    expect(proxy).toContain("const PUBLIC_ROUTES = ['/login', '/offline',")
  })
})

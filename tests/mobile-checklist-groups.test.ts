import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  MOBILE_CHECKLIST_GROUPS, groupsFromProfiles, resolveMobileChecklistEntry,
  profilesForGroups, resolveAuthorizedMobileGroup, resolveMobileChecklistGrant, type MobileChecklistCatalog,
} from '../src/lib/mobile-checklist-groups'
import type { Grant } from '../src/lib/user-management-policy'

const catalog: MobileChecklistCatalog = {
  sectors: [
    { id: 's-checklist', codigo: 'checklist', ativo: true },
    { id: 's-frota', codigo: 'frota', ativo: true },
    { id: 's-p4', codigo: 'manutencao_carretas', ativo: true },
    { id: 's-leves', codigo: 'abastecimento', ativo: true },
  ],
  modules: [
    { id: 'm-checklist', codigo: 'checklist', setor_id: 's-checklist', ativo: true },
    { id: 'm-frota', codigo: 'frota', setor_id: 's-frota', ativo: true },
  ],
  profiles: [
    { id: 'p-cavalo', codigo: 'cavalo', template_id: 't-cavalo', ativo: true },
    { id: 'p-p4', codigo: 'carreta_p4', template_id: 't-p4', ativo: true },
    { id: 'p-gol', codigo: 'veiculo_leve_gol', template_id: 't-gol', ativo: true },
    { id: 'p-fiorino', codigo: 'veiculo_leve_fiorino', template_id: 't-fiorino', ativo: true },
  ],
  templates: [
    { id: 't-cavalo', codigo_registro: 'REG.047', ativo: true },
    { id: 't-p4', codigo_registro: 'REG.048', ativo: true },
    { id: 't-gol', codigo_registro: 'REG.002', ativo: true },
    { id: 't-fiorino', codigo_registro: 'REG.003', ativo: true },
  ],
}
const ownGrant: Grant = { modulo_id: 'm-checklist', ativo: true, pode_visualizar: true, pode_criar: true, pode_editar: false, pode_aprovar: false, pode_excluir: false }
const p = (...codes: string[]) => codes.map((perfil_codigo) => ({ perfil_codigo }))
const admin = (groupIds: string[]) => resolveMobileChecklistGrant({ groupIds, catalog, isAdmin: true, ownSectorIds: [], ownGrants: [], ownProfileIds: [] })

describe('grupos operacionais do checklist MOBILE', () => {
  it('1 Frota mapeia somente Cavalo REG.047 e Novo Checklist entra direto no grupo', () => {
    expect(admin(['frota']).profileIds).toEqual(['p-cavalo'])
    expect(resolveMobileChecklistEntry(p('cavalo')).group?.id).toBe('frota')
  })
  it('2 P4 mapeia todos os equipamentos do perfil carreta_p4 REG.048', () => {
    expect(admin(['p4']).profileIds).toEqual(['p-p4'])
    expect(resolveMobileChecklistEntry(p('carreta_p4')).group?.id).toBe('p4')
  })
  it('3 Gol e Fiorino são um grupo e login direto', () => {
    expect(admin(['leves']).profileIds).toEqual(['p-gol', 'p-fiorino'])
    expect(groupsFromProfiles(p('veiculo_leve_gol', 'veiculo_leve_fiorino')).map((g) => g.id)).toEqual(['leves'])
    expect(resolveMobileChecklistEntry(p('veiculo_leve_gol', 'veiculo_leve_fiorino')).group?.id).toBe('leves')
  })
  it('4 Frota + P4 exibem somente dois grupos', () => {
    expect(groupsFromProfiles(p('cavalo', 'carreta_p4')).map((g) => g.id)).toEqual(['frota', 'p4'])
    expect(resolveMobileChecklistEntry(p('cavalo', 'carreta_p4')).kind).toBe('selector')
  })
  it('5 três grupos exibem exatamente três cards', () => {
    expect(groupsFromProfiles(p('cavalo', 'carreta_p4', 'veiculo_leve_gol', 'veiculo_leve_fiorino')).map((g) => g.id)).toEqual(['frota', 'p4', 'leves'])
  })
  it('6 perfil não concedido não aparece e grupo parcial fica bloqueado', () => {
    expect(profilesForGroups(p('cavalo', 'veiculo_leve_gol'))).toEqual(p('cavalo'))
    expect(groupsFromProfiles(p('veiculo_leve_gol'))).toEqual([])
    expect(() => resolveAuthorizedMobileGroup(p('cavalo'), 'p4')).toThrow('não autorizado')
    expect(() => resolveAuthorizedMobileGroup(p('cavalo', 'carreta_p4'), 'frota', 'carreta_p4')).toThrow('não autorizado')
    expect(resolveAuthorizedMobileGroup(p('cavalo', 'carreta_p4'), 'frota').profiles).toEqual(p('cavalo'))
  })
  it('7 o cadastro oferece uma única opção Gol + Fiorino', () => {
    expect(MOBILE_CHECKLIST_GROUPS.map((g) => g.label)).toEqual(['Checklist Frota', 'Checklist P4', 'Checklist Gol + Fiorino'])
  })
  it('8 home MOBILE é operacional e menu guarda Perfil/Usuários/Sair', () => {
    const home = readFileSync('src/app/mobile/page.tsx', 'utf8')
    const menu = readFileSync('src/components/mobile/MobileAccountMenu.tsx', 'utf8')
    expect(home).toContain('Atividade recente')
    expect(home).toContain('OfflineStatusBar')
    expect(home).toContain('href="/mobile/checklists/novo"')
    expect(home).toContain('dividirIdsVeiculos(vehicleIds)')
    expect(home).toContain("checklistsQuery.in('veiculo_id', ids)")
    expect(home).not.toContain('redirect(mobileChecklistLanding')
    expect(home).not.toContain('Seu ambiente mobile')
    expect(menu).toContain('Meu perfil')
    expect(menu).toContain('Usuários')
    expect(menu).toContain('MobileSignOutButton')
  })
  it('9 desktop e 10 Kauan não mudam o landing antigo', async () => {
    const { destinoEntradaERP } = await import('../src/lib/entrada-erp')
    expect(destinoEntradaERP('coordenador', false, ['checklist'], [])).toBe('/checklists')
    expect(destinoEntradaERP('admin', false, [], [])).toBe('/dashboard')
  })
  it('11 não-admin não pode conceder setor nem perfil que não possui', () => {
    const base = { groupIds: ['frota'], catalog, isAdmin: false, ownSectorIds: ['s-checklist', 's-frota'], ownGrants: [ownGrant], ownProfileIds: ['p-cavalo'] }
    expect(resolveMobileChecklistGrant(base).profileIds).toEqual(['p-cavalo'])
    expect(() => resolveMobileChecklistGrant({ ...base, groupIds: ['p4'] })).toThrow('Setor fora')
    expect(() => resolveMobileChecklistGrant({ ...base, ownProfileIds: [] })).toThrow('Perfil de checklist fora')
    expect(() => resolveMobileChecklistGrant({ ...base, ownGrants: [{ ...ownGrant, pode_criar: false }] })).toThrow('insuficiente')
  })
  it('12 payload malicioso não adiciona módulo funcional nem grupo desconhecido', () => {
    expect(admin(['frota']).grant.modulo_id).toBe('m-checklist')
    expect(admin(['frota']).sectorIds).toEqual(['s-checklist', 's-frota'])
    expect(admin(['p4', 'leves']).sectorIds).toEqual(['s-checklist', 's-p4', 's-leves'])
    expect(() => admin(['frota', 'frota'])).toThrow('inválido')
    expect(() => admin(['frota', 'admin'])).toThrow('inválido')
  })
  it('13 template divergente bloqueia a concessão', () => {
    const wrong = { ...catalog, templates: catalog.templates.map((item) => item.id === 't-p4' ? { ...item, codigo_registro: 'REG.999' } : item) }
    expect(() => resolveMobileChecklistGrant({ groupIds: ['p4'], catalog: wrong, isAdmin: true, ownSectorIds: [], ownGrants: [], ownProfileIds: [] })).toThrow('indisponível')
  })
  it('14 PWA/offline e guarda desktop continuam no proxy', () => {
    const proxy = readFileSync('src/proxy.ts', 'utf8')
    expect(proxy).toContain("const PUBLIC_ROUTES = ['/login', '/offline',")
    expect(proxy).toContain('applyRefreshedCookies(response)')
  })

  it('15 login mobile sempre termina na home operacional', async () => {
    const { destinoEntradaERP } = await import('../src/lib/entrada-erp')
    expect(destinoEntradaERP('motorista', true, ['checklist'], [])).toBe('/mobile/checklists/novo')
    expect(destinoEntradaERP('coordenador', true, ['checklist'], [])).toBe('/mobile/checklists/novo')
  })
})

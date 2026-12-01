import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createWithAuthCompensation } from '../src/lib/user-management-create'
import { isUserWithinScope, resolveUserGrants, type Grant } from '../src/lib/user-management-policy'

const sectors = [
  { id: 'frota', nome: 'Frota', ativo: true },
  { id: 'abastecimento', nome: 'Abastecimento', ativo: true },
  { id: 'terceiro', nome: 'Terceiro', ativo: true },
]
const modules = [
  { id: 'frota-mod', setor_id: 'frota', ativo: true },
  { id: 'abastecimento-mod', setor_id: 'abastecimento', ativo: true },
  { id: 'terceiro-mod', setor_id: 'terceiro', ativo: true },
]
function grant(id: string, overrides: Partial<Grant> = {}): Grant {
  return { modulo_id: id, ativo: true, pode_visualizar: true, pode_criar: true, pode_editar: false, pode_aprovar: false, pode_excluir: false, ...overrides }
}
function decide(ownSectorIds: string[], selectedSectorIds: string[], options: Partial<Parameters<typeof resolveUserGrants>[0]> = {}) {
  return resolveUserGrants({ isAdmin: false, ownSectorIds, selectedSectorIds, sectors, modules,
    ownGrants: ownSectorIds.map((id) => grant(`${id}-mod`)), ...options })
}

describe('gestão de usuários por escopo', () => {
  it('1 admin cria usuário Frota', () => {
    const result = decide([], ['frota'], { isAdmin: true, ownGrants: [] })
    expect(result.grants.map((item) => item.modulo_id)).toEqual(['frota-mod'])
  })
  it('2 admin cria Frota + Abastecimento', () => {
    const result = decide([], ['frota', 'abastecimento'], { isAdmin: true, ownGrants: [] })
    expect(result.grants).toHaveLength(2)
  })
  it('admin pode atribuir perfil transversal conscientemente', () => {
    expect(decide([], ['frota'], { isAdmin: true, ownGrants: [], requestedProfile: 'admin' }).profile).toBe('admin')
  })
  it('3 Frota cria Frota', () => {
    expect(decide(['frota'], ['frota']).grants[0].modulo_id).toBe('frota-mod')
  })
  it('4 Frota não cria Abastecimento', () => {
    expect(() => decide(['frota'], ['abastecimento'])).toThrow('Setor fora')
  })
  it('5 dois setores podem selecionar apenas Frota', () => {
    expect(decide(['frota', 'abastecimento'], ['frota']).grants.map((item) => item.modulo_id)).toEqual(['frota-mod'])
  })
  it('6 dois setores podem conceder os dois', () => {
    expect(decide(['frota', 'abastecimento'], ['frota', 'abastecimento']).grants).toHaveLength(2)
  })
  it('7 usuário comum não cria admin', () => {
    expect(() => decide(['frota'], ['frota'], { requestedProfile: 'admin' })).toThrow('Perfil não permitido')
  })
  it('8 usuário comum não cria gestor com bypass', () => {
    expect(() => decide(['frota'], ['frota'], { requestedProfile: 'gestor' })).toThrow('Perfil não permitido')
  })
  it('9 setor terceiro injetado é rejeitado no servidor', () => {
    expect(() => decide(['frota', 'abastecimento'], ['frota', 'terceiro'])).toThrow('Setor fora')
  })
  it('10 permissão maior que a própria é rejeitada', () => {
    expect(() => decide(['frota'], ['frota'], { requestedGrants: [grant('frota-mod', { pode_excluir: true })] })).toThrow('Permissões granulares')
  })
  it('11 falha pública após criação Auth compensa com deleteUser', async () => {
    const remove = vi.fn(async () => {})
    await expect(createWithAuthCompensation({ createAuth: async () => 'new-id', createPublic: async () => { throw new Error('DB failure') }, deleteAuth: remove })).rejects.toThrow('foi removido')
    expect(remove).toHaveBeenCalledExactlyOnceWith('new-id')
  })
  it('12 chave administrativa não é referenciada no componente cliente', () => {
    const client = readFileSync('src/app/(authenticated)/configuracoes/usuarios/GestaoUsuariosCliente.tsx', 'utf8')
    expect(client).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
    expect(readFileSync('src/lib/supabase/admin.ts', 'utf8')).toContain("import 'server-only'")
  })
  it('13 checagem de escopo não modifica permissões do administrador', () => {
    const original = [grant('frota-mod')]
    const snapshot = JSON.stringify(original)
    expect(isUserWithinScope({ isAdmin: true, ownSectorIds: [], ownGrants: original, targetSectorIds: ['terceiro'], targetGrants: [], targetProfile: 'admin' })).toBe(true)
    expect(JSON.stringify(original)).toBe(snapshot)
  })
  it('não lista usuários com setores externos ou perfil transversal', () => {
    expect(isUserWithinScope({ isAdmin: false, ownSectorIds: ['frota'], ownGrants: [grant('frota-mod')], targetSectorIds: ['frota', 'abastecimento'], targetGrants: [grant('frota-mod')], targetProfile: 'coordenador' })).toBe(false)
    expect(isUserWithinScope({ isAdmin: false, ownSectorIds: ['frota'], ownGrants: [grant('frota-mod')], targetSectorIds: ['frota'], targetGrants: [], targetProfile: 'gestor' })).toBe(false)
  })
  it('não lista usuário com permissão superior à do criador', () => {
    expect(isUserWithinScope({ isAdmin: false, ownSectorIds: ['frota'], ownGrants: [grant('frota-mod')], targetSectorIds: ['frota'], targetGrants: [grant('frota-mod', { pode_excluir: true })], targetProfile: 'coordenador' })).toBe(false)
  })
  it('módulo fora dos setores selecionados é recusado', () => {
    expect(() => decide(['frota', 'abastecimento'], ['frota'], { selectedModuleIds: ['abastecimento-mod'] })).toThrow('Módulo fora')
  })
})

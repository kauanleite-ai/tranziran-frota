export type Grant = {
  modulo_id: string
  pode_visualizar: boolean
  pode_criar: boolean
  pode_editar: boolean
  pode_aprovar: boolean
  pode_excluir: boolean
  ativo: boolean
}

export type Sector = { id: string; nome: string; ativo: boolean }
export type Module = { id: string; setor_id: string | null; ativo: boolean; codigo?: string }

const ACTIONS = ['pode_visualizar', 'pode_criar', 'pode_editar', 'pode_aprovar', 'pode_excluir'] as const

const MODULOS_TRATATIVA = new Set([
  'manutencao_carretas', 'manutencao_cavalos', 'manutencao_leves', 'borracharia',
  'frota', 'lavagem', 'rastreamento', 'abastecimento',
])

export function permissoesPadraoPerfil(perfil: string, codigo: string | undefined, modulo_id: string): Grant {
  const preencheChecklist = ['coordenador', 'supervisor', 'motorista', 'frota'].includes(perfil) && codigo === 'checklist'
  const trataOrdens = ['manutencao', 'frota', 'gestor'].includes(perfil) && MODULOS_TRATATIVA.has(codigo ?? '')
  return {
    modulo_id,
    ativo: true,
    pode_visualizar: true,
    pode_criar: perfil === 'admin' || preencheChecklist,
    pode_editar: perfil === 'admin' || trataOrdens,
    pode_aprovar: perfil === 'admin' || (perfil === 'gestor' && codigo === 'manutencao_carretas'),
    pode_excluir: perfil === 'admin',
  }
}

export function resolveUserGrants(input: {
  isAdmin: boolean
  ownSectorIds: string[]
  ownGrants: Grant[]
  selectedSectorIds: string[]
  selectedModuleIds?: string[]
  requestedGrants?: Grant[]
  sectors: Sector[]
  modules: Module[]
  requestedProfile?: string
}): { profile: string; sectorIds: string[]; grants: Grant[] } {
  if (input.requestedGrants !== undefined && (!Array.isArray(input.requestedGrants) || input.requestedGrants.some((grant) => !grant || typeof grant !== 'object' || typeof grant.modulo_id !== 'string'))) {
    throw new Error('Permissões inválidas.')
  }
  const ids = input.selectedSectorIds
  if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => typeof id !== 'string') || new Set(ids).size !== ids.length) {
    throw new Error('Selecione setores válidos, sem repetição.')
  }
  const activeSectors = new Set(input.sectors.filter((sector) => sector.ativo).map((sector) => sector.id))
  if (ids.some((id) => !activeSectors.has(id) || (!input.isAdmin && !input.ownSectorIds.includes(id)))) {
    throw new Error('Setor fora do seu escopo.')
  }
  const selected = new Set(ids)
  const eligible = input.modules.filter((module) => module.ativo && module.setor_id && selected.has(module.setor_id))
  const ownGrants = new Map(input.ownGrants.filter((grant) => grant.ativo).map((grant) => [grant.modulo_id, grant]))
  const eligibleIds = new Set(eligible.filter((module) => input.isAdmin || ownGrants.get(module.id)?.pode_visualizar).map((module) => module.id))
  const requestedIds = input.selectedModuleIds ?? [...eligibleIds]
  if (!Array.isArray(requestedIds) || requestedIds.some((id) => typeof id !== 'string') || new Set(requestedIds).size !== requestedIds.length || requestedIds.some((id) => !eligibleIds.has(id))) {
    throw new Error('Módulo fora do seu escopo.')
  }
  const selectedModules = new Set(requestedIds)
  if (!input.isAdmin && input.requestedProfile && input.requestedProfile !== 'coordenador') {
    throw new Error('Perfil não permitido para este usuário.')
  }
  const profile = input.isAdmin ? (input.requestedProfile ?? 'coordenador') : 'coordenador'
  if (input.isAdmin && !['admin', 'frota', 'motorista', 'manutencao', 'gestor', 'auditor', 'diretoria', 'coordenador', 'supervisor'].includes(profile)) {
    throw new Error('Perfil inválido.')
  }
  if (!input.isAdmin && input.requestedGrants?.length) {
    throw new Error('Permissões granulares não podem ser concedidas por este usuário.')
  }
  const custom = new Map((input.requestedGrants ?? []).map((grant) => [grant.modulo_id, grant]))
  if (input.isAdmin && (custom.size !== (input.requestedGrants ?? []).length || [...custom.keys()].some((id) => !selectedModules.has(id)))) {
    throw new Error('Permissão para módulo não selecionado.')
  }
  const grants = eligible.filter((module) => selectedModules.has(module.id)).map((module): Grant => {
    const own = ownGrants.get(module.id)
    const asked = custom.get(module.id)
    const defaults: Grant = input.isAdmin
      ? permissoesPadraoPerfil(profile, module.codigo, module.id)
      : { ...own!, modulo_id: module.id, ativo: true }
    const grant = asked ?? defaults
    if (ACTIONS.some((action) => typeof grant[action] !== 'boolean')) throw new Error('Permissão inválida.')
    if (ACTIONS.slice(1).some((action) => grant[action]) && !grant.pode_visualizar) throw new Error('Ações exigem visualização.')
    return { ...grant, modulo_id: module.id, ativo: grant.pode_visualizar }
  })
  if (grants.length === 0) throw new Error('Nenhum módulo permitido para os setores selecionados.')
  return { profile, sectorIds: ids, grants }
}

export function isUserWithinScope(input: {
  isAdmin: boolean
  ownSectorIds: string[]
  ownGrants: Grant[]
  targetSectorIds: string[]
  targetGrants: Grant[]
  targetProfile: string
}): boolean {
  if (input.isAdmin) return true
  if (!['coordenador', 'motorista'].includes(input.targetProfile)) return false
  if (input.targetSectorIds.length === 0 || input.targetSectorIds.some((id) => !input.ownSectorIds.includes(id))) return false
  const own = new Map(input.ownGrants.filter((grant) => grant.ativo).map((grant) => [grant.modulo_id, grant]))
  return input.targetGrants.filter((grant) => grant.ativo).every((grant) => {
    const ceiling = own.get(grant.modulo_id)
    return !!ceiling && ACTIONS.every((action) => !grant[action] || ceiling[action])
  })
}

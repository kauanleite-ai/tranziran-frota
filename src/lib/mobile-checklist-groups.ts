import type { AuthorizedChecklistProfile } from '@/lib/checklist-profile-flow'
import type { Grant } from '@/lib/user-management-policy'

export const MOBILE_CHECKLIST_GROUPS = [
  { id: 'frota', label: 'Checklist Frota', description: 'Cavalos', sectorCode: 'frota', profileCodes: ['cavalo'], templates: ['REG.047'] },
  { id: 'p4', label: 'Checklist P4', description: 'Equipamentos / carretas', sectorCode: 'manutencao_carretas', profileCodes: ['carreta_p4'], templates: ['REG.048'] },
  { id: 'leves', label: 'Checklist Gol + Fiorino', description: 'Veículos leves do Abastecimento', sectorCode: 'abastecimento', profileCodes: ['veiculo_leve_gol', 'veiculo_leve_fiorino'], templates: ['REG.002', 'REG.003'] },
] as const

export type MobileChecklistGroupId = (typeof MOBILE_CHECKLIST_GROUPS)[number]['id']

export type MobileChecklistCatalog = {
  sectors: { id: string; codigo: string; ativo: boolean }[]
  modules: { id: string; codigo: string; setor_id: string | null; ativo: boolean }[]
  profiles: { id: string; codigo: string; template_id: string; ativo: boolean }[]
  templates: { id: string; codigo_registro: string; ativo: boolean }[]
}

export function parseMobileChecklistGroups(value: unknown): MobileChecklistGroupId[] {
  if (!Array.isArray(value) || value.length === 0 || value.some((id) => typeof id !== 'string')) throw new Error('Selecione ao menos um grupo de checklist.')
  const valid = new Set<string>(MOBILE_CHECKLIST_GROUPS.map((group) => group.id))
  if (new Set(value).size !== value.length || value.some((id) => !valid.has(id))) throw new Error('Grupo de checklist inválido.')
  return value as MobileChecklistGroupId[]
}

export function groupsFromProfiles(profiles: Pick<AuthorizedChecklistProfile, 'perfil_codigo'>[]) {
  const codes = new Set(profiles.map((profile) => profile.perfil_codigo))
  return MOBILE_CHECKLIST_GROUPS.filter((group) => group.profileCodes.every((code) => codes.has(code)))
}

export function profilesForGroups<T extends Pick<AuthorizedChecklistProfile, 'perfil_codigo'>>(profiles: T[]): T[] {
  const codes = new Set<string>(groupsFromProfiles(profiles).flatMap((group) => [...group.profileCodes]))
  return profiles.filter((profile) => codes.has(profile.perfil_codigo))
}

export function resolveMobileChecklistEntry(
  profiles: Pick<AuthorizedChecklistProfile, 'perfil_codigo'>[],
  requestedGroup?: string
) {
  const groups = groupsFromProfiles(profiles)
  if (requestedGroup) {
    const group = groups.find((item) => item.id === requestedGroup)
    if (!group) throw new Error('Grupo de checklist não autorizado.')
    return { kind: 'group' as const, group }
  }
  if (groups.length === 0) return { kind: 'blocked' as const, group: null }
  if (groups.length > 1) return { kind: 'selector' as const, group: null }
  return { kind: 'group' as const, group: groups[0] }
}

export function resolveAuthorizedMobileGroup<T extends Pick<AuthorizedChecklistProfile, 'perfil_codigo'>>(
  profiles: T[], requestedGroup: string, requestedProfile?: string
) {
  const group = groupsFromProfiles(profiles).find((item) => item.id === requestedGroup)
  if (!group) throw new Error('Grupo de checklist não autorizado.')
  const codes = group.profileCodes as readonly string[]
  const selected = profiles.filter((profile) => codes.includes(profile.perfil_codigo))
  if (requestedProfile && !selected.some((profile) => profile.perfil_codigo === requestedProfile)) {
    throw new Error('Perfil de checklist não autorizado neste grupo.')
  }
  return { group, profiles: selected }
}

export function resolveMobileChecklistGrant(input: {
  groupIds: unknown
  catalog: MobileChecklistCatalog
  isAdmin: boolean
  ownSectorIds: string[]
  ownGrants: Grant[]
  ownProfileIds: string[]
}) {
  const groupIds = parseMobileChecklistGroups(input.groupIds)
  const selected = MOBILE_CHECKLIST_GROUPS.filter((group) => groupIds.includes(group.id))
  const checklist = input.catalog.modules.find((module) => module.codigo === 'checklist' && module.ativo)
  const checklistSector = input.catalog.sectors.find((sector) => sector.codigo === 'checklist' && sector.ativo)
  if (!checklist || !checklistSector || checklist.setor_id !== checklistSector.id) throw new Error('Catálogo Checklist Central indisponível.')

  const sectors = selected.map((group) => {
    const sector = input.catalog.sectors.find((item) => item.codigo === group.sectorCode && item.ativo)
    if (!sector) throw new Error(`Setor do ${group.label} indisponível.`)
    return sector
  })
  const sectorIds = [...new Set([checklistSector.id, ...sectors.map((sector) => sector.id)])]
  const profileCodes = selected.flatMap((group) => [...group.profileCodes])
  const profileIds = profileCodes.map((code) => {
    const profile = input.catalog.profiles.find((item) => item.codigo === code && item.ativo)
    const expected = MOBILE_CHECKLIST_GROUPS.find((group) => (group.profileCodes as readonly string[]).includes(code))!
    const templateCode = expected.templates[(expected.profileCodes as readonly string[]).indexOf(code)]
    const template = input.catalog.templates.find((item) => item.id === profile?.template_id && item.ativo)
    if (!profile || template?.codigo_registro !== templateCode) throw new Error(`Perfil ou template de ${code} indisponível.`)
    return profile.id
  })
  if (!input.isAdmin) {
    if (sectorIds.some((id) => !input.ownSectorIds.includes(id))) throw new Error('Setor fora do seu escopo.')
    const ownChecklist = input.ownGrants.find((grant) => grant.modulo_id === checklist.id && grant.ativo)
    if (!ownChecklist?.pode_visualizar || !ownChecklist.pode_criar) throw new Error('Permissão Checklist Central insuficiente.')
    if (profileIds.some((id) => !input.ownProfileIds.includes(id))) throw new Error('Perfil de checklist fora do seu escopo.')
  }
  const grant: Grant = {
    modulo_id: checklist.id, ativo: true, pode_visualizar: true, pode_criar: true,
    pode_editar: false, pode_aprovar: false, pode_excluir: false,
  }
  return { groupIds, sectorIds, profileIds, grant, profile: input.isAdmin ? 'motorista' : 'coordenador' }
}

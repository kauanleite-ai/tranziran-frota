'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAppUrl } from '@/lib/app-url'
import { enviarEmailOperacional } from '@/lib/email/ocorrencias'
import { montarLinkConvite } from '@/lib/primeiro-acesso'
import { createWithAuthCompensation } from '@/lib/user-management-create'
import { isUserWithinScope, resolveUserGrants, type Grant } from '@/lib/user-management-policy'
import { assertMobileEligibility, mobileModeUpdateFields, type MobileModule } from '@/lib/mobile-access'
import { MOBILE_CHECKLIST_GROUPS, groupsFromProfiles, resolveMobileChecklistGrant, type MobileChecklistCatalog } from '@/lib/mobile-checklist-groups'

export type NovoUsuarioGerenciado = {
  nome: string
  email: string
  setorIds?: string[]
  moduloIds?: string[]
  perfil?: string
  permissoes?: Grant[]
  somenteMobile?: boolean
  checklistGroupIds?: string[]
}

async function context() {
  const session = await createClient()
  const { data: { user }, error: authError } = await session.auth.getUser()
  if (authError || !user) throw new Error('Faça login novamente.')
  const admin = createAdminClient()
  const { data: profile, error: profileError } = await admin.from('usuarios_perfis')
    .select('user_id, perfil, ativo, somente_mobile, empresa_id, unidade_id').eq('user_id', user.id).single()
  if (profileError || !profile?.ativo) throw new Error('Usuário inativo ou sem perfil.')
  const isAdmin = profile.perfil === 'admin'
  const [sectors, modules, ownSectors, ownModules, checklistProfiles, checklistTemplates, ownChecklistProfiles] = await Promise.all([
    admin.from('setores').select('id, codigo, nome, ativo, ordem').eq('ativo', true).order('ordem'),
    admin.from('modulos').select('id, nome, codigo, setor_id, ativo, ordem, possui_mobile, rota_mobile').eq('ativo', true).order('ordem'),
    admin.from('usuario_setores').select('setor_id').eq('user_id', user.id).eq('ativo', true),
    admin.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar, pode_criar, pode_editar, pode_aprovar, pode_excluir').eq('user_id', user.id).eq('ativo', true),
    admin.from('checklist_perfis').select('id, codigo, template_id, ativo'),
    admin.from('checklist_templates').select('id, codigo_registro, ativo'),
    admin.from('usuario_checklist_perfis').select('checklist_perfil_id').eq('user_id', user.id).eq('ativo', true),
  ])
  if (sectors.error || modules.error || ownSectors.error || ownModules.error || checklistProfiles.error || checklistTemplates.error || ownChecklistProfiles.error) throw new Error('Não foi possível carregar as permissões.')
  return {
    admin, userId: user.id, profile, isAdmin,
    sectors: sectors.data ?? [], modules: modules.data ?? [],
    ownSectorIds: (ownSectors.data ?? []).map((row) => row.setor_id),
    ownGrants: (ownModules.data ?? []).map((row) => ({ ...row, ativo: !!row.ativo })) as Grant[],
    catalog: {
      sectors: sectors.data ?? [], modules: modules.data ?? [],
      profiles: checklistProfiles.data ?? [], templates: checklistTemplates.data ?? [],
    } as MobileChecklistCatalog,
    ownProfileIds: (ownChecklistProfiles.data ?? []).map((row) => row.checklist_perfil_id),
  }
}

export async function podeGerenciarUsuariosMobile(): Promise<boolean> {
  const ctx = await context()
  if (ctx.isAdmin) return true
  return MOBILE_CHECKLIST_GROUPS.some((group) => {
    try {
      resolveMobileChecklistGrant({ groupIds: [group.id], catalog: ctx.catalog, isAdmin: false,
        ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants, ownProfileIds: ctx.ownProfileIds })
      return true
    } catch { return false }
  })
}

export async function listarGestaoUsuarios() {
  const ctx = await context()
  const [profiles, assignments, grants, checklistAssignments] = await Promise.all([
    ctx.admin.from('usuarios_perfis').select('user_id, nome, email, perfil, ativo, somente_mobile').order('nome'),
    ctx.admin.from('usuario_setores').select('user_id, setor_id').eq('ativo', true),
    ctx.admin.from('usuario_modulos').select('user_id, modulo_id, ativo, pode_visualizar, pode_criar, pode_editar, pode_aprovar, pode_excluir').eq('ativo', true),
    ctx.admin.from('usuario_checklist_perfis').select('user_id, checklist_perfil_id').eq('ativo', true),
  ])
  if (profiles.error || assignments.error || grants.error || checklistAssignments.error) throw new Error('Não foi possível listar os usuários.')
  const visible = (profiles.data ?? []).filter((profile) => {
    if (profile.user_id === ctx.userId) return true
    return isUserWithinScope({
      isAdmin: ctx.isAdmin,
      ownSectorIds: ctx.ownSectorIds,
      ownGrants: ctx.ownGrants,
      targetSectorIds: (assignments.data ?? []).filter((row) => row.user_id === profile.user_id).map((row) => row.setor_id),
      targetGrants: (grants.data ?? []).filter((row) => row.user_id === profile.user_id) as Grant[],
      targetProfile: profile.perfil,
    })
  })
  return {
    isAdmin: ctx.isAdmin,
    currentUserId: ctx.userId,
    sectors: ctx.sectors.filter((sector) => ctx.isAdmin || ctx.ownSectorIds.includes(sector.id)),
    modules: ctx.modules.filter((module) => ctx.isAdmin || (module.setor_id && ctx.ownSectorIds.includes(module.setor_id) && ctx.ownGrants.some((grant) => grant.modulo_id === module.id && grant.pode_visualizar))),
    mobileChecklistGroups: MOBILE_CHECKLIST_GROUPS.filter((group) => {
      try {
        resolveMobileChecklistGrant({ groupIds: [group.id], catalog: ctx.catalog, isAdmin: ctx.isAdmin, ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants, ownProfileIds: ctx.ownProfileIds })
        return true
      } catch { return false }
    }).map((group) => ({ id: group.id, label: group.label, description: group.description })),
    users: visible.map((profile) => ({
      ...profile,
      sectorIds: (assignments.data ?? []).filter((row) => row.user_id === profile.user_id).map((row) => row.setor_id),
      checklistGroupIds: groupsFromProfiles((checklistAssignments.data ?? [])
        .filter((row) => row.user_id === profile.user_id)
        .map((row) => ({ perfil_codigo: ctx.catalog.profiles.find((item) => item.id === row.checklist_perfil_id)?.codigo ?? '' })))
        .map((group) => group.id),
      grants: ctx.isAdmin ? (grants.data ?? []).filter((row) => row.user_id === profile.user_id) : [],
      lastAccess: null as string | null,
    })),
  }
}

export async function criarUsuarioGerenciado(input: NovoUsuarioGerenciado) {
  if (!input || typeof input !== 'object') throw new Error('Dados inválidos.')
  const ctx = await context()
  const nome = typeof input.nome === 'string' ? input.nome.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (nome.length < 3 || nome.length > 160) throw new Error('Informe o nome completo.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Informe um e-mail válido.')
  if (input.somenteMobile !== undefined && typeof input.somenteMobile !== 'boolean') throw new Error('Flag MOBILE inválida.')
  if (input.somenteMobile !== true && input.checklistGroupIds !== undefined) throw new Error('Grupos de checklist exigem modo MOBILE.')
  if (input.somenteMobile === true && (input.setorIds?.length || input.moduloIds?.length || input.permissoes?.length)) {
    throw new Error('O cadastro MOBILE aceita somente grupos de checklist.')
  }
  if (input.somenteMobile === true && input.perfil &&
      (!ctx.isAdmin || !['motorista', 'coordenador', 'supervisor'].includes(input.perfil))) {
    throw new Error('Perfil não permitido para os grupos de checklist.')
  }
  const mobileDecision = input.somenteMobile === true ? resolveMobileChecklistGrant({
    groupIds: input.checklistGroupIds, catalog: ctx.catalog, isAdmin: ctx.isAdmin,
    ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants, ownProfileIds: ctx.ownProfileIds,
  }) : null
  const decision = mobileDecision ? {
    profile: input.perfil ?? mobileDecision.profile, sectorIds: mobileDecision.sectorIds, grants: [mobileDecision.grant],
  } : resolveUserGrants({
    isAdmin: ctx.isAdmin, ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants,
    selectedSectorIds: input.setorIds ?? [], selectedModuleIds: input.moduloIds,
    requestedGrants: input.permissoes, requestedProfile: input.perfil,
    sectors: ctx.sectors, modules: ctx.modules,
  })
  assertMobileEligibility(input.somenteMobile === true, ctx.modules as MobileModule[], decision.grants)
  const { data: existing, error: existingError } = await ctx.admin.from('usuarios_perfis').select('user_id').eq('email', email).maybeSingle()
  if (existingError) throw new Error('Não foi possível validar o e-mail.')
  if (existing) throw new Error('E-mail já cadastrado.')

  const origem = getAppUrl()
  if (process.env.NODE_ENV === 'production' && !origem.startsWith('https://')) {
    throw new Error('A origem do convite deve usar HTTPS.')
  }

  let linkConvite = ''
  await createWithAuthCompensation({
    createAuth: async () => {
      const { data, error } = await ctx.admin.auth.admin.generateLink({
        type: 'invite', email, options: { data: { nome } },
      })
      if (error || !data?.user || !data.properties?.hashed_token) {
        throw new Error('Não foi possível gerar o convite. Confira se o e-mail já existe.')
      }
      linkConvite = montarLinkConvite(origem, data.properties.hashed_token)
      return data.user.id
    },
    createPublic: async (userId) => {
      const { error: profileError } = await ctx.admin.from('usuarios_perfis').upsert({
        user_id: userId, nome, email, perfil: decision.profile, ativo: true, somente_mobile: input.somenteMobile === true,
        empresa_id: ctx.profile.empresa_id, unidade_id: ctx.profile.unidade_id,
      }, { onConflict: 'user_id' })
      if (profileError) throw profileError
      const { error: sectorError } = await ctx.admin.from('usuario_setores').insert(decision.sectorIds.map((setor_id, index) => ({ user_id: userId, setor_id, ativo: true, principal: mobileDecision ? index === 1 : index === 0 })))
      if (sectorError) throw sectorError
      const { error: grantError } = await ctx.admin.from('usuario_modulos').insert(decision.grants.map((grant) => ({ ...grant, user_id: userId })))
      if (grantError) throw grantError
      if (mobileDecision) {
        const { error: checklistError } = await ctx.admin.from('usuario_checklist_perfis').insert(mobileDecision.profileIds.map((checklist_perfil_id) => ({ user_id: userId, checklist_perfil_id, ativo: true })))
        if (checklistError) throw checklistError
      }
      const { error: auditError } = await ctx.admin.from('usuario_criacao_auditoria').insert({
        user_id: userId, criado_por: ctx.userId,
        setor_ids: decision.sectorIds,
        modulos_concedidos: decision.grants,
      })
      if (auditError) throw auditError
      const convite = await enviarEmailOperacional({
        to: [email],
        subject: 'Boas-vindas ao Tranziran Checklist',
        html: [
          '<h1>Boas-vindas ao Tranziran Checklist</h1>',
          '<p>Seu acesso ao sistema da Tranziran está pronto. Use o convite para definir sua senha.</p>',
          `<p><a href="${linkConvite}">Definir minha senha</a></p>`,
          '<p>Depois de definir a senha, entre no ERP com o e-mail que recebeu este convite.</p>',
        ].join(''),
      })
      if (convite.emailStatus !== 'enviado') {
        throw new Error('O e-mail de boas-vindas não pôde ser enviado.')
      }
      return true
    },
    deleteAuth: async (userId) => {
      const { error } = await ctx.admin.auth.admin.deleteUser(userId)
      if (error) throw error
    },
  })
  revalidatePath('/configuracoes/usuarios')
  revalidatePath('/mobile/configuracoes/usuarios')
  return { ok: true }
}

export async function alterarSomenteMobile(userId: string, somenteMobile: boolean) {
  if (typeof userId !== 'string' || typeof somenteMobile !== 'boolean') throw new Error('Dados inválidos.')
  if (somenteMobile) throw new Error('Selecione os grupos de checklist para habilitar MOBILE.')
  const ctx = await context()
  if (!ctx.isAdmin) throw new Error('A desativação do modo MOBILE exige administrador.')
  if (userId === ctx.userId) throw new Error('Não é permitido alterar o próprio modo de acesso.')
  const [target, sectors, grants] = await Promise.all([
    ctx.admin.from('usuarios_perfis').select('user_id, perfil, ativo').eq('user_id', userId).maybeSingle(),
    ctx.admin.from('usuario_setores').select('setor_id').eq('user_id', userId).eq('ativo', true),
    ctx.admin.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar, pode_criar, pode_editar, pode_aprovar, pode_excluir').eq('user_id', userId).eq('ativo', true),
  ])
  if (target.error || sectors.error || grants.error || !target.data?.ativo) throw new Error('Usuário não encontrado ou inativo.')
  const targetGrants = (grants.data ?? []) as Grant[]
  if (!isUserWithinScope({
    isAdmin: ctx.isAdmin, ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants,
    targetSectorIds: (sectors.data ?? []).map((row) => row.setor_id),
    targetGrants, targetProfile: target.data.perfil,
  })) throw new Error('Usuário fora do seu escopo.')
  const update = mobileModeUpdateFields(somenteMobile, ctx.modules as MobileModule[], targetGrants)
  const { error } = await ctx.admin.from('usuarios_perfis').update(update).eq('user_id', userId)
  if (error) throw new Error('Não foi possível alterar o modo MOBILE.')
  revalidatePath('/configuracoes/usuarios')
  revalidatePath('/mobile/configuracoes/usuarios')
  return { ok: true }
}

export async function alterarGruposChecklistMobile(userId: string, groupIds: string[]) {
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('Usuário inválido.')
  const ctx = await context()
  if (userId === ctx.userId) throw new Error('Não é permitido alterar o próprio modo de acesso.')
  const decision = resolveMobileChecklistGrant({
    groupIds, catalog: ctx.catalog, isAdmin: ctx.isAdmin,
    ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants, ownProfileIds: ctx.ownProfileIds,
  })
  const [target, sectors, grants, profiles] = await Promise.all([
    ctx.admin.from('usuarios_perfis').select('user_id, perfil, ativo, somente_mobile').eq('user_id', userId).maybeSingle(),
    ctx.admin.from('usuario_setores').select('setor_id, ativo, principal').eq('user_id', userId),
    ctx.admin.from('usuario_modulos').select('modulo_id, ativo, pode_visualizar, pode_criar, pode_editar, pode_aprovar, pode_excluir').eq('user_id', userId),
    ctx.admin.from('usuario_checklist_perfis').select('checklist_perfil_id, ativo').eq('user_id', userId),
  ])
  if (target.error || sectors.error || grants.error || profiles.error || !target.data?.ativo || target.data.perfil === 'admin') throw new Error('Usuário não encontrado ou fora do escopo MOBILE.')
  const targetSectors = sectors.data ?? []
  const targetGrants = (grants.data ?? []) as Grant[]
  const targetProfiles = profiles.data ?? []
  if (!isUserWithinScope({
    isAdmin: ctx.isAdmin, ownSectorIds: ctx.ownSectorIds, ownGrants: ctx.ownGrants,
    targetSectorIds: targetSectors.filter((row) => row.ativo).map((row) => row.setor_id),
    targetGrants: targetGrants.filter((row) => row.ativo), targetProfile: target.data.perfil,
  })) throw new Error('Usuário fora do seu escopo.')
  if (!ctx.isAdmin && targetProfiles.some((row) => row.ativo && !ctx.ownProfileIds.includes(row.checklist_perfil_id))) {
    throw new Error('Perfil atual fora do seu escopo.')
  }

  const managedProfileIds = ctx.catalog.profiles
    .filter((profile) => MOBILE_CHECKLIST_GROUPS.some((group) => (group.profileCodes as readonly string[]).includes(profile.codigo)))
    .map((profile) => profile.id)
  const managedSectorIds = ctx.catalog.sectors
    .filter((sector) => MOBILE_CHECKLIST_GROUPS.some((group) => group.sectorCode === sector.codigo))
    .map((sector) => sector.id)
  const checklistModule = ctx.catalog.modules.find((module) => module.codigo === 'checklist' && module.ativo)!
  const existingChecklistGrant = targetGrants.find((grant) => grant.modulo_id === checklistModule.id)
  const otherModuleSectorIds = new Set(targetGrants.filter((grant) => grant.ativo && grant.modulo_id !== checklistModule.id)
    .map((grant) => ctx.catalog.modules.find((module) => module.id === grant.modulo_id)?.setor_id)
    .filter((id): id is string => typeof id === 'string'))
  const desiredSectorIds = new Set([...decision.sectorIds, ...otherModuleSectorIds])
  const previousPrincipal = targetSectors.find((row) => row.ativo && row.principal)?.setor_id
  const principal = previousPrincipal && previousPrincipal !== decision.sectorIds[0] && desiredSectorIds.has(previousPrincipal)
    ? previousPrincipal : decision.sectorIds[1]
  const selectedProfiles = new Set(decision.profileIds)
  const previousMobile = target.data.somente_mobile

  async function restore() {
    const profileOff = await ctx.admin.from('usuario_checklist_perfis').update({ ativo: false }).eq('user_id', userId).in('checklist_perfil_id', managedProfileIds)
    const profileBack = targetProfiles.filter((row) => managedProfileIds.includes(row.checklist_perfil_id)).length
      ? await ctx.admin.from('usuario_checklist_perfis').upsert(targetProfiles.filter((row) => managedProfileIds.includes(row.checklist_perfil_id)).map((row) => ({ user_id: userId, ...row })), { onConflict: 'user_id,checklist_perfil_id' }) : null
    const clearPrincipals = await ctx.admin.from('usuario_setores').update({ principal: false }).eq('user_id', userId)
    const sectorOff = await ctx.admin.from('usuario_setores').update({ ativo: false, principal: false }).eq('user_id', userId).in('setor_id', [...new Set([...managedSectorIds, ...decision.sectorIds, ...desiredSectorIds])])
    const sectorBack = targetSectors.length
      ? await ctx.admin.from('usuario_setores').upsert(targetSectors.map((row) => ({ user_id: userId, ...row })), { onConflict: 'user_id,setor_id' }) : null
    const moduleBack = existingChecklistGrant
      ? await ctx.admin.from('usuario_modulos').upsert({ user_id: userId, ...existingChecklistGrant }, { onConflict: 'user_id,modulo_id' })
      : await ctx.admin.from('usuario_modulos').update({ ativo: false }).eq('user_id', userId).eq('modulo_id', checklistModule.id)
    const flagBack = await ctx.admin.from('usuarios_perfis').update({ somente_mobile: previousMobile }).eq('user_id', userId)
    if (profileOff.error || profileBack?.error || clearPrincipals.error || sectorOff.error || sectorBack?.error || moduleBack.error || flagBack.error) {
      throw new Error('Falha na edição e na compensação. Intervenção administrativa necessária.')
    }
  }

  try {
    // A associação organizacional não concede os módulos funcionais desses setores.
    const oldPrincipal = targetSectors.find((row) => row.ativo && row.principal && row.setor_id !== principal)
    if (oldPrincipal) {
      const { error } = await ctx.admin.from('usuario_setores').update({ principal: false }).eq('user_id', userId).eq('setor_id', oldPrincipal.setor_id)
      if (error) throw error
    }
    for (const setor_id of desiredSectorIds) {
      const existing = targetSectors.find((row) => row.setor_id === setor_id)
      if (!existing?.ativo || (setor_id === principal && !existing.principal)) {
        const { error } = await ctx.admin.from('usuario_setores').upsert({ user_id: userId, setor_id, ativo: true, principal: setor_id === principal }, { onConflict: 'user_id,setor_id' })
        if (error) throw error
      }
    }
    const noLongerNeeded = managedSectorIds.filter((id) => !desiredSectorIds.has(id))
    if (noLongerNeeded.length) {
      const { error } = await ctx.admin.from('usuario_setores').update({ ativo: false, principal: false }).eq('user_id', userId).in('setor_id', noLongerNeeded)
      if (error) throw error
    }
    if (!existingChecklistGrant?.ativo || !existingChecklistGrant.pode_visualizar || !existingChecklistGrant.pode_criar) {
      const { error } = await ctx.admin.from('usuario_modulos').upsert({ user_id: userId, ...decision.grant }, { onConflict: 'user_id,modulo_id' })
      if (error) throw error
    }
    const { error: profileError } = await ctx.admin.from('usuario_checklist_perfis').upsert(managedProfileIds.map((checklist_perfil_id) => ({
      user_id: userId, checklist_perfil_id, ativo: selectedProfiles.has(checklist_perfil_id),
    })), { onConflict: 'user_id,checklist_perfil_id' })
    if (profileError) throw profileError
    const { error: flagError } = await ctx.admin.from('usuarios_perfis').update({ somente_mobile: true }).eq('user_id', userId)
    if (flagError) throw flagError
  } catch {
    await restore()
    throw new Error('Edição MOBILE não concluída; alterações anteriores foram revertidas.')
  }
  revalidatePath('/configuracoes/usuarios')
  revalidatePath('/mobile/configuracoes/usuarios')
  return { ok: true }
}

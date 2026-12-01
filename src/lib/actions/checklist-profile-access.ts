'use server'

import { createClient } from '@/lib/supabase/server'
import type { AuthorizedChecklistProfile } from '@/lib/checklist-profile-flow'
import { profilesForGroups } from '@/lib/mobile-checklist-groups'

export type AuthorizedChecklistVehicle = {
  id: string
  placa: string
  codigo_frota: string | null
  empresa_id: string
  unidade_id: string | null
  tipo: string
  km_atual: number | null
  checklist_base_concluido: boolean
  checklist_perfil_id: string
  bloqueado_checklist: boolean
  status_operacional: string
  bloqueio_motivo: string | null
}

export async function listarPerfisChecklistAutorizados(): Promise<
  AuthorizedChecklistProfile[]
> {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error('Usuario nao autenticado.')
  }

  const { data, error } = await supabase.rpc(
    'listar_perfis_checklist_autorizados'
  )

  if (error) {
    throw new Error(`Erro ao carregar perfis autorizados: ${error.message}`)
  }

  const profiles = (data ?? []) as AuthorizedChecklistProfile[]
  const { data: owner, error: ownerError } = await supabase.from('usuarios_perfis')
    .select('somente_mobile, ativo').eq('user_id', user.id).single()
  if (ownerError || !owner?.ativo) throw new Error('Usuário sem perfil ativo.')
  if (!owner.somente_mobile) return profiles

  // A RPC inclui o bypass de admin. No ambiente MOBILE exigimos também a
  // concessão explícita, inclusive para um admin marcado como somente_mobile.
  const { data: explicit, error: explicitError } = await supabase.from('usuario_checklist_perfis')
    .select('checklist_perfil_id').eq('user_id', user.id).eq('ativo', true)
  if (explicitError) throw new Error('Não foi possível validar os perfis MOBILE.')
  const allowedIds = new Set((explicit ?? []).map((row) => row.checklist_perfil_id))
  return profilesForGroups(profiles.filter((profile) => allowedIds.has(profile.perfil_id)))
}

export async function assertPerfilChecklistAutorizado(
  checklistPerfilId: string
): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error('Usuario nao autenticado.')
  }

  const { data: autorizado, error } = await supabase.rpc(
    'usuario_tem_acesso_perfil_checklist',
    { p_checklist_perfil_id: checklistPerfilId }
  )

  if (error) {
    throw new Error(`Erro ao validar perfil de checklist: ${error.message}`)
  }

  if (!autorizado) {
    throw new Error('Usuario sem autorizacao para este perfil de checklist.')
  }
  const profiles = await listarPerfisChecklistAutorizados()
  if (!profiles.some((profile) => profile.perfil_id === checklistPerfilId)) {
    throw new Error('Usuário sem autorização explícita para este perfil de checklist.')
  }
}

export async function listarVeiculosChecklistAutorizados(
  perfilCodigo?: string
): Promise<AuthorizedChecklistVehicle[]> {
  const perfis = await listarPerfisChecklistAutorizados()
  const perfisSelecionados = perfilCodigo
    ? perfis.filter((perfil) => perfil.perfil_codigo === perfilCodigo)
    : perfis

  if (perfilCodigo && perfisSelecionados.length !== 1) {
    throw new Error('Usuario sem autorizacao para o perfil de checklist solicitado.')
  }

  const perfilIds = perfisSelecionados.map((perfil) => perfil.perfil_id)
  if (perfilIds.length === 0) return []

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('veiculos')
    .select(`
      id,
      placa,
      codigo_frota,
      empresa_id,
      unidade_id,
      tipo,
      km_atual,
      checklist_base_concluido,
      checklist_perfil_id,
      bloqueado_checklist,
      status_operacional,
      bloqueio_motivo
    `)
    .eq('status', 'ativo')
    .in('checklist_perfil_id', perfilIds)
    .order('placa')

  if (error) {
    throw new Error(`Erro ao carregar veiculos autorizados: ${error.message}`)
  }

  return (data ?? []) as AuthorizedChecklistVehicle[]
}

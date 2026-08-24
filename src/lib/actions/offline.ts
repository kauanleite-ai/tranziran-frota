'use server'

import { dadosParaIniciarChecklist } from '@/lib/actions/checklists'
import { listarFotosBasePerfil } from '@/lib/actions/checklist-base'
import { createClient } from '@/lib/supabase/server'
import {
  OFFLINE_SNAPSHOT_FORMAT,
  type NaturezaChecklistOffline,
  type OfflineSnapshot,
  type OfflineSnapshotPayload,
} from '@/lib/offline/types'

export async function prepararSnapshotChecklistOffline(
  veiculoId: string,
  natureza?: NaturezaChecklistOffline,
  contextoId?: string
): Promise<OfflineSnapshot> {
  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error('Sessão inválida. Entre novamente antes de preparar o offline.')
  }

  const [perfilResult, veiculosResult, motoristasResult, permissoesResult] =
    await Promise.all([
      supabase
        .from('usuarios_perfis')
        .select('nome, email, perfil, ativo')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('veiculos')
        .select(
          'id, placa, codigo_frota, tipo, km_atual, checklist_base_concluido, checklist_perfil_id'
        )
        .eq('status', 'ativo')
        .order('placa'),
      supabase
        .from('motoristas')
        .select('id, nome, matricula')
        .eq('status', 'ativo')
        .order('nome'),
      supabase
        .from('usuario_modulos')
        .select(`
          modulo_id,
          pode_visualizar,
          pode_criar,
          pode_editar,
          pode_aprovar,
          modulos(codigo)
        `)
        .eq('user_id', user.id)
        .eq('ativo', true),
    ])

  if (perfilResult.error || !perfilResult.data || !perfilResult.data.ativo) {
    throw new Error('O perfil do usuário está ausente ou inativo.')
  }
  if (veiculosResult.error) throw new Error(veiculosResult.error.message)
  if (motoristasResult.error) throw new Error(motoristasResult.error.message)
  if (permissoesResult.error) throw new Error(permissoesResult.error.message)

  const configuracao = await dadosParaIniciarChecklist(
    veiculoId,
    natureza,
    contextoId
  )
  const basePhotoSlots = await listarFotosBasePerfil(configuracao.perfil.id)
  const syncedAt = new Date().toISOString()

  const payload: OfflineSnapshotPayload = {
    identity: {
      user_id: user.id,
      nome: perfilResult.data.nome,
      email: user.email ?? perfilResult.data.email ?? null,
      perfil: String(perfilResult.data.perfil),
    },
    permissions: (permissoesResult.data ?? []).map((permissao) => {
      const modulo = permissao.modulos as unknown as { codigo: string } | null

      return {
        modulo_id: permissao.modulo_id,
        modulo_codigo: modulo?.codigo ?? 'desconhecido',
        pode_visualizar: permissao.pode_visualizar,
        pode_criar: permissao.pode_criar,
        pode_editar: permissao.pode_editar,
        pode_aprovar: permissao.pode_aprovar,
      }
    }),
    vehicles: (veiculosResult.data ?? []) as OfflineSnapshotPayload['vehicles'],
    drivers: (motoristasResult.data ?? []) as OfflineSnapshotPayload['drivers'],
    checklist: configuracao as unknown as OfflineSnapshotPayload['checklist'],
    base_photo_slots: basePhotoSlots,
    custody: {
      offline_supported: false,
      reason:
        'Saída, transferência e retorno alteram um ciclo compartilhado e exigem validação exclusiva do estado remoto. Permanecem online nesta versão.',
      remote_state_captured_at: syncedAt,
    },
  }

  const version = [
    OFFLINE_SNAPSHOT_FORMAT,
    configuracao.perfil.id,
    configuracao.template_version_id,
    configuracao.versao,
    configuracao.contexto.contexto_id,
    syncedAt,
  ].join(':')

  return {
    id: crypto.randomUUID(),
    userId: user.id,
    vehicleId: veiculoId,
    profileCode: configuracao.perfil.codigo,
    templateVersionId: configuracao.template_version_id,
    version,
    format: OFFLINE_SNAPSHOT_FORMAT,
    syncedAt,
    payload,
  }
}

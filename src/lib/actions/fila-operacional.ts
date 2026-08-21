'use server'

import {
  createClient,
} from '@/lib/supabase/server'


export type FilaRotina = {
  rotina_veiculo_id: string
  veiculo_id: string
  placa: string
  codigo_frota: string | null
  rotina_codigo: string
  rotina_nome: string
  periodicidade_tipo: 'dias' | 'km'
  status: 'vencida' | 'proxima' | 'sem_base'
  proxima_execucao_em: string | null
  proxima_execucao_km: number | null
  dias_restantes: number | null
  km_restantes: number | null
  executor: string | null
}


export type FilaOS = {
  id: string
  numero: number
  veiculo_id: string
  placa: string
  codigo_frota: string | null
  titulo: string
  prioridade: string
  status: string
  bloqueia_veiculo: boolean
  prazo_em: string | null
  criado_em: string
  origem_tipo: string
}


export type FilaCustodia = {
  ciclo_id: string
  veiculo_id: string
  placa: string
  codigo_frota: string | null
  perfil_codigo: string
  perfil_nome: string
  custodiante_id: string | null
  custodiante_nome: string | null
  cavalo_id: string | null
  cavalo_placa: string | null
  aberto_em: string
  km_saida: number | null
  baseline_atual_id: string | null
}


export type FilaDivergencia = {
  divergencia_id: string
  ocorrencia_id: string
  ocorrencia_numero: number
  ciclo_id: string
  movimentacao_id: string
  baseline_id: string | null
  veiculo_id: string
  placa: string
  codigo_frota: string | null
  item_id: string
  item_nome: string | null
  condicao_referencia: string | null
  condicao_encontrada: string
  observacao: string | null
  custodiante_id: string | null
  custodiante_nome: string | null
  status_ocorrencia: string
  status_tratativa: string | null
  bloqueante: boolean
  registrado_em: string
}


export type FilaOperacionalModulo = {
  modulo_codigo: string
  modulo_nome: string

  resumo: {
    rotinas_vencidas: number
    rotinas_proximas: number
    rotinas_sem_base: number
    os_abertas: number
    os_bloqueantes: number
    custodias_abertas: number
    divergencias_abertas: number
  }

  rotinas_prioritarias: FilaRotina[]

  os_abertas: FilaOS[]

  custodias_abertas: FilaCustodia[]

  divergencias_abertas: FilaDivergencia[]
}


export async function carregarFilaOperacionalModulo(
  codigoModulo: string
): Promise<FilaOperacionalModulo> {
  if (!codigoModulo.trim()) {
    throw new Error(
      'Módulo não informado.'
    )
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'carregar_fila_operacional_modulo',
      {
        p_modulo_codigo:
          codigoModulo,
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  if (!data) {
    throw new Error(
      'Fila operacional não encontrada.'
    )
  }


  return data as unknown as
    FilaOperacionalModulo
}
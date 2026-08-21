'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'


export type CustodiaAbertaRetornoResumo = {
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
  km_saida: number | null
  aberto_em: string
  baseline_id: string
}


export type BaselineRetornoItem = {
  resposta_id: string
  item_id: string
  categoria_id: string
  categoria: string
  item: string
  resposta: string | null
  observacao: string | null
  defeitos: unknown[]
  pneus: unknown[]
  fotos: unknown[]
}


export type PendenciaBaselineRetorno = {
  item_id: string
  defeito_id: string
  ordem_id: string
  modulo_id: string | null
  status_ordem: string
  contexto_chave: unknown
}


export type PreparacaoRetornoCustodia = {
  cicloId: string
  veiculoId: string
  placa: string
  codigoFrota: string | null
  perfilCodigo: string
  perfilNome: string
  custodianteId: string | null
  custodianteNome: string | null
  cavaloId: string | null
  cavaloPlaca: string | null
  kmSaida: number | null
  abertoEm: string
  baselineId: string
  baselineVersao: number
  baselineFingerprint: string
  exigeKmRetorno: boolean
  itens: BaselineRetornoItem[]
  pendenciasExistentes: PendenciaBaselineRetorno[]
}


export type FotoRetornoInput = {
  storage_path: string
  nome_original: string
  tamanho_bytes: number
  mime_type: string
}


export type DivergenciaRetornoInput = {
  item_id: string
  condicao_encontrada: string
  observacao: string
  fotos: FotoRetornoInput[]
}


export type RetornoCustodiaResultado = {
  ciclo_id: string
  movimentacao_id: string
  sem_divergencias: boolean
  ocorrencias_criadas: number
  km_retorno: number | null
  km_percorrido: number | null
}


export async function listarCustodiasAbertasRetorno() {
  const supabase = await createClient()

  const {
    data,
    error,
  } = await supabase.rpc(
    'listar_custodias_abertas_retorno'
  )

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as unknown as CustodiaAbertaRetornoResumo[]
}


export async function prepararRetornoCustodia(
  cicloId: string
): Promise<PreparacaoRetornoCustodia> {
  const supabase = await createClient()

  const {
    data,
    error,
  } = await supabase.rpc(
    'preparar_retorno_custodia',
    {
      p_ciclo_id: cicloId,
    }
  )

  if (error) {
    throw new Error(error.message)
  }

  if (!data) {
    throw new Error(
      'Dados do retorno não encontrados.'
    )
  }

  const raw = data as unknown as {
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
    km_saida: number | null
    aberto_em: string
    baseline_id: string
    baseline_versao: number
    baseline_fingerprint: string
    exige_km_retorno: boolean
    itens: BaselineRetornoItem[]
    pendencias_existentes: PendenciaBaselineRetorno[]
  }

  return {
    cicloId: raw.ciclo_id,
    veiculoId: raw.veiculo_id,
    placa: raw.placa,
    codigoFrota: raw.codigo_frota,
    perfilCodigo: raw.perfil_codigo,
    perfilNome: raw.perfil_nome,
    custodianteId: raw.custodiante_id,
    custodianteNome: raw.custodiante_nome,
    cavaloId: raw.cavalo_id,
    cavaloPlaca: raw.cavalo_placa,
    kmSaida: raw.km_saida,
    abertoEm: raw.aberto_em,
    baselineId: raw.baseline_id,
    baselineVersao: raw.baseline_versao,
    baselineFingerprint: raw.baseline_fingerprint,
    exigeKmRetorno: raw.exige_km_retorno,
    itens: raw.itens ?? [],
    pendenciasExistentes: raw.pendencias_existentes ?? [],
  }
}


export async function registrarRetornoCustodia(
  input: {
    cicloId: string
    kmRetorno?: number | null
    semDivergencias: boolean
    divergencias?: DivergenciaRetornoInput[]
    observacao?: string
  }
): Promise<RetornoCustodiaResultado> {
  if (!input.cicloId) {
    throw new Error(
      'Ciclo de custódia não informado.'
    )
  }

  const divergencias =
    input.divergencias ?? []

  if (
    input.semDivergencias &&
    divergencias.length > 0
  ) {
    throw new Error(
      'Retorno sem alterações não pode possuir divergências.'
    )
  }

  if (
    !input.semDivergencias &&
    divergencias.length === 0
  ) {
    throw new Error(
      'Selecione ao menos um item alterado.'
    )
  }

  for (const divergencia of divergencias) {
    if (!divergencia.condicao_encontrada.trim()) {
      throw new Error(
        'Informe a condição encontrada em todos os itens alterados.'
      )
    }

    if (!divergencia.observacao.trim()) {
      throw new Error(
        'A observação é obrigatória em todos os itens alterados.'
      )
    }

    if (divergencia.fotos.length === 0) {
      throw new Error(
        'A foto é obrigatória em todos os itens alterados.'
      )
    }
  }

  const supabase = await createClient()

  const {
    data,
    error,
  } = await supabase.rpc(
    'registrar_retorno_custodia',
    {
      p_ciclo_id: input.cicloId,
      p_km_retorno: input.kmRetorno ?? null,
      p_sem_divergencias: input.semDivergencias,
      p_divergencias: divergencias,
      p_observacao:
        input.observacao?.trim() || null,
    }
  )

  if (error) {
    throw new Error(error.message)
  }

  for (const path of [
    '/mobile/custodia/retorno',
    '/mobile/checklists',
    '/dashboard',
    '/veiculos',
    '/registro-vida',
    '/ocorrencias',
    '/abastecimento',
    '/manutencao-carretas',
  ]) {
    revalidatePath(path)
  }

  return data as unknown as RetornoCustodiaResultado
}
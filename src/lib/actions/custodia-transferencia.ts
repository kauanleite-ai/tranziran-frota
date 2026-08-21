'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'


export type TransferenciaMotoristaOption = {
  id: string
  nome: string
  matricula: string | null
}


export type TransferenciaCavaloOption = {
  id: string
  placa: string
  codigo_frota: string | null
}


export type TransferenciaBaselineItem = {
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


export type TransferenciaPendencia = {
  item_id: string
  defeito_id: string
  ordem_id: string
  modulo_id: string | null
  status_ordem: string
  contexto_chave: unknown
}


export type PreparacaoTransferenciaCustodia = {
  cicloId: string
  veiculoId: string
  placa: string
  codigoFrota: string | null

  perfilCodigo: string
  perfilNome: string

  custodianteId: string
  custodianteNome: string | null

  cavaloId: string | null
  cavaloPlaca: string | null

  kmSaida: number | null
  abertoEm: string

  baselineId: string
  baselineVersao: number
  baselineFingerprint: string

  exigeKmTransferencia: boolean
  exigeCavalo: boolean

  itens: TransferenciaBaselineItem[]
  pendenciasExistentes: TransferenciaPendencia[]

  motoristas: TransferenciaMotoristaOption[]
  cavalos: TransferenciaCavaloOption[]
}


export type FotoTransferenciaInput = {
  storage_path: string
  nome_original: string
  tamanho_bytes: number
  mime_type: string
}


export type DivergenciaTransferenciaInput = {
  item_id: string

  resposta_atual:
    | 'ok'
    | 'nao_ok'
    | 'nao_se_aplica'

  condicao_encontrada: string
  observacao: string

  fotos: FotoTransferenciaInput[]
}


export type ResultadoTransferenciaCustodia = {
  ciclo_id: string
  movimentacao_id: string

  baseline_anterior_id: string
  baseline_novo_id: string
  baseline_versao: number

  novo_custodiante_id: string
  novo_cavalo_id: string | null

  km: number | null

  sem_divergencias: boolean
  ocorrencias_criadas: number
}


export async function prepararTransferenciaCustodia(
  cicloId: string
): Promise<PreparacaoTransferenciaCustodia> {
  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'preparar_transferencia_custodia',
      {
        p_ciclo_id:
          cicloId,
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  if (!data) {
    throw new Error(
      'Custódia não encontrada.'
    )
  }


  const raw =
    data as unknown as {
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

      itens: TransferenciaBaselineItem[]
      pendencias_existentes: TransferenciaPendencia[]
    }


  if (!raw.custodiante_id) {
    throw new Error(
      'Custódia sem custodiante atual.'
    )
  }


  const {
    data:
      motoristasData,

    error:
      erroMotoristas,
  } =
    await supabase
      .from(
        'motoristas'
      )
      .select(`
        id,
        nome,
        matricula
      `)
      .eq(
        'status',
        'ativo'
      )
      .order(
        'nome',
        {
          ascending:
            true,
        }
      )


  if (erroMotoristas) {
    throw new Error(
      `Erro ao carregar motoristas: ${erroMotoristas.message}`
    )
  }


  const motoristas =
    (
      motoristasData ??
      []
    )
      .filter(
        (motorista) =>
          motorista.id !==
          raw.custodiante_id
      ) as TransferenciaMotoristaOption[]


  let cavalos:
    TransferenciaCavaloOption[] =
      []


  if (
    raw.perfil_codigo ===
    'carreta_p4'
  ) {

    const {
      data:
        perfilCavalo,

      error:
        erroPerfil,
    } =
      await supabase
        .from(
          'checklist_perfis'
        )
        .select(
          'id'
        )
        .eq(
          'codigo',
          'cavalo'
        )
        .eq(
          'ativo',
          true
        )
        .single()


    if (erroPerfil) {
      throw new Error(
        `Perfil Cavalo não encontrado: ${erroPerfil.message}`
      )
    }


    const {
      data:
        cavalosData,

      error:
        erroCavalos,
    } =
      await supabase
        .from(
          'veiculos'
        )
        .select(`
          id,
          placa,
          codigo_frota
        `)
        .eq(
          'checklist_perfil_id',
          perfilCavalo.id
        )
        .eq(
          'status',
          'ativo'
        )
        .order(
          'placa',
          {
            ascending:
              true,
          }
        )


    if (erroCavalos) {
      throw new Error(
        `Erro ao carregar cavalos: ${erroCavalos.message}`
      )
    }


    cavalos =
      (
        cavalosData ??
        []
      ) as TransferenciaCavaloOption[]
  }


  return {
    cicloId:
      raw.ciclo_id,

    veiculoId:
      raw.veiculo_id,

    placa:
      raw.placa,

    codigoFrota:
      raw.codigo_frota,

    perfilCodigo:
      raw.perfil_codigo,

    perfilNome:
      raw.perfil_nome,

    custodianteId:
      raw.custodiante_id,

    custodianteNome:
      raw.custodiante_nome,

    cavaloId:
      raw.cavalo_id,

    cavaloPlaca:
      raw.cavalo_placa,

    kmSaida:
      raw.km_saida,

    abertoEm:
      raw.aberto_em,

    baselineId:
      raw.baseline_id,

    baselineVersao:
      raw.baseline_versao,

    baselineFingerprint:
      raw.baseline_fingerprint,

    exigeKmTransferencia:
      raw.exige_km_retorno,

    exigeCavalo:
      raw.perfil_codigo ===
      'carreta_p4',

    itens:
      raw.itens ??
      [],

    pendenciasExistentes:
      raw.pendencias_existentes ??
      [],

    motoristas,

    cavalos,
  }
}


export async function registrarTransferenciaCustodia(
  input: {
    cicloId: string

    novoMotoristaId: string
    novoCavaloId?: string | null

    km?: number | null

    semDivergencias: boolean

    divergencias?:
      DivergenciaTransferenciaInput[]

    observacao?: string
  }
): Promise<ResultadoTransferenciaCustodia> {
  if (!input.cicloId) {
    throw new Error(
      'Ciclo de custódia não informado.'
    )
  }


  if (!input.novoMotoristaId) {
    throw new Error(
      'Selecione o novo custodiante.'
    )
  }


  const divergencias =
    input.divergencias ??
    []


  if (
    input.semDivergencias &&
    divergencias.length > 0
  ) {
    throw new Error(
      'Transferência sem alterações não pode possuir divergências.'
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


  for (
    const divergencia of
    divergencias
  ) {
    if (
      ![
        'ok',
        'nao_ok',
        'nao_se_aplica',
      ].includes(
        divergencia.resposta_atual
      )
    ) {
      throw new Error(
        'Informe o estado atual dos itens alterados.'
      )
    }


    if (
      !divergencia
        .condicao_encontrada
        .trim()
    ) {
      throw new Error(
        'Informe a condição encontrada nos itens alterados.'
      )
    }


    if (
      !divergencia
        .observacao
        .trim()
    ) {
      throw new Error(
        'A observação é obrigatória nos itens alterados.'
      )
    }


    if (
      divergencia
        .fotos
        .length === 0
    ) {
      throw new Error(
        'A foto é obrigatória nos itens alterados.'
      )
    }
  }


  const supabase =
    await createClient()


  const {
    data,
    error,
  } =
    await supabase.rpc(
      'transferir_ciclo_custodia_comparativo',
      {
        p_ciclo_id:
          input.cicloId,

        p_novo_motorista_id:
          input.novoMotoristaId,

        p_novo_cavalo_id:
          input.novoCavaloId ??
          null,

        p_sem_divergencias:
          input.semDivergencias,

        p_km:
          input.km ??
          null,

        p_divergencias:
          divergencias,

        p_observacao:
          input
            .observacao
            ?.trim() ||
          null,
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  for (
    const path of [
      '/mobile/custodia/transferencia',
      '/mobile/custodia/retorno',
      '/mobile/checklists',
      '/dashboard',
      '/veiculos',
      '/registro-vida',
      '/ocorrencias',
      '/abastecimento',
      '/manutencao-carretas',
    ]
  ) {
    revalidatePath(
      path
    )
  }


  return data as unknown as
    ResultadoTransferenciaCustodia
}
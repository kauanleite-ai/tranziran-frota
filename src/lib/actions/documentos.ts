import { createClient } from '@/lib/supabase/server'

export type EntidadeDocumento =
  | 'motorista'
  | 'veiculo'
  | 'empresa'
  | 'operacao'

export type StatusDocumento =
  | 'vencido'
  | 'critico'
  | 'vencendo'
  | 'atencao'
  | 'em_dia'
  | 'sem_vencimento'
  | 'validade_nao_informada'

export interface DocumentoCentral {
  id: string
  tipo_id: string
  tipo_codigo: string
  tipo_nome: string
  entidade_tipo: EntidadeDocumento
  motorista_id: string | null
  veiculo_id: string | null
  empresa_id: string | null
  referencia_operacional: string | null
  vinculo_nome: string
  numero: string | null
  orgao_emissor: string | null
  data_emissao: string | null
  data_validade: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  observacao: string | null
  status_vencimento: StatusDocumento
  dias_para_vencer: number | null
}

export interface DocumentoTipoCentral {
  id: string
  codigo: string
  nome: string
  entidade_padrao: EntidadeDocumento
  requer_numero: boolean
  requer_validade: boolean
  requer_arquivo: boolean
  alerta_ativo: boolean
  ordem: number
}

interface DocumentoControleRow {
  id: string
  tipo_id: string
  tipo_codigo: string
  tipo_nome: string
  entidade_tipo: EntidadeDocumento
  motorista_id: string | null
  veiculo_id: string | null
  empresa_id: string | null
  referencia_operacional: string | null
  numero: string | null
  orgao_emissor: string | null
  data_emissao: string | null
  data_validade: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  observacao: string | null
  status_vencimento: StatusDocumento
  dias_para_vencer: number | null
}

interface EntidadeNome {
  id: string
  nome: string
}

interface VeiculoNome {
  id: string
  placa: string
}

export async function listarTiposDocumento(): Promise<DocumentoTipoCentral[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('documento_tipos')
    .select(`
      id,
      codigo,
      nome,
      entidade_padrao,
      requer_numero,
      requer_validade,
      requer_arquivo,
      alerta_ativo,
      ordem
    `)
    .eq('ativo', true)
    .order('ordem', { ascending: true })

  if (error) {
    throw new Error(
      `Erro ao carregar tipos de documento: ${error.message}`
    )
  }

  return (data ?? []) as DocumentoTipoCentral[]
}

export async function listarDocumentos(): Promise<DocumentoCentral[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('vw_documentos_controle')
    .select(`
      id,
      tipo_id,
      tipo_codigo,
      tipo_nome,
      entidade_tipo,
      motorista_id,
      veiculo_id,
      empresa_id,
      referencia_operacional,
      numero,
      orgao_emissor,
      data_emissao,
      data_validade,
      arquivo_path,
      arquivo_nome,
      observacao,
      status_vencimento,
      dias_para_vencer
    `)
    .order('data_validade', {
      ascending: true,
      nullsFirst: false,
    })

  if (error) {
    throw new Error(
      `Erro ao carregar documentos: ${error.message}`
    )
  }

  const rows = (data ?? []) as DocumentoControleRow[]

  const motoristaIds = [
    ...new Set(
      rows
        .map((row) => row.motorista_id)
        .filter((id): id is string => Boolean(id))
    ),
  ]

  const veiculoIds = [
    ...new Set(
      rows
        .map((row) => row.veiculo_id)
        .filter((id): id is string => Boolean(id))
    ),
  ]

  const empresaIds = [
    ...new Set(
      rows
        .map((row) => row.empresa_id)
        .filter((id): id is string => Boolean(id))
    ),
  ]

  const motoristaMap = new Map<string, string>()
  const veiculoMap = new Map<string, string>()
  const empresaMap = new Map<string, string>()

  if (motoristaIds.length > 0) {
    const { data: motoristas, error: motoristasError } = await supabase
      .from('motoristas')
      .select('id, nome')
      .in('id', motoristaIds)

    if (motoristasError) {
      throw new Error(
        `Erro ao carregar motoristas dos documentos: ${motoristasError.message}`
      )
    }

    ;((motoristas ?? []) as EntidadeNome[]).forEach((motorista) => {
      motoristaMap.set(motorista.id, motorista.nome)
    })
  }

  if (veiculoIds.length > 0) {
    const { data: veiculos, error: veiculosError } = await supabase
      .from('veiculos')
      .select('id, placa')
      .in('id', veiculoIds)

    if (veiculosError) {
      throw new Error(
        `Erro ao carregar veículos dos documentos: ${veiculosError.message}`
      )
    }

    ;((veiculos ?? []) as VeiculoNome[]).forEach((veiculo) => {
      veiculoMap.set(veiculo.id, veiculo.placa)
    })
  }

  if (empresaIds.length > 0) {
    const { data: empresas, error: empresasError } = await supabase
      .from('empresas')
      .select('id, nome')
      .in('id', empresaIds)

    if (empresasError) {
      throw new Error(
        `Erro ao carregar empresas dos documentos: ${empresasError.message}`
      )
    }

    ;((empresas ?? []) as EntidadeNome[]).forEach((empresa) => {
      empresaMap.set(empresa.id, empresa.nome)
    })
  }

  return rows.map((row) => {
    let vinculoNome = 'Não identificado'

    if (row.entidade_tipo === 'motorista' && row.motorista_id) {
      vinculoNome =
        motoristaMap.get(row.motorista_id) ??
        'Motorista não encontrado'
    }

    if (row.entidade_tipo === 'veiculo' && row.veiculo_id) {
      vinculoNome =
        veiculoMap.get(row.veiculo_id) ??
        'Veículo não encontrado'
    }

    if (row.entidade_tipo === 'empresa' && row.empresa_id) {
      vinculoNome =
        empresaMap.get(row.empresa_id) ??
        'Empresa não encontrada'
    }

    if (row.entidade_tipo === 'operacao') {
      vinculoNome =
        row.referencia_operacional ??
        'Operação não identificada'
    }

    return {
      ...row,
      vinculo_nome: vinculoNome,
    }
  })
}
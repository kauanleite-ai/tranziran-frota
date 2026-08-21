export type PrioridadeOS =
  | 'baixa'
  | 'media'
  | 'alta'
  | 'critica'

export type StatusOS =
  | 'aberta'
  | 'triagem'
  | 'em_execucao'
  | 'aguardando_peca'
  | 'aguardando_terceiro'
  | 'aguardando_validacao'
  | 'concluida'
  | 'cancelada'

export interface VeiculoResumoOS {
  id: string
  placa: string
  codigo_frota: string | null
  fabricante: string | null
  modelo: string | null
}

export interface OrdemServicoResumo {
  id: string
  numero: number
  veiculo_id: string
  titulo: string
  descricao: string | null
  prioridade: PrioridadeOS
  status: StatusOS
  bloqueia_veiculo: boolean
  km_abertura: number | null
  prazo_em: string | null
  data_inicio: string | null
  data_conclusao: string | null
  criado_em: string
  atualizado_em: string
  veiculo: VeiculoResumoOS | null
}

export interface PainelManutencao {
  abertas: number
  emAnalise: number
  emManutencao: number
  aguardando: number
  vencidas: number
  recentes: OrdemServicoResumo[]
}

export interface NovaOrdemServicoInput {
  veiculo_id: string
  titulo: string
  descricao: string
  prioridade: PrioridadeOS
  prazo_em: string | null
  km_abertura: number | null
}
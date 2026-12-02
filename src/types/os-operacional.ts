export type StatusOSDetalhe =
  | 'aberta'
  | 'triagem'
  | 'em_execucao'
  | 'aguardando_peca'
  | 'aguardando_terceiro'
  | 'aguardando_validacao'
  | 'resolvida'
  | 'concluida'
  | 'cancelada'


export type PrioridadeOSDetalhe =
  | 'baixa'
  | 'media'
  | 'alta'
  | 'critica'


export type ItemOSDetalhe = {
  id: string

  grupo:
    string

  defeito:
    string | null

  observacao_abertura:
    string | null

  diagnostico:
    string | null

  solucao:
    string | null

  metadata:
    Record<string, unknown>
}


export type HistoricoOSDetalhe = {
  id: string
  autor: string | null

  status_anterior:
    string | null

  status_novo:
    string

  observacao:
    string | null

  usuario_id:
    string | null

  metadata:
    Record<string, unknown>

  criado_em:
    string
}


export type OSDetalhe = {

  ordem: {
    id: string

    numero:
      number

    checklist_id:
      string | null

    origem_tipo:
      string

    titulo:
      string

    descricao:
      string | null

    prioridade:
      PrioridadeOSDetalhe

    status:
      StatusOSDetalhe

    bloqueia_veiculo:
      boolean

    km_abertura:
      number | null

    prazo_em:
      string | null

    responsavel_id:
      string | null

    data_inicio:
      string | null

    data_conclusao:
      string | null

    observacao_final:
      string | null
    evidencia_url: string | null

    criado_em:
      string

    atualizado_em:
      string
  }


  modulo: {
    id: string
    codigo: string
    nome: string
  }


  veiculo: {
    id: string
    placa: string
    codigo_frota: string | null
    fabricante: string | null
    modelo: string | null
  } | null


  itens:
    ItemOSDetalhe[]


  historico:
    HistoricoOSDetalhe[]

  fotosChecklist: { nome: string; url: string }[]

  podeEditar:
    boolean
}

export type StatusDocumentoChecklistCentral =
  | 'em_dia'
  | 'atencao'
  | 'vencendo'
  | 'critico'
  | 'vencido'
  | 'validade_nao_informada'
  | 'nao_cadastrado'
  | 'entidade_nao_informada'


export type DocumentoChecklistCentralRegistro = {
  id: string
  tipo_id: string
  tipo_codigo: string
  tipo_nome: string
  numero: string | null
  orgao_emissor: string | null
  data_emissao: string | null
  data_validade: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  observacao: string | null
  status_vencimento: string
  dias_para_vencer: number | null
}


export type DocumentoChecklistCentral = {
  item_id: string
  regra_id: string

  titulo: string

  entidade_origem:
    | 'veiculo'
    | 'motorista'

  entidade_id:
    string |
    null

  modo:
    | 'tipo'
    | 'palavras'

  aliases: string[]

  status_resumo:
    StatusDocumentoChecklistCentral

  regular: boolean

  quantidade: number

  documentos:
    DocumentoChecklistCentralRegistro[]
}
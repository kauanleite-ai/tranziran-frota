export type EventoNotificacao =
  | 'os_criada'
  | 'os_critica'
  | 'os_atribuida'
  | 'os_aguardando_peca'
  | 'os_enviada_terceiro'
  | 'devolutiva_recebida'
  | 'os_aguardando_validacao'
  | 'os_concluida'


export type TipoDestinatarioNotificacao =
  | 'to'
  | 'cc'


export type StatusEnvioNotificacao =
  | 'pendente'
  | 'enviado'
  | 'erro'
  | 'sem_destinatario'
  | 'ignorado_regra'


export type ModuloNotificacao = {
  id: string
  codigo: string
  nome: string
}


export type EmpresaNotificacao = {
  id: string
  nome: string
}


export type UnidadeNotificacao = {
  id: string
  empresa_id: string
  nome: string
  cidade: string | null
  estado: string | null
}


export type DestinatarioNotificacao = {
  id: string
  modulo_id: string
  empresa_id: string | null
  unidade_id: string | null
  evento: EventoNotificacao
  nome: string | null
  email: string
  tipo: TipoDestinatarioNotificacao
  ativo: boolean
  criado_em: string
}


export type EnvioNotificacaoResumo = {
  id: string
  ordem_id: string
  ordem_numero: number | null
  placa: string | null
  modulo_id: string
  modulo_nome: string
  evento: string
  assunto: string | null
  destinatarios: string[]
  cc: string[]
  status: StatusEnvioNotificacao
  tentativas: number
  message_id: string | null
  erro: string | null
  enviado_em: string | null
  criado_em: string
}


export type DadosNotificacoesAdmin = {
  modulos: ModuloNotificacao[]
  empresas: EmpresaNotificacao[]
  unidades: UnidadeNotificacao[]
  destinatarios: DestinatarioNotificacao[]
  envios: EnvioNotificacaoResumo[]
}


export type SalvarDestinatarioNotificacaoInput = {
  id?: string
  modulo_id: string
  empresa_id?: string | null
  unidade_id?: string | null
  evento: EventoNotificacao
  nome?: string | null
  email: string
  tipo: TipoDestinatarioNotificacao
  ativo: boolean
}
import type {
  CatalogoArea,
  CatalogoDefeito,
  CatalogoGrupo,
  CatalogoOrigemOS,
} from '@/types/manutencao-catalogo'

import type {
  PrioridadeOS,
  VeiculoResumoOS,
} from '@/types/manutencao'


export type TipoOS =
  | 'corretiva'
  | 'preventiva'
  | 'inspecao'
  | 'campanha'
  | 'socorro'


export type ExecucaoOS =
  | 'interna'
  | 'externa'


export interface ResponsavelOS {
  user_id: string
  nome: string
  email: string | null
  perfil: string
}


export interface DadosNovaOS {
  solicitanteNome: string

  veiculos:
    VeiculoResumoOS[]

  grupos:
    CatalogoGrupo[]

  defeitos:
    CatalogoDefeito[]

  areas:
    CatalogoArea[]

  origens:
    CatalogoOrigemOS[]

  responsaveis:
    ResponsavelOS[]
}


export interface ItemNovaOSInput {
  grupo_id: string
  defeito_id: string
  observacao: string
}


export interface NovaOrdemServicoV2Input {
  veiculo_id: string

  tipo_os: TipoOS

  execucao_tipo:
    ExecucaoOS

  origem_os_id: string

  area_id:
    string | null

  prioridade:
    PrioridadeOS

  km_abertura:
    number | null

  prazo_em:
    string | null

  retorno_previsto:
    string | null

  responsavel_id:
    string | null

  prestador_externo:
    string | null

  bloqueia_veiculo:
    boolean

  itens:
    ItemNovaOSInput[]
}
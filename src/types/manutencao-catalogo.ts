export interface CatalogoGrupo {
  id: string
  nome: string
  descricao: string | null
  ordem: number
  ativo: boolean
}

export interface CatalogoDefeito {
  id: string
  grupo_id: string
  nome: string
  descricao: string | null
  impeditivo: boolean
  ativo: boolean
}

export interface CatalogoServico {
  id: string
  grupo_id: string
  nome: string
  descricao: string | null
  tempo_padrao_minutos: number | null
  ativo: boolean
}

export interface CatalogoCausa {
  id: string
  grupo_id: string | null
  nome: string
  descricao: string | null
  ativo: boolean
}

export interface CatalogoArea {
  id: string
  nome: string
  descricao: string | null
  ativo: boolean
}

export interface CatalogoOrigemOS {
  id: string
  codigo: string
  nome: string
  descricao: string | null
  automatico: boolean
  ativo: boolean
}

export interface CatalogoManutencao {
  grupos: CatalogoGrupo[]
  defeitos: CatalogoDefeito[]
  servicos: CatalogoServico[]
  causas: CatalogoCausa[]
  areas: CatalogoArea[]
  origens: CatalogoOrigemOS[]
}

export type TipoCatalogoManutencao =
  | 'grupo'
  | 'defeito'
  | 'servico'
  | 'causa'
  | 'area'
  | 'origem'

export interface SalvarGrupoInput {
  id?: string | null
  nome: string
  descricao?: string
  ordem?: number
}

export interface SalvarDefeitoInput {
  id?: string | null
  grupo_id: string
  nome: string
  descricao?: string
  impeditivo?: boolean
}

export interface SalvarServicoInput {
  id?: string | null
  grupo_id: string
  nome: string
  descricao?: string
  tempo_padrao_minutos?: number | null
}

export interface SalvarCausaInput {
  id?: string | null
  grupo_id?: string | null
  nome: string
  descricao?: string
}

export interface SalvarAreaInput {
  id?: string | null
  nome: string
  descricao?: string
}

export interface SalvarOrigemInput {
  id?: string | null
  nome: string
  descricao?: string
}
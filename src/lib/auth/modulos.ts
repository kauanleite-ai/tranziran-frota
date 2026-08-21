import 'server-only'

import { createClient } from '@/lib/supabase/server'

export type AcaoModulo =
  | 'visualizar'
  | 'criar'
  | 'editar'
  | 'aprovar'
  | 'excluir'

type PerfilRow = {
  nome: string
  perfil: string
  ativo: boolean
}

type ModuloRow = {
  id: string
  codigo: string
  nome: string
  setor_id: string | null
  ativo: boolean
}

export interface AcessoModulo {
  userId: string
  nome: string
  perfil: string
  modulo: ModuloRow
}

export async function obterAcessoModulo(
  codigoModulo: string,
  acao: AcaoModulo = 'visualizar'
): Promise<AcessoModulo | null> {
  const supabase =
    await createClient()

  const {
    data: {
      user,
    },
  } =
    await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const {
    data: perfilData,
  } =
    await supabase
      .from('usuarios_perfis')
      .select(
        'nome, perfil, ativo'
      )
      .eq(
        'user_id',
        user.id
      )
      .maybeSingle()

  const perfil =
    perfilData as
      | PerfilRow
      | null

  if (
    !perfil ||
    !perfil.ativo
  ) {
    return null
  }

  const {
    data: moduloData,
  } =
    await supabase
      .from('modulos')
      .select(
        'id, codigo, nome, setor_id, ativo'
      )
      .eq(
        'codigo',
        codigoModulo
      )
      .eq(
        'ativo',
        true
      )
      .maybeSingle()

  const modulo =
    moduloData as
      | ModuloRow
      | null

  if (!modulo) {
    return null
  }

  /*
    Administrador possui acesso
    total por regra do sistema.
  */
  if (
    perfil.perfil ===
    'admin'
  ) {
    return {
      userId:
        user.id,

      nome:
        perfil.nome,

      perfil:
        perfil.perfil,

      modulo,
    }
  }

  let query =
    supabase
      .from('usuario_modulos')
      .select('id')
      .eq(
        'user_id',
        user.id
      )
      .eq(
        'modulo_id',
        modulo.id
      )
      .eq(
        'ativo',
        true
      )
      .eq(
        'pode_visualizar',
        true
      )

  if (
    acao === 'criar'
  ) {
    query =
      query.eq(
        'pode_criar',
        true
      )
  }

  if (
    acao === 'editar'
  ) {
    query =
      query.eq(
        'pode_editar',
        true
      )
  }

  if (
    acao === 'aprovar'
  ) {
    query =
      query.eq(
        'pode_aprovar',
        true
      )
  }

  if (
    acao === 'excluir'
  ) {
    query =
      query.eq(
        'pode_excluir',
        true
      )
  }

  const {
    data: permissao,
  } =
    await query.maybeSingle()

  if (!permissao) {
    return null
  }

  return {
    userId:
      user.id,

    nome:
      perfil.nome,

    perfil:
      perfil.perfil,

    modulo,
  }
}
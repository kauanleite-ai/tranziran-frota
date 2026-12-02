'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export type ModuloAcesso = {
  id: string
  codigo: string
  nome: string
  descricao: string | null
  ordem: number
}

export type PermissaoModuloUsuario = {
  modulo_id: string
  pode_visualizar: boolean
  pode_criar: boolean
  pode_editar: boolean
  pode_aprovar: boolean
  pode_excluir: boolean
  ativo: boolean
}

export type UsuarioAcesso = {
  user_id: string
  nome: string
  email: string
  perfil: string
  ativo: boolean
  empresa_id: string | null
  unidade_id: string | null
  permissoes: PermissaoModuloUsuario[]
}

export type DadosUsuariosAcessos = {
  usuarioAtualId: string
  usuarios: UsuarioAcesso[]
  modulos: ModuloAcesso[]
}

export type SalvarAcessosInput = {
  user_id: string
  ativo: boolean
  perfil: string
  permissoes: PermissaoModuloUsuario[]
}

async function exigirAdmin() {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    throw new Error(
      'Sessão inválida. Faça login novamente.'
    )
  }

  const {
    data: perfil,
    error: perfilError,
  } = await supabase
    .from('usuarios_perfis')
    .select('perfil, ativo')
    .eq('user_id', user.id)
    .maybeSingle()

  if (
    perfilError ||
    !perfil ||
    perfil.ativo === false ||
    perfil.perfil !== 'admin'
  ) {
    throw new Error(
      'Acesso restrito ao administrador geral.'
    )
  }

  return {
    userId: user.id,
    admin: createAdminClient(),
  }
}

export async function listarUsuariosAcessos(): Promise<DadosUsuariosAcessos> {
  const {
    userId,
    admin,
  } = await exigirAdmin()

  const [
    usuariosResult,
    modulosResult,
    permissoesResult,
  ] = await Promise.all([
    admin
      .from('usuarios_perfis')
      .select(`
        user_id,
        nome,
        email,
        perfil,
        ativo,
        empresa_id,
        unidade_id
      `)
      .order('nome', {
        ascending: true,
      }),

    admin
      .from('modulos')
      .select(`
        id,
        codigo,
        nome,
        descricao,
        ordem
      `)
      .eq('ativo', true)
      .order('ordem', {
        ascending: true,
      }),

    admin
      .from('usuario_modulos')
      .select(`
        user_id,
        modulo_id,
        pode_visualizar,
        pode_criar,
        pode_editar,
        pode_aprovar,
        pode_excluir,
        ativo
      `),
  ])

  if (usuariosResult.error) {
    throw new Error(
      `Erro ao listar usuários: ${usuariosResult.error.message}`
    )
  }

  if (modulosResult.error) {
    throw new Error(
      `Erro ao listar módulos: ${modulosResult.error.message}`
    )
  }

  if (permissoesResult.error) {
    throw new Error(
      `Erro ao listar permissões: ${permissoesResult.error.message}`
    )
  }

  const permissoesPorUsuario =
    new Map<
      string,
      PermissaoModuloUsuario[]
    >()

  for (
    const permissao
    of permissoesResult.data ?? []
  ) {
    const lista =
      permissoesPorUsuario.get(
        permissao.user_id
      ) ?? []

    lista.push({
      modulo_id:
        permissao.modulo_id,

      pode_visualizar:
        Boolean(
          permissao.pode_visualizar
        ),

      pode_criar:
        Boolean(
          permissao.pode_criar
        ),

      pode_editar:
        Boolean(
          permissao.pode_editar
        ),

      pode_aprovar:
        Boolean(
          permissao.pode_aprovar
        ),

      pode_excluir:
        Boolean(
          permissao.pode_excluir
        ),

      ativo:
        Boolean(
          permissao.ativo
        ),
    })

    permissoesPorUsuario.set(
      permissao.user_id,
      lista
    )
  }

  return {
    usuarioAtualId: userId,

    usuarios:
      (usuariosResult.data ?? [])
        .map((usuario) => ({
          user_id:
            usuario.user_id,

          nome:
            usuario.nome,

          email:
            usuario.email,

          perfil:
            String(
              usuario.perfil
            ),

          ativo:
            Boolean(
              usuario.ativo
            ),

          empresa_id:
            usuario.empresa_id,

          unidade_id:
            usuario.unidade_id,

          permissoes:
            permissoesPorUsuario.get(
              usuario.user_id
            ) ?? [],
        })),

    modulos:
      (modulosResult.data ?? [])
        .map((modulo) => ({
          id:
            modulo.id,

          codigo:
            modulo.codigo,

          nome:
            modulo.nome,

          descricao:
            modulo.descricao,

          ordem:
            modulo.ordem,
        })),
  }
}

export type CriarUsuarioInput = { nome: string; email: string; senha: string; perfil: string }

// A entrada antiga não registra setores nem auditoria e não deve criar contas.
export async function criarUsuario(_input: CriarUsuarioInput): Promise<never> {
  void _input
  throw new Error('Cadastro antigo desativado. Use Configurações > Usuários.')
}
export async function salvarAcessosUsuario(
  input: SalvarAcessosInput
) {
  const {
    userId: usuarioAtualId,
    admin,
  } = await exigirAdmin()

  if (!input.user_id) {
    throw new Error(
      'Usuário inválido.'
    )
  }

  const {
    data: usuarioAlvo,
    error: usuarioError,
  } = await admin
    .from('usuarios_perfis')
    .select(`
      user_id,
      perfil,
      ativo,
      somente_mobile
    `)
    .eq(
      'user_id',
      input.user_id
    )
    .maybeSingle()

  if (
    usuarioError ||
    !usuarioAlvo
  ) {
    throw new Error(
      'Usuário não encontrado.'
    )
  }

  /*
    O administrador nunca pode
    desativar a própria conta.
  */
  if (
    input.user_id ===
      usuarioAtualId &&
    input.ativo === false
  ) {
    throw new Error(
      'Você não pode desativar a própria conta administrativa.'
    )
  }

  /*
    Proteção do último administrador.
  */
  if (
    usuarioAlvo.perfil ===
      'admin' &&
    input.ativo === false
  ) {
    const {
      count,
      error: countError,
    } = await admin
      .from('usuarios_perfis')
      .select(
        'user_id',
        {
          count: 'exact',
          head: true,
        }
      )
      .eq(
        'perfil',
        'admin'
      )
      .eq(
        'ativo',
        true
      )

    if (countError) {
      throw new Error(
        countError.message
      )
    }

    if (
      (count ?? 0) <= 1
    ) {
      throw new Error(
        'O último administrador ativo não pode ser desativado.'
      )
    }
  }

  const perfisGerenciaveis = [
    'diretoria',
    'gestor',
    'coordenador',
    'supervisor',
    'motorista',
  ]

  let perfilDestino =
    usuarioAlvo.perfil

  if (
    usuarioAlvo.perfil ===
    'admin'
  ) {
    /*
      O administrador principal
      nao pode ser rebaixado pela interface.
    */
    {
      throw new Error(
        'O perfil do administrador principal não pode ser alterado.'
      )
    }

    perfilDestino =
      'admin'
  } else {
    if (
      !perfisGerenciaveis.includes(
        input.perfil
      )
    ) {
      throw new Error(
        'Perfil de usuário inválido.'
      )
    }

    perfilDestino =
      input.perfil
  }

  if (usuarioAlvo.somente_mobile && input.ativo) {
    const { data: mobileModules, error: mobileModulesError } = await admin.from('modulos')
      .select('id, codigo, nome, ativo, possui_mobile, rota_mobile').eq('ativo', true)
    if (mobileModulesError) throw new Error('Não foi possível validar módulos mobile.')
    const { assertMobileEligibility } = await import('@/lib/mobile-access')
    assertMobileEligibility(true, mobileModules ?? [], input.permissoes.map((permission) => ({
      modulo_id: permission.modulo_id,
      ativo: Boolean(permission.pode_visualizar || permission.pode_criar || permission.pode_editar || permission.pode_aprovar || permission.pode_excluir),
      pode_visualizar: Boolean(permission.pode_visualizar || permission.pode_criar || permission.pode_editar || permission.pode_aprovar || permission.pode_excluir),
    })))
  }

  const {
    error: updateError,
  } = await admin
    .from('usuarios_perfis')
    .update({
      ativo:
        input.ativo,

      perfil:
        perfilDestino,
    })
    .eq(
      'user_id',
      input.user_id
    )

  if (updateError) {
    throw new Error(
      `Erro ao atualizar usuário: ${updateError.message}`
    )
  }

  /*
    Admin geral recebe todos os módulos
    diretamente pelo layout do sistema.

    Portanto não existe motivo para
    editar a matriz granular dele.
  */
  if (
    usuarioAlvo.perfil !==
      'admin'
  ) {
    const {
      data: modulos,
      error: modulosError,
    } = await admin
      .from('modulos')
      .select('id')
      .eq('ativo', true)

    if (modulosError) {
      throw new Error(
        modulosError.message
      )
    }

    const enviados =
      new Map(
        input.permissoes.map(
          (permissao) => [
            permissao.modulo_id,
            permissao,
          ]
        )
      )

    const registros =
      (modulos ?? [])
        .map((modulo) => {
          const permissao =
            enviados.get(
              modulo.id
            )

          const podeCriar =
            Boolean(
              permissao?.pode_criar
            )

          const podeEditar =
            Boolean(
              permissao?.pode_editar
            )

          const podeAprovar =
            Boolean(
              permissao?.pode_aprovar
            )

          const podeExcluir =
            Boolean(
              permissao?.pode_excluir
            )

          /*
            Qualquer ação operacional
            implica capacidade de visualizar.
          */
          const podeVisualizar =
            Boolean(
              permissao?.pode_visualizar
            ) ||
            podeCriar ||
            podeEditar ||
            podeAprovar ||
            podeExcluir

          return {
            user_id:
              input.user_id,

            modulo_id:
              modulo.id,

            pode_visualizar:
              podeVisualizar,

            pode_criar:
              podeCriar,

            pode_editar:
              podeEditar,

            pode_aprovar:
              podeAprovar,

            pode_excluir:
              podeExcluir,

            ativo:
              podeVisualizar,
          }
        })

    if (
      registros.length > 0
    ) {
      const {
        error: permissaoError,
      } = await admin
        .from('usuario_modulos')
        .upsert(
          registros,
          {
            onConflict:
              'user_id,modulo_id',
          }
        )

      if (permissaoError) {
        throw new Error(
          `Erro ao salvar permissões: ${permissaoError.message}`
        )
      }
    }
  }

  revalidatePath(
    '/configuracoes'
  )

  revalidatePath(
    '/configuracoes/usuarios'
  )

  return {
    ok: true,
  }
}

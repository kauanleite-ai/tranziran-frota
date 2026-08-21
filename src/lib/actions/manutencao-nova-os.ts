'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  createAdminClient,
} from '@/lib/supabase/admin'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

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

import type {
  DadosNovaOS,
  ExecucaoOS,
  NovaOrdemServicoV2Input,
  ResponsavelOS,
  TipoOS,
} from '@/types/manutencao-os'


type UsuarioModuloRow = {
  user_id: string
}


type UsuarioPerfilRow = {
  user_id: string
  nome: string
  email: string | null
  perfil: string
  ativo: boolean
}


type ResultadoCriarOS = {
  id: string
  numero: number
}


export async function carregarDadosNovaOSV2():
Promise<DadosNovaOS> {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'criar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para criar Ordem de Serviço.'
    )
  }

  const supabase =
    await createClient()

  const [
    veiculosResult,
    gruposResult,
    defeitosResult,
    areasResult,
    origensResult,
  ] =
    await Promise.all([
      supabase
        .from(
          'veiculos'
        )
        .select(`
          id,
          placa,
          codigo_frota,
          fabricante,
          modelo
        `)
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
        ),

      supabase
        .from(
          'manutencao_grupos'
        )
        .select(`
          id,
          nome,
          descricao,
          ordem,
          ativo
        `)
        .eq(
          'ativo',
          true
        )
        .order(
          'ordem',
          {
            ascending:
              true,
          }
        )
        .order(
          'nome',
          {
            ascending:
              true,
          }
        ),

      supabase
        .from(
          'manutencao_defeitos'
        )
        .select(`
          id,
          grupo_id,
          nome,
          descricao,
          impeditivo,
          ativo
        `)
        .eq(
          'ativo',
          true
        )
        .order(
          'nome',
          {
            ascending:
              true,
          }
        ),

      supabase
        .from(
          'manutencao_areas'
        )
        .select(`
          id,
          nome,
          descricao,
          ativo
        `)
        .eq(
          'ativo',
          true
        )
        .order(
          'nome',
          {
            ascending:
              true,
          }
        ),

      supabase
        .from(
          'manutencao_origens_os'
        )
        .select(`
          id,
          codigo,
          nome,
          descricao,
          automatico,
          ativo
        `)
        .eq(
          'ativo',
          true
        )
        .order(
          'nome',
          {
            ascending:
              true,
          }
        ),
    ])

  const erro =
    veiculosResult.error ||
    gruposResult.error ||
    defeitosResult.error ||
    areasResult.error ||
    origensResult.error

  if (erro) {
    throw new Error(
      erro.message
    )
  }

  /*
    Responsaveis:
    buscamos somente usuarios ativos
    vinculados ao modulo Manutencao.
  */

  const admin =
    createAdminClient()

  const {
    data:
      permissoesData,
    error:
      permissoesError,
  } =
    await admin
      .from(
        'usuario_modulos'
      )
      .select(
        'user_id'
      )
      .eq(
        'modulo_id',
        acesso.modulo.id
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
    permissoesError
  ) {
    throw new Error(
      permissoesError.message
    )
  }

  const permissoes =
    (
      permissoesData ??
      []
    ) as
      UsuarioModuloRow[]

  const ids =
    [
      ...new Set(
        permissoes.map(
          (
            permissao
          ) =>
            permissao.user_id
        )
      ),
    ]

  let responsaveis:
    ResponsavelOS[] =
      []

  if (
    ids.length > 0
  ) {
    const {
      data:
        usuariosData,
      error:
        usuariosError,
    } =
      await admin
        .from(
          'usuarios_perfis'
        )
        .select(`
          user_id,
          nome,
          email,
          perfil,
          ativo
        `)
        .in(
          'user_id',
          ids
        )
        .eq(
          'ativo',
          true
        )
        .order(
          'nome',
          {
            ascending:
              true,
          }
        )

    if (
      usuariosError
    ) {
      throw new Error(
        usuariosError.message
      )
    }

    responsaveis =
      (
        (
          usuariosData ??
          []
        ) as
          UsuarioPerfilRow[]
      ).map(
        (
          usuario
        ) => ({
          user_id:
            usuario.user_id,

          nome:
            usuario.nome,

          email:
            usuario.email,

          perfil:
            usuario.perfil,
        })
      )
  }

  /*
    Admin nao precisa obrigatoriamente
    possuir linha em usuario_modulos.
    Incluimos o solicitante atual se ele
    ainda nao estiver na lista.
  */

  if (
    !responsaveis.some(
      (
        usuario
      ) =>
        usuario.user_id ===
        acesso.userId
    )
  ) {
    responsaveis.unshift({
      user_id:
        acesso.userId,

      nome:
        acesso.nome,

      email:
        null,

      perfil:
        acesso.perfil,
    })
  }

  return {
    solicitanteNome:
      acesso.nome,

    veiculos:
      (
        veiculosResult.data ??
        []
      ) as
        VeiculoResumoOS[],

    grupos:
      (
        gruposResult.data ??
        []
      ) as
        CatalogoGrupo[],

    defeitos:
      (
        defeitosResult.data ??
        []
      ) as
        CatalogoDefeito[],

    areas:
      (
        areasResult.data ??
        []
      ) as
        CatalogoArea[],

    origens:
      (
        origensResult.data ??
        []
      ) as
        CatalogoOrigemOS[],

    responsaveis,
  }
}


export async function criarOrdemServicoV2(
  input:
    NovaOrdemServicoV2Input
) {
  const acesso =
    await obterAcessoModulo(
      'manutencao_cavalos',
      'criar'
    )

  if (!acesso) {
    throw new Error(
      'Sem permissão para criar Ordem de Serviço.'
    )
  }


  if (
    !input.veiculo_id
  ) {
    throw new Error(
      'Selecione o veículo.'
    )
  }


  const tipos:
    TipoOS[] = [
      'corretiva',
      'preventiva',
      'inspecao',
      'campanha',
      'socorro',
    ]


  if (
    !tipos.includes(
      input.tipo_os
    )
  ) {
    throw new Error(
      'Tipo de OS inválido.'
    )
  }


  const execucoes:
    ExecucaoOS[] = [
      'interna',
      'externa',
    ]


  if (
    !execucoes.includes(
      input.execucao_tipo
    )
  ) {
    throw new Error(
      'Tipo de execução inválido.'
    )
  }


  if (
    input.execucao_tipo ===
      'externa' &&
    !input.prestador_externo
      ?.trim()
  ) {
    throw new Error(
      'Informe o prestador do serviço externo.'
    )
  }


  const prioridades:
    PrioridadeOS[] = [
      'baixa',
      'media',
      'alta',
      'critica',
    ]


  if (
    !prioridades.includes(
      input.prioridade
    )
  ) {
    throw new Error(
      'Prioridade inválida.'
    )
  }


  if (
    !input.origem_os_id
  ) {
    throw new Error(
      'Selecione a origem da OS.'
    )
  }


  if (
    input.itens.length <
    1
  ) {
    throw new Error(
      'Adicione pelo menos um item à OS.'
    )
  }


  if (
    input.itens.length >
    30
  ) {
    throw new Error(
      'Uma OS pode possuir no máximo 30 itens.'
    )
  }


  for (
    const [
      indice,
      item,
    ] of
      input.itens.entries()
  ) {
    if (
      !item.grupo_id ||
      !item.defeito_id
    ) {
      throw new Error(
        `Preencha sistema e defeito no item ${
          indice + 1
        }.`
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
      'criar_os_manutencao_v2',
      {
        p_veiculo_id:
          input.veiculo_id,

        p_tipo_os:
          input.tipo_os,

        p_execucao_tipo:
          input.execucao_tipo,

        p_origem_os_id:
          input.origem_os_id,

        p_area_id:
          input.area_id,

        p_prioridade:
          input.prioridade,

        p_km_abertura:
          input.km_abertura,

        p_prazo_em:
          input.prazo_em,

        p_retorno_previsto:
          input.retorno_previsto,

        p_responsavel_id:
          input.responsavel_id,

        p_prestador_externo:
          input.prestador_externo,

        p_bloqueia_veiculo:
          input.bloqueia_veiculo,

        p_itens:
          input.itens,
      }
    )


  if (error) {
    throw new Error(
      error.message
    )
  }


  const resultado =
    (
      Array.isArray(
        data
      )
        ? data[0]
        : data
    ) as
      | ResultadoCriarOS
      | null


  if (!resultado) {
    throw new Error(
      'A OS foi processada, mas o retorno do banco não foi encontrado.'
    )
  }


  revalidatePath(
    '/manutencao'
  )

  revalidatePath(
    '/manutencao/os'
  )


  return resultado
}
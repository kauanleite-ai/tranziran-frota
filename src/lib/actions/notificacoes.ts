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

import type {
  DadosNotificacoesAdmin,
  DestinatarioNotificacao,
  EmpresaNotificacao,
  EnvioNotificacaoResumo,
  ModuloNotificacao,
  SalvarDestinatarioNotificacaoInput,
  UnidadeNotificacao,
} from '@/types/notificacoes'


const MODULOS_NOTIFICAVEIS = [
  'frota',
  'manutencao_cavalos',
  'borracharia',
  'lavagem',
  'rastreamento',
  'manutencao_carretas',
]


async function exigirAdmin() {

  const supabase =
    await createClient()


  const {
    data: {
      user,
    },
  } =
    await supabase
      .auth
      .getUser()


  if (!user) {
    throw new Error(
      'Usuário não autenticado.'
    )
  }


  const admin =
    createAdminClient()


  const {
    data: perfil,
    error,
  } =
    await admin
      .from(
        'usuarios_perfis'
      )
      .select(`
        perfil,
        ativo
      `)
      .eq(
        'user_id',
        user.id
      )
      .maybeSingle()


  if (error) {
    throw new Error(
      error.message
    )
  }


  if (
    !perfil ||
    !perfil.ativo ||
    perfil.perfil !== 'admin'
  ) {
    throw new Error(
      'Apenas o administrador pode configurar notificações.'
    )
  }


  return {
    admin,
    user,
  }
}


export async function
carregarConfiguracaoNotificacoes():
Promise<DadosNotificacoesAdmin> {

  const {
    admin,
  } =
    await exigirAdmin()


  const [
    modulosResult,
    empresasResult,
    unidadesResult,
    destinatariosResult,
    enviosResult,
  ] =
    await Promise.all([

      admin
        .from('modulos')
        .select(`
          id,
          codigo,
          nome
        `)
        .eq(
          'ativo',
          true
        )
        .in(
          'codigo',
          MODULOS_NOTIFICAVEIS
        )
        .order(
          'ordem',
          {
            ascending:
              true,
          }
        ),

      admin
        .from('empresas')
        .select(`
          id,
          nome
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

      admin
        .from('unidades')
        .select(`
          id,
          empresa_id,
          nome,
          cidade,
          estado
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

      admin
        .from(
          'notificacao_destinatarios'
        )
        .select(`
          id,
          modulo_id,
          empresa_id,
          unidade_id,
          evento,
          nome,
          email,
          tipo,
          ativo,
          criado_em
        `)
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        ),

      admin
        .from(
          'notificacao_envios'
        )
        .select(`
          id,
          ordem_id,
          modulo_id,
          evento,
          assunto,
          destinatarios,
          cc,
          status,
          tentativas,
          message_id,
          erro,
          enviado_em,
          criado_em
        `)
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        )
        .limit(60),
    ])


  if (modulosResult.error) {
    throw new Error(
      modulosResult.error.message
    )
  }


  if (empresasResult.error) {
    throw new Error(
      empresasResult.error.message
    )
  }


  if (unidadesResult.error) {
    throw new Error(
      unidadesResult.error.message
    )
  }


  if (destinatariosResult.error) {
    throw new Error(
      destinatariosResult.error.message
    )
  }


  if (enviosResult.error) {
    throw new Error(
      enviosResult.error.message
    )
  }


  const modulos =
    (
      modulosResult.data ??
      []
    ) as ModuloNotificacao[]


  const empresas =
    (
      empresasResult.data ??
      []
    ) as EmpresaNotificacao[]


  const unidades =
    (
      unidadesResult.data ??
      []
    ) as UnidadeNotificacao[]


  const destinatarios =
    (
      destinatariosResult.data ??
      []
    ) as DestinatarioNotificacao[]


  const enviosBrutos =
    enviosResult.data ??
    []


  const ordemIds =
    [
      ...new Set(
        enviosBrutos
          .map(
            (envio) =>
              envio.ordem_id
          )
          .filter(Boolean)
      ),
    ]


  let ordens:
    Array<{
      id: string
      numero: number
      veiculo_id: string
    }> =
    []


  if (
    ordemIds.length >
    0
  ) {

    const {
      data,
      error,
    } =
      await admin
        .from(
          'ordens_trabalho'
        )
        .select(`
          id,
          numero,
          veiculo_id
        `)
        .in(
          'id',
          ordemIds
        )


    if (error) {
      throw new Error(
        error.message
      )
    }


    ordens =
      (
        data ?? []
      ) as Array<{
        id: string
        numero: number
        veiculo_id: string
      }>
  }


  const veiculoIds =
    [
      ...new Set(
        ordens
          .map(
            (ordem) =>
              ordem.veiculo_id
          )
          .filter(Boolean)
      ),
    ]


  let veiculos:
    Array<{
      id: string
      placa: string
    }> =
    []


  if (
    veiculoIds.length >
    0
  ) {

    const {
      data,
      error,
    } =
      await admin
        .from('veiculos')
        .select(`
          id,
          placa
        `)
        .in(
          'id',
          veiculoIds
        )


    if (error) {
      throw new Error(
        error.message
      )
    }


    veiculos =
      (
        data ?? []
      ) as Array<{
        id: string
        placa: string
      }>
  }


  const ordemMap =
    new Map(
      ordens.map(
        (ordem) => [
          ordem.id,
          ordem,
        ]
      )
    )


  const veiculoMap =
    new Map(
      veiculos.map(
        (veiculo) => [
          veiculo.id,
          veiculo,
        ]
      )
    )


  const moduloMap =
    new Map(
      modulos.map(
        (modulo) => [
          modulo.id,
          modulo,
        ]
      )
    )


  const envios:
    EnvioNotificacaoResumo[] =
    enviosBrutos.map(
      (envio) => {

        const ordem =
          ordemMap.get(
            envio.ordem_id
          )


        const veiculo =
          ordem
            ? veiculoMap.get(
                ordem.veiculo_id
              )
            : null


        const modulo =
          moduloMap.get(
            envio.modulo_id
          )


        return {
          id:
            envio.id,

          ordem_id:
            envio.ordem_id,

          ordem_numero:
            ordem?.numero ??
            null,

          placa:
            veiculo?.placa ??
            null,

          modulo_id:
            envio.modulo_id,

          modulo_nome:
            modulo?.nome ??
            'Módulo',

          evento:
            envio.evento,

          assunto:
            envio.assunto,

          destinatarios:
            envio.destinatarios ??
            [],

          cc:
            envio.cc ??
            [],

          status:
            envio.status,

          tentativas:
            envio.tentativas,

          message_id:
            envio.message_id,

          erro:
            envio.erro,

          enviado_em:
            envio.enviado_em,

          criado_em:
            envio.criado_em,
        } as EnvioNotificacaoResumo
      }
    )


  return {
    modulos,
    empresas,
    unidades,
    destinatarios,
    envios,
  }
}


function emailValido(
  email: string
) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    .test(email)
}


export async function
salvarDestinatarioNotificacao(
  input:
    SalvarDestinatarioNotificacaoInput
) {

  const {
    admin,
  } =
    await exigirAdmin()


  const email =
    input.email
      .trim()
      .toLowerCase()


  if (
    !email ||
    !emailValido(email)
  ) {
    throw new Error(
      'Informe um e-mail válido.'
    )
  }


  if (
    !input.modulo_id
  ) {
    throw new Error(
      'Informe o módulo de destino.'
    )
  }


  if (
    !input.evento
  ) {
    throw new Error(
      'Informe o evento da notificação.'
    )
  }


  const {
    data: modulo,
    error: erroModulo,
  } =
    await admin
      .from('modulos')
      .select(`
        id,
        codigo,
        ativo
      `)
      .eq(
        'id',
        input.modulo_id
      )
      .maybeSingle()


  if (
    erroModulo ||
    !modulo ||
    !modulo.ativo ||
    !MODULOS_NOTIFICAVEIS
      .includes(
        modulo.codigo
      )
  ) {
    throw new Error(
      'Módulo inválido para notificações.'
    )
  }


  let empresaId =
    input.empresa_id ||
    null


  const unidadeId =
    input.unidade_id ||
    null


  if (unidadeId) {

    const {
      data: unidade,
      error: erroUnidade,
    } =
      await admin
        .from('unidades')
        .select(`
          id,
          empresa_id,
          ativo
        `)
        .eq(
          'id',
          unidadeId
        )
        .maybeSingle()


    if (
      erroUnidade ||
      !unidade ||
      !unidade.ativo
    ) {
      throw new Error(
        'Unidade inválida.'
      )
    }


    if (
      empresaId &&
      unidade.empresa_id !==
        empresaId
    ) {
      throw new Error(
        'A unidade não pertence à empresa selecionada.'
      )
    }


    empresaId =
      unidade.empresa_id
  }


  if (empresaId) {

    const {
      data: empresa,
      error: erroEmpresa,
    } =
      await admin
        .from('empresas')
        .select(`
          id,
          ativo
        `)
        .eq(
          'id',
          empresaId
        )
        .maybeSingle()


    if (
      erroEmpresa ||
      !empresa ||
      !empresa.ativo
    ) {
      throw new Error(
        'Empresa inválida.'
      )
    }
  }


  const payload = {
    modulo_id:
      input.modulo_id,

    empresa_id:
      empresaId,

    unidade_id:
      unidadeId,

    evento:
      input.evento,

    nome:
      input.nome
        ?.trim() ||
      null,

    email,

    tipo:
      input.tipo,

    ativo:
      input.ativo,
  }


  let error:
    {
      code?: string
      message: string
    } |
    null =
    null


  if (input.id) {

    const resultado =
      await admin
        .from(
          'notificacao_destinatarios'
        )
        .update(
          payload
        )
        .eq(
          'id',
          input.id
        )


    error =
      resultado.error

  } else {

    const resultado =
      await admin
        .from(
          'notificacao_destinatarios'
        )
        .insert(
          payload
        )


    error =
      resultado.error
  }


  if (error) {

    if (
      error.code ===
      '23505'
    ) {
      throw new Error(
        'Este e-mail já está cadastrado para o mesmo módulo, evento e operação.'
      )
    }


    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/configuracoes/notificacoes'
  )


  return {
    ok: true,
  }
}


export async function
alterarStatusDestinatarioNotificacao(
  id: string,
  ativo: boolean
) {

  const {
    admin,
  } =
    await exigirAdmin()


  const {
    error,
  } =
    await admin
      .from(
        'notificacao_destinatarios'
      )
      .update({
        ativo,
      })
      .eq(
        'id',
        id
      )


  if (error) {
    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/configuracoes/notificacoes'
  )


  return {
    ok: true,
  }
}


export async function
excluirDestinatarioNotificacao(
  id: string
) {

  const {
    admin,
  } =
    await exigirAdmin()


  const {
    error,
  } =
    await admin
      .from(
        'notificacao_destinatarios'
      )
      .delete()
      .eq(
        'id',
        id
      )


  if (error) {
    throw new Error(
      error.message
    )
  }


  revalidatePath(
    '/configuracoes/notificacoes'
  )


  return {
    ok: true,
  }
}
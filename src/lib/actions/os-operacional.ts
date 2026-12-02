'use server'

import {
  revalidatePath,
} from 'next/cache'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'

import type {
  HistoricoOSDetalhe,
  ItemOSDetalhe,
  OSDetalhe,
  PrioridadeOSDetalhe,
  StatusOSDetalhe,
} from '@/types/os-operacional'


type OrdemRow = {
  id: string
  numero: number
  veiculo_id: string
  modulo_id: string
  setor_id: string
  checklist_id: string | null
  origem_tipo: string
  titulo: string
  descricao: string | null
  prioridade: PrioridadeOSDetalhe
  status: StatusOSDetalhe
  bloqueia_veiculo: boolean
  km_abertura: number | null
  prazo_em: string | null
  responsavel_id: string | null
  data_inicio: string | null
  data_conclusao: string | null
  observacao_final: string | null
  resolvida_em: string | null
  resolucao_evidencia_path: string | null
  criado_em: string
  atualizado_em: string
}


type ModuloRow = {
  id: string
  codigo: string
  nome: string
}


type VeiculoRow = {
  id: string
  placa: string
  codigo_frota: string | null
  fabricante: string | null
  modelo: string | null
}


type ItemRow = {
  id: string
  grupo_id: string
  defeito_id: string | null
  observacao_abertura: string | null
  diagnostico: string | null
  solucao: string | null
  metadata: Record<string, unknown>
  ordem: number
}


type GrupoRow = {
  id: string
  nome: string
}


type DefeitoRow = {
  id: string
  nome: string
}


export async function
carregarDetalheOS(
  ordemId: string
):
Promise<OSDetalhe | null> {

  if (!ordemId) {
    return null
  }


  const supabase =
    await createClient()


  const {
    data: ordemData,
    error: ordemError,
  } =
    await supabase
      .from('ordens_trabalho')
      .select(`
        id,
        numero,
        veiculo_id,
        modulo_id,
        setor_id,
        checklist_id,
        origem_tipo,
        titulo,
        descricao,
        prioridade,
        status,
        bloqueia_veiculo,
        km_abertura,
        prazo_em,
        responsavel_id,
        data_inicio,
        data_conclusao,
        observacao_final,
        resolvida_em,
        resolucao_evidencia_path,
        criado_em,
        atualizado_em
      `)
      .eq(
        'id',
        ordemId
      )
      .maybeSingle()


  if (ordemError) {

    throw new Error(
      ordemError.message
    )
  }


  if (!ordemData) {
    return null
  }


  const ordem =
    ordemData as
      unknown as OrdemRow


  const {
    data: moduloData,
    error: moduloError,
  } =
    await supabase
      .from('modulos')
      .select(`
        id,
        codigo,
        nome
      `)
      .eq(
        'id',
        ordem.modulo_id
      )
      .maybeSingle()


  if (
    moduloError ||
    !moduloData
  ) {

    return null
  }


  const modulo =
    moduloData as
      unknown as ModuloRow


  // A consulta da OS já foi limitada pela RLS, incluindo acesso transversal.
  const [acessoEditar, perfilResult, setorResult] = await Promise.all([
    obterAcessoModulo(modulo.codigo, 'editar'),
    supabase.rpc('get_user_perfil'),
    supabase.rpc('usuario_tem_setor_operacional_os', { p_setor_id: ordem.setor_id }),
  ])


  const [
    veiculoResult,
    itensResult,
    historicoResult,
  ] =
    await Promise.all([

      supabase
        .from('veiculos')
        .select(`
          id,
          placa,
          codigo_frota,
          fabricante,
          modelo
        `)
        .eq(
          'id',
          ordem.veiculo_id
        )
        .maybeSingle(),


      supabase
        .from(
          'ordem_servico_itens'
        )
        .select(`
          id,
          grupo_id,
          defeito_id,
          observacao_abertura,
          diagnostico,
          solucao,
          metadata,
          ordem
        `)
        .eq(
          'ordem_id',
          ordem.id
        )
        .order(
          'ordem',
          {
            ascending:
              true,
          }
        ),


      supabase
        .from(
          'ordem_trabalho_historico'
        )
        .select(`
          id,
          status_anterior,
          status_novo,
          observacao,
          usuario_id,
          metadata,
          criado_em
        `)
        .eq(
          'ordem_id',
          ordem.id
        )
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        ),
    ])


  if (veiculoResult.error) {

    throw new Error(
      veiculoResult.error.message
    )
  }


  if (itensResult.error) {

    throw new Error(
      itensResult.error.message
    )
  }


  if (historicoResult.error) {

    throw new Error(
      historicoResult.error.message
    )
  }


  const itensBase =
    (
      itensResult.data ??
      []
    ) as unknown as
      ItemRow[]


  const grupoIds =
    Array.from(
      new Set(
        itensBase.map(
          (item) =>
            item.grupo_id
        )
      )
    )


  const defeitoIds =
    Array.from(
      new Set(
        itensBase
          .map(
            (item) =>
              item.defeito_id
          )
          .filter(
            (
              id
            ): id is string =>
              Boolean(id)
          )
      )
    )


  let grupos:
    GrupoRow[] =
    []


  let defeitos:
    DefeitoRow[] =
    []


  if (grupoIds.length > 0) {

    const {
      data,
    } =
      await supabase
        .from(
          'manutencao_grupos'
        )
        .select(`
          id,
          nome
        `)
        .in(
          'id',
          grupoIds
        )


    grupos =
      (
        data ??
        []
      ) as unknown as
        GrupoRow[]
  }


  if (defeitoIds.length > 0) {

    const {
      data,
    } =
      await supabase
        .from(
          'manutencao_defeitos'
        )
        .select(`
          id,
          nome
        `)
        .in(
          'id',
          defeitoIds
        )


    defeitos =
      (
        data ??
        []
      ) as unknown as
        DefeitoRow[]
  }


  const grupoMap =
    new Map(
      grupos.map(
        (grupo) => [
          grupo.id,
          grupo.nome,
        ]
      )
    )


  const defeitoMap =
    new Map(
      defeitos.map(
        (defeito) => [
          defeito.id,
          defeito.nome,
        ]
      )
    )


  const itens:
    ItemOSDetalhe[] =
    itensBase.map(
      (item) => ({

        id:
          item.id,

        grupo:
          grupoMap.get(
            item.grupo_id
          ) ??
          'Problema operacional',

        defeito:
          item.defeito_id
            ? (
                defeitoMap.get(
                  item.defeito_id
                ) ??
                'Não conformidade'
              )
            : null,

        observacao_abertura:
          item.observacao_abertura,

        diagnostico:
          item.diagnostico,

        solucao:
          item.solucao,

        metadata:
          item.metadata ??
          {},
      })
    )


  const historico =
    (
      historicoResult.data ??
      []
    ) as unknown as
      HistoricoOSDetalhe[]
  const evidencia = ordem.resolucao_evidencia_path
    ? await supabase.storage.from('os-evidencias').createSignedUrl(ordem.resolucao_evidencia_path, 600)
    : null


  return {

    ordem: {
      id:
        ordem.id,

      numero:
        ordem.numero,

      checklist_id:
        ordem.checklist_id,

      origem_tipo:
        ordem.origem_tipo,

      titulo:
        ordem.titulo,

      descricao:
        ordem.descricao,

      prioridade:
        ordem.prioridade,

      status:
        ordem.status === 'aguardando_validacao' && ordem.resolvida_em ? 'resolvida' : ordem.status,

      bloqueia_veiculo:
        ordem.bloqueia_veiculo,

      km_abertura:
        ordem.km_abertura,

      prazo_em:
        ordem.prazo_em,

      responsavel_id:
        ordem.responsavel_id,

      data_inicio:
        ordem.data_inicio,

      data_conclusao:
        ordem.data_conclusao,

      observacao_final:
        ordem.observacao_final,
      evidencia_url: evidencia?.data?.signedUrl ?? null,

      criado_em:
        ordem.criado_em,

      atualizado_em:
        ordem.atualizado_em,
    },


    modulo,


    veiculo:
      veiculoResult.data
        ? (
            veiculoResult.data as
              unknown as
              VeiculoRow
          )
        : null,


    itens,


    historico,


    podeEditar:
      Boolean(acessoEditar && (perfilResult.data === 'admin' || setorResult.data === true)),
  }
}


export async function
registrarTratativaOS(
  input: {
    ordemId: string
    status: StatusOSDetalhe
    tratativa: string
    solucao: string
    evidenciaPath?: string
  }
) {

  const tratativa =
    input.tratativa.trim()

  const solucao =
    input.solucao.trim()


  if (tratativa.length < 3) {

    throw new Error(
      'Informe a tratativa realizada.'
    )
  }


  if (
    input.status ===
      'resolvida' &&
    (solucao.length < 3 || !input.evidenciaPath)
  ) {

    throw new Error(
      'Informe a solução e a evidência antes de resolver a OS.'
    )
  }


  const supabase =
    await createClient()


  const {
    error,
  } =
    await supabase.rpc(
      'registrar_tratativa_os',
      {
        p_ordem_id:
          input.ordemId,

        p_status:
          input.status,

        p_tratativa:
          tratativa,

        p_solucao:
          solucao ||
          null,
        p_evidencia_path: input.evidenciaPath ?? null,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidatePath(
    `/os/${input.ordemId}`
  )

  revalidatePath(
    '/manutencao'
  )

  revalidatePath(
    '/manutencao/os'
  )

  revalidatePath(
    '/rastreamento'
  )

  revalidatePath(
    '/rastreamento/os'
  )

  revalidatePath(
    '/borracharia'
  )

  revalidatePath(
    '/borracharia/os'
  )
  revalidatePath('/manutencao-leves/os')

  revalidatePath(
    '/lavagem'
  )

  revalidatePath(
    '/lavagem/os'
  )

  revalidatePath(
    '/manutencao-carretas'
  )

  revalidatePath(
    '/manutencao-carretas/os'
  )

  revalidatePath(
    '/frota/os'
  )

  revalidatePath(
    '/registro-vida'
  )


  return {
    ok:
      true,
  }
}

export async function
registrarAcompanhamentoFrotaOS(
  input: {
    ordemId: string
    observacao: string
  }
) {

  const observacao =
    input.observacao.trim()


  if (observacao.length < 3) {

    throw new Error(
      'Informe o acompanhamento realizado.'
    )
  }


  const supabase =
    await createClient()


  const {
    error,
  } =
    await supabase.rpc(
      'registrar_acompanhamento_frota_os',
      {
        p_ordem_id:
          input.ordemId,

        p_observacao:
          observacao,
      }
    )


  if (error) {

    throw new Error(
      error.message
    )
  }


  revalidatePath(
    `/os/${input.ordemId}`
  )

  revalidatePath(
    '/frota/os'
  )

  revalidatePath(
    '/registro-vida'
  )


  return {
    ok:
      true,
  }
}

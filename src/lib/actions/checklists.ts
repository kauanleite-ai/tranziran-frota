'use server'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import { notificarOrdensCriadasDoChecklist } from '@/lib/email/os'
import {
  sha256Hex,
  submissionFingerprintSource,
} from '@/lib/offline/fingerprint'
import { assertPerfilChecklistAutorizado } from '@/lib/actions/checklist-profile-access'
import { synchronizeVehicleDriverLink } from '@/lib/checklist-driver-link'
import { publicChecklistFinalizationError } from '@/lib/checklist-finalization-result'
import { dividirIdsVeiculos } from '@/lib/dividir-ids-veiculos'
import { isFreshReading } from '@/lib/telemetria/questar-odometro'

// ============================================================
// TIPOS
// ============================================================

export type RespostaItemInput = {
  item_id: string

  resposta:
    'ok' |
    'nao_tem' |
    'nao_ok' |
    'nao_aplica' |
    null

  observacao?: string

  defeito_ids?: string[]

  defeitos_contexto?: Record<
    string,
    Record<
      string,
      string | number | boolean | null
    >
  >

  pneus?: Array<{
    lado: string

    eixo:
      number | null

    posicao:
      string

    defeito_ids:
      string[]
  }>

  fotos?: {
    storage_path: string
    nome_original: string
    tamanho_bytes: number
    mime_type: string
  }[]
}

export type PendenciaAtivaChecklist = {

  ordem_id:
    string

  ordem_numero:
    number

  modulo_id:
    string |
    null

  modulo_codigo:
    string |
    null

  modulo_nome:
    string |
    null

  item_id:
    string

  item_nome:
    string

  defeito_id:
    string

  defeito_nome:
    string

  status_ordem:
    string

  bloqueia_veiculo:
    boolean

  contexto_chave:
    unknown

  criado_em:
    string
}


export type PendenciaValidacaoInput = {

  ordem_id:
    string

  item_id:
    string

  defeito_id:
    string

  contexto_chave:
    unknown

  observacao?:
    string
}

export type FotoBaseChecklistInput = {
  slot_id: string
  storage_path: string
  nome_original: string
  tamanho_bytes: number
  mime_type: string
}


export type FinalizarChecklistInput = {
  checklist_id?: string
  veiculo_id: string
  motorista_id?: string
  template_version_id: string

  checklist_perfil_id?: string
  contexto_id?: string

  tipo:
    | 'inicial'
    | 'periodico'
    | 'operacional'

    // Compatibilidade temporária com telas legadas.
    | 'base'
    | 'saida'
    | 'retorno'

  km?: number
  /** Metadados opcionais do novo fluxo mobile, validados no servidor. */
  km_origem?: 'questar' | 'manual' | 'nao_aplica'
  km_leitura_id?: string
  km_justificativa?: string
  observacoes_gerais?: string
  avarias_visuais?:
    import(
      '@/lib/checklist-avarias'
    ).AvariasVisuaisPayload
  respostas: RespostaItemInput[]


  fotos_base?:
    FotoBaseChecklistInput[]
  pendencias_validacao?:
    PendenciaValidacaoInput[]

  latitude?: number
  longitude?: number

  offline?: {
    operation_id: string
    payload_hash: string
    snapshot_version: string
    snapshot_at: string
    km_baseline: number | null
    started_at: string
    finalized_at: string
  }
}

// ============================================================
// INICIAR CHECKLIST — busca veículo + template aplicável
// ============================================================

export async function dadosParaIniciarChecklist(
  veiculoId: string,
  natureza?: 'inicial' | 'periodico' | 'operacional',
  contextoId?: string
) {
  const supabase = await createClient()

  // ==========================================================
  // VEICULO
  // ==========================================================

  const {
    data: veiculo,
    error: errVeiculo,
  } = await supabase
    .from('veiculos')
    .select(`
      id,
      placa,
      tipo,
      km_atual,
      checklist_base_concluido,
      empresa_id,
      bloqueado_checklist,
      status_operacional,
      bloqueio_motivo,
      ocorrencia_bloqueante_id,
      checklist_perfil_id
    `)
    .eq('id', veiculoId)
    .single()

  if (errVeiculo) {
    throw new Error(errVeiculo.message)
  }

  /*
   * Bloqueio operacional NÃO bloqueia inspeção.
   *
   * O veículo pode estar:
   *
   * bloqueado,
   * em oficina,
   * aguardando validação,
   * com OS aberta,
   *
   * e ainda assim ser novamente inspecionado.
   */


  // ==========================================================
  // PERFIL EXPLICITO
  // ==========================================================

  if (!veiculo.checklist_perfil_id) {
    throw new Error(
      `O veículo ${veiculo.placa} ainda não possui perfil de checklist configurado.`
    )
  }


  await assertPerfilChecklistAutorizado(veiculo.checklist_perfil_id)

  const {
    data: perfil,
    error: errPerfil,
  } = await supabase
    .from('checklist_perfis')
    .select(`
      id,
      codigo,
      nome,
      template_id,
      controlador_modulo_id,
      layout_mobile,
      intervalo_dias,
      exige_inicial,
      permite_operacional
    `)
    .eq(
      'id',
      veiculo.checklist_perfil_id
    )
    .eq('ativo', true)
    .single()


  if (errPerfil) {
    throw new Error(
      `Erro ao carregar perfil do checklist: ${errPerfil.message}`
    )
  }


  if (!perfil.template_id) {
    throw new Error(
      `O perfil "${perfil.nome}" ainda não possui template configurado.`
    )
  }


  // ==========================================================
  // TEMPLATE DO PERFIL
  // ==========================================================

  const {
    data: template,
    error: errTemplate,
  } = await supabase
    .from('checklist_templates')
    .select(`
      id,
      nome,
      versao_atual_id,
      ativo
    `)
    .eq(
      'id',
      perfil.template_id
    )
    .eq('ativo', true)
    .single()


  if (errTemplate) {
    throw new Error(
      `Erro ao carregar template do perfil: ${errTemplate.message}`
    )
  }


  if (!template.versao_atual_id) {
    throw new Error(
      `O template "${template.nome}" ainda não possui versão publicada.`
    )
  }


  const {
    data: versao,
    error: errVersao,
  } = await supabase
    .from('checklist_template_versions')
    .select(`
      id,
      template_id,
      versao,
      publicado
    `)
    .eq(
      'id',
      template.versao_atual_id
    )
    .single()


  if (errVersao) {
    throw new Error(
      `Erro ao carregar versão do template: ${errVersao.message}`
    )
  }


  if (!versao.publicado) {
    throw new Error(
      `A versão atual do template "${template.nome}" não está publicada.`
    )
  }


  if (
    versao.template_id !==
    perfil.template_id
  ) {
    throw new Error(
      'A versão publicada não pertence ao template configurado para o perfil.'
    )
  }


  // ==========================================================
  // NATUREZA + CONTEXTO
  // ==========================================================

  const {
    data: regrasContexto,
    error: errRegrasContexto,
  } = await supabase
    .from('checklist_perfil_contextos')
    .select(`
      contexto_id,
      natureza,
      padrao
    `)
    .eq(
      'perfil_id',
      perfil.id
    )
    .eq('ativo', true)


  if (errRegrasContexto) {
    throw new Error(
      `Erro ao carregar contextos do perfil: ${errRegrasContexto.message}`
    )
  }


  const contextoIds = [
    ...new Set(
      (regrasContexto ?? []).map(
        (regra) =>
          regra.contexto_id
      )
    ),
  ]


  const {
    data: contextos,
    error: errContextos,
  } =
    contextoIds.length > 0
      ? await supabase
          .from('checklist_contextos')
          .select(`
            id,
            codigo,
            nome,
            descricao
          `)
          .in(
            'id',
            contextoIds
          )
          .eq('ativo', true)
      : {
          data: [],
          error: null,
        }


  if (errContextos) {
    throw new Error(
      `Erro ao carregar contextos: ${errContextos.message}`
    )
  }


  const contextoMap =
    new Map(
      (contextos ?? []).map(
        (contexto) => [
          contexto.id,
          contexto,
        ]
      )
    )


  const opcoesContexto =
    (regrasContexto ?? [])
      .map(
        (regra) => {

          const contexto =
            contextoMap.get(
              regra.contexto_id
            )

          if (!contexto) {
            return null
          }

          return {
            contexto_id:
              contexto.id,

            contexto_codigo:
              contexto.codigo,

            contexto_nome:
              contexto.nome,

            contexto_descricao:
              contexto.descricao,

            natureza:
              regra.natureza as
                | 'inicial'
                | 'periodico'
                | 'operacional',

            padrao:
              Boolean(
                regra.padrao
              ),
          }
        }
      )
      .filter(
        (
          item
        ): item is NonNullable<
          typeof item
        > =>
          item !== null
      )


  if (opcoesContexto.length === 0) {
    throw new Error(
      `O perfil "${perfil.nome}" não possui contextos de inspeção configurados.`
    )
  }


  const naturezaPadrao =
    !veiculo.checklist_base_concluido &&
    perfil.exige_inicial
      ? 'inicial'
      : (
          opcoesContexto.find(
            (opcao) =>
              opcao.padrao
          )?.natureza ??
          'periodico'
        )


  const naturezaEscolhida =
    natureza ??
    naturezaPadrao


  const contextosDaNatureza =
    opcoesContexto.filter(
      (opcao) =>
        opcao.natureza ===
        naturezaEscolhida
    )


  if (contextosDaNatureza.length === 0) {
    throw new Error(
      `O perfil "${perfil.nome}" não permite checklist ${naturezaEscolhida}.`
    )
  }


  const contextoEscolhido =
    contextoId
      ? contextosDaNatureza.find(
          (opcao) =>
            opcao.contexto_id ===
            contextoId
        )
      : (
          contextosDaNatureza.find(
            (opcao) =>
              opcao.padrao
          ) ??
          contextosDaNatureza[0]
        )


  if (!contextoEscolhido) {
    throw new Error(
      'O contexto selecionado não pertence à natureza de inspeção escolhida.'
    )
  }


  // ==========================================================
  // CATEGORIAS DO TEMPLATE EXPLICITO
  //
  // Perfil passou a ser a fonte da verdade.
  // Não usamos mais aplica_cavalo / aplica_carro_passeio
  // como mecanismo principal de escolha de checklist.
  // ==========================================================

  const {
    data: categorias,
    error: errCategorias,
  } = await supabase
    .from('checklist_categorias')
    .select(`
      id,
      nome,
      descricao,
      ordem,
      checklist_items(
        id,
        nome,
        descricao,
        tipo_resposta,
        exige_foto,
        exige_obs_se_nao_ok,
        item_critico,
        tipo_detalhamento,
        ordem,
        ativo,
        aplica_cavalo,
        aplica_carreta,
        aplica_bau,
        aplica_truck,
        aplica_carro_passeio,
        aplica_guindaste
      )
    `)
    .eq(
      'template_version_id',
      template.versao_atual_id
    )
    .eq('ativo', true)
    .order(
      'ordem',
      {
        ascending: true,
      }
    )


  if (errCategorias) {
    throw new Error(
      errCategorias.message
    )
  }


  const categoriasMetadados =
    new Set([
      'dados gerais',
    ])


  const itensMetadados =
    new Set([
      'data do checklist',
      'hora do checklist',
      'placa / identificação do veículo',
      'placa / identificacao do veiculo',
      'km / horímetro',
      'km / horimetro',
      'motorista / operador',
      'matrícula',
      'matricula',
      'tipo de movimentação: saída ou retorno',
      'tipo de movimentacao: saida ou retorno',
    ])


  const normalizarNome =
    (
      valor:
        string
    ) =>
      valor
        .normalize('NFD')
        .replace(
          /[\u0300-\u036f]/g,
          ''
        )
        .trim()
        .toLowerCase()


  const categoriasFiltradas =
    (categorias ?? [])
      .filter(
        (categoria) =>
          !categoriasMetadados.has(
            normalizarNome(
              categoria.nome
            )
          )
      )
      .map(
        (categoria) => ({

          ...categoria,

          checklist_items:
            (
              categoria
                .checklist_items ??
              []
            )
              .filter(
                (item) => {

                  const nome =
                    normalizarNome(
                      item.nome
                    )

                  return (
                    item.ativo &&
                    !itensMetadados.has(
                      nome
                    )
                  )
                }
              )
              .sort(
                (a, b) =>
                  a.ordem -
                  b.ordem
              ),
        })
      )
      .filter(
        (categoria) =>
          categoria
            .checklist_items
            .length >
          0
      )


  const totalItens =
    categoriasFiltradas.reduce(
      (
        total,
        categoria
      ) =>
        total +
        categoria
          .checklist_items
          .length,
      0
    )


  if (totalItens === 0) {
    throw new Error(
      `O template "${template.nome}" não possui itens operacionais.`
    )
  }


  // ==========================================================
  // MATRIZ DE DEFEITOS
  // ==========================================================

  const itemIds = [
    ...new Set(
      categoriasFiltradas.flatMap(
        (categoria) =>
          categoria.checklist_items.map(
            (item) =>
              item.id
          )
      )
    ),
  ]


  // ==========================================================
  // P5.6-D5-A
  // POLITICA DE FOTO POR NATUREZA
  // ==========================================================

  type PoliticaFotoItemRow = {
    item_id: string
    exige_inicial: boolean
    exige_periodico: boolean
    exige_operacional: boolean
    exige_se_nao_ok: boolean
  }


  let politicasFotoItens:
    PoliticaFotoItemRow[] =
      []


  if (
    itemIds.length >
      0
  ) {

    const {
      data:
        politicasFotoData,

      error:
        politicasFotoError,
    } =
      await supabase
        .from(
          'checklist_item_foto_politicas'
        )
        .select(`
          item_id,
          exige_inicial,
          exige_periodico,
          exige_operacional,
          exige_se_nao_ok
        `)
        .in(
          'item_id',
          itemIds
        )


    if (politicasFotoError) {

      throw new Error(
        `Erro ao carregar políticas de foto: ${politicasFotoError.message}`
      )
    }


    politicasFotoItens =
      (
        politicasFotoData ??
        []
      ) as
        PoliticaFotoItemRow[]
  }


  const politicaFotoMap =
    new Map<
      string,
      PoliticaFotoItemRow
    >(
      politicasFotoItens.map(
        (
          politica
        ) => [
          politica.item_id,
          politica,
        ]
      )
    )


  type RelacaoDefeitoRow = {
    item_id: string
    defeito_id: string
    padrao: boolean
    ordem: number
  }


  type DefeitoRow = {
    id: string
    nome: string
    impeditivo: boolean
    grupo_id: string
  }


  type GrupoRow = {
    id: string
    nome: string
  }


  let relacoes:
    RelacaoDefeitoRow[] =
      []

  let defeitos:
    DefeitoRow[] =
      []

  let grupos:
    GrupoRow[] =
      []


  if (itemIds.length > 0) {

    const {
      data: relacoesData,
      error: relacoesError,
    } = await supabase
      .from(
        'checklist_item_defeitos'
      )
      .select(`
        item_id,
        defeito_id,
        padrao,
        ordem
      `)
      .in(
        'item_id',
        itemIds
      )
      .eq(
        'ativo',
        true
      )
      .order(
        'ordem',
        {
          ascending: true,
        }
      )


    if (relacoesError) {
      throw new Error(
        `Erro ao carregar matriz de defeitos: ${relacoesError.message}`
      )
    }


    relacoes =
      (
        relacoesData ??
        []
      ) as
        RelacaoDefeitoRow[]


    const defeitoIds = [
      ...new Set(
        relacoes.map(
          (relacao) =>
            relacao.defeito_id
        )
      ),
    ]


    if (defeitoIds.length > 0) {

      const {
        data: defeitosData,
        error: defeitosError,
      } = await supabase
        .from(
          'manutencao_defeitos'
        )
        .select(`
          id,
          nome,
          impeditivo,
          grupo_id
        `)
        .in(
          'id',
          defeitoIds
        )
        .eq(
          'ativo',
          true
        )


      if (defeitosError) {
        throw new Error(
          `Erro ao carregar defeitos: ${defeitosError.message}`
        )
      }


      defeitos =
        (
          defeitosData ??
          []
        ) as
          DefeitoRow[]


      const grupoIds = [
        ...new Set(
          defeitos.map(
            (defeito) =>
              defeito.grupo_id
          )
        ),
      ]


      if (grupoIds.length > 0) {

        const {
          data: gruposData,
          error: gruposError,
        } = await supabase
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
          .eq(
            'ativo',
            true
          )


        if (gruposError) {
          throw new Error(
            `Erro ao carregar grupos de manutenção: ${gruposError.message}`
          )
        }


        grupos =
          (
            gruposData ??
            []
          ) as
            GrupoRow[]
      }
    }
  }


  const defeitoMap =
    new Map(
      defeitos.map(
        (defeito) => [
          defeito.id,
          defeito,
        ]
      )
    )


  const grupoMap =
    new Map(
      grupos.map(
        (grupo) => [
          grupo.id,
          grupo,
        ]
      )
    )


  const relacoesPorItem =
    new Map<
      string,
      RelacaoDefeitoRow[]
    >()


  for (
    const relacao
    of relacoes
  ) {

    const atuais =
      relacoesPorItem.get(
        relacao.item_id
      ) ??
      []

    atuais.push(
      relacao
    )

    relacoesPorItem.set(
      relacao.item_id,
      atuais
    )
  }


  const categoriasComDefeitos =
    categoriasFiltradas.map(
      (categoria) => ({

        ...categoria,

        checklist_items:
          categoria.checklist_items.map(
            (item) => {

              const opcoes =
                (
                  relacoesPorItem.get(
                    item.id
                  ) ??
                  []
                )
                  .map(
                    (relacao) => {

                      const defeito =
                        defeitoMap.get(
                          relacao.defeito_id
                        )

                      if (!defeito) {
                        return null
                      }


                      const grupo =
                        grupoMap.get(
                          defeito.grupo_id
                        )

                      if (!grupo) {
                        return null
                      }


                      return {

                        id:
                          defeito.id,

                        nome:
                          defeito.nome,

                        grupo_id:
                          grupo.id,

                        grupo_nome:
                          grupo.nome,

                        impeditivo:
                          defeito.impeditivo,

                        padrao:
                          relacao.padrao,

                        ordem:
                          relacao.ordem,
                      }
                    }
                  )
                  .filter(
                    (
                      valor
                    ): valor is NonNullable<
                      typeof valor
                    > =>
                      valor !==
                      null
                  )


              const politicaFoto =
                politicaFotoMap.get(
                  item.id
                )


              const exigeFotoNaNatureza =
                naturezaEscolhida ===
                  'inicial'
                  ? Boolean(
                      politicaFoto
                        ?.exige_inicial
                    )
                  : naturezaEscolhida ===
                      'periodico'
                    ? Boolean(
                        politicaFoto
                          ?.exige_periodico
                      )
                    : Boolean(
                        politicaFoto
                          ?.exige_operacional
                      )


              return {

                ...item,

                foto_politica: {
                  exige_na_natureza:
                    exigeFotoNaNatureza,

                  exige_se_nao_ok:
                    politicaFoto
                      ?.exige_se_nao_ok ??
                    true,
                },

                defeitos_possiveis:
                  opcoes,
              }
            }
          ),
      })
    )


  // ==========================================================
  // ==========================================================
  // P5.6-D5-B
  // CENTRAL DE DOCUMENTOS
  // ==========================================================

  const {
    data:
      documentosCentralData,

    error:
      documentosCentralError,
  } =
    itemIds.length >
      0
      ? await supabase.rpc(
          'carregar_documentos_checklist',
          {
            p_veiculo_id:
              veiculoId,

            p_motorista_id:
              null,

            p_item_ids:
              itemIds,
          }
        )
      : {
          data: [],
          error: null,
        }


  if (
    documentosCentralError
  ) {
    throw new Error(
      `Erro ao consultar Central de Documentos: ${documentosCentralError.message}`
    )
  }


  const documentosCentral =
    (
      documentosCentralData ??
      []
    ) as unknown as Array<
      import(
        '@/types/checklist-documentos'
      ).DocumentoChecklistCentral
    >


  const documentoCentralMap =
    new Map(
      documentosCentral.map(
        (
          documento
        ) => [
          documento.item_id,
          documento,
        ]
      )
    )


  const categoriasComDocumentos =
    categoriasComDefeitos.map(
      (
        categoria
      ) => ({
        ...categoria,

        checklist_items:
          categoria
            .checklist_items
            .map(
              (
                item
              ) => ({
                ...item,

                documento_central:
                  documentoCentralMap.get(
                    item.id
                  ) ??
                  null,
              })
            ),
      })
    )
  // PENDENCIAS ATIVAS
  // ==========================================================

  const {
    data: pendenciasAtivas,
    error: errPendencias,
  } = await supabase.rpc(
    'listar_pendencias_ativas_checklist',
    {
      p_veiculo_id:
        veiculoId,
    }
  )


  if (errPendencias) {
    throw new Error(
      `Erro ao carregar pendências operacionais: ${errPendencias.message}`
    )
  }


  // A leitura da telemetria vem do Supabase, sem chamar a Questar durante o checklist.
  // O perfil ja foi validado acima. O horario e a fonte são parte do resultado.
  const { data: odometro, error: erroOdometro } = await createAdminClient()
    .from('telemetria_odometro')
    .select('id,km,fonte,capturado_em')
    .eq('veiculo_id', veiculoId)
    .eq('fonte', 'questar')
    .order('capturado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (erroOdometro) throw new Error(`Erro ao consultar hodometro: ${erroOdometro.message}`)
  const leituraQuestaValida = Boolean(
    odometro && isFreshReading(
      odometro.capturado_em,
      Date.now(),
      Number(process.env.QUESTAR_MAX_AGE_HOURS ?? 48),
    )
  )

  return {

    veiculo,
    leitura_km: leituraQuestaValida && odometro ? {
      id: odometro.id,
      km: odometro.km,
      capturado_em: odometro.capturado_em,
      origem: 'questar' as const,
    } : null,

    perfil: {
      id:
        perfil.id,

      codigo:
        perfil.codigo,

      nome:
        perfil.nome,

      layout_mobile:
        perfil.layout_mobile,

      controlador_modulo_id:
        perfil.controlador_modulo_id,

      intervalo_dias:
        perfil.intervalo_dias,
    },

    template_version_id:
      template.versao_atual_id,

    template_nome:
      template.nome,

    versao:
      versao.versao,

    natureza:
      naturezaEscolhida,

    contexto:
      contextoEscolhido,

    contextos_disponiveis:
      opcoesContexto,

    pendencias_ativas:
      pendenciasAtivas ??
      [],

    categorias:
      categoriasComDocumentos,
  }
}
// ============================================================
// FINALIZAR CHECKLIST — transação completa
// ============================================================

export async function finalizarChecklist(input: FinalizarChecklistInput) {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  if (input.checklist_id && !input.offline) {
    throw new Error(
      'O identificador definitivo do checklist só pode ser informado no fluxo offline.'
    )
  }

  if (input.offline) {
    if (!input.checklist_id) {
      throw new Error(
        'OFFLINE_PERMANENT_ERROR: checklist_id é obrigatório no fluxo offline.'
      )
    }

    const hashCalculado = await sha256Hex(
      submissionFingerprintSource(input)
    )

    if (hashCalculado !== input.offline.payload_hash) {
      throw new Error(
        'OFFLINE_PERMANENT_ERROR: o payload não corresponde ao fingerprint congelado.'
      )
    }

    const {
      data: checklistExistente,
      error: erroChecklistExistente,
    } = await supabase
      .from('checklists')
      .select(`
        id,
        responsavel_id,
        offline_operation_id,
        offline_payload_hash,
        offline_sync_status
      `)
      .eq('offline_operation_id', input.offline.operation_id)
      .maybeSingle()

    if (erroChecklistExistente) {
      throw new Error(
        `OFFLINE_RETRYABLE: erro ao verificar idempotência: ${erroChecklistExistente.message}`
      )
    }

    if (checklistExistente) {
      if (
        checklistExistente.id !== input.checklist_id ||
        checklistExistente.responsavel_id !== user.id ||
        checklistExistente.offline_payload_hash !== input.offline.payload_hash
      ) {
        throw new Error(
          'OFFLINE_CONFLICT: a chave de idempotência já está vinculada a outro payload.'
        )
      }

      if (checklistExistente.offline_sync_status === 'COMPLETED') {
        return {
          checklistId: checklistExistente.id,
          dataProximaAuditoria: null,
          ordensGeradas: [],
          validacoesPendencias: [],
          notificacoes: [],
          idempotentReplay: true,
        }
      }

      throw new Error(
        'OFFLINE_RETRYABLE: este checklist ainda está sendo processado pelo servidor.'
      )
    }

    const {
      data: checklistMesmoId,
      error: erroChecklistMesmoId,
    } = await supabase
      .from('checklists')
      .select('id')
      .eq('id', input.checklist_id)
      .maybeSingle()

    if (erroChecklistMesmoId) {
      throw new Error(
        `OFFLINE_RETRYABLE: erro ao verificar o UUID do checklist: ${erroChecklistMesmoId.message}`
      )
    }

    if (checklistMesmoId) {
      throw new Error(
        'OFFLINE_CONFLICT: o UUID definitivo já pertence a outro checklist.'
      )
    }
  }

  // ==========================================================
  // CONFIGURACAO OPERACIONAL DO CHECKLIST
  // ==========================================================

  const {
    data: veiculoConfiguracao,
    error: errVeiculoConfiguracao,
  } = await supabase
    .from('veiculos')
    .select(`
      id,
      placa,
      checklist_perfil_id,
      km_atual
    `)
    .eq(
      'id',
      input.veiculo_id
    )
    .single()

  if (errVeiculoConfiguracao) {
    throw new Error(
      `Erro ao validar configuração do veículo: ${errVeiculoConfiguracao.message}`
    )
  }

  if (
    input.offline &&
    veiculoConfiguracao.km_atual !== input.offline.km_baseline
  ) {
    throw new Error(
      `OFFLINE_CONFLICT_KM: o KM remoto mudou desde o snapshot (${input.offline.km_baseline ?? 'sem KM'} → ${veiculoConfiguracao.km_atual ?? 'sem KM'}).`
    )
  }


  // O acesso foi autenticado; validar o perfil antes de qualquer leitura privilegiada.
  // Assim a credencial administrativa nunca remove o controle de acesso por usuario.
  if (!veiculoConfiguracao.checklist_perfil_id) {
    throw new Error('Veiculo sem perfil de checklist autorizado.')
  }
  await assertPerfilChecklistAutorizado(veiculoConfiguracao.checklist_perfil_id)

  // Valida a proveniencia no servidor; não confia nos metadados enviados
  // pelo navegador. Checklists legados e offline sem metadados seguem intactos.
  let evidenciaKm = ''
  if (input.km_origem === 'questar') {
    if (!input.km_leitura_id) throw new Error('Leitura Questar obrigatoria para KM automatico.')
    const { data: leitura, error: erroLeitura } = await createAdminClient()
      .from('telemetria_odometro').select('id,km,fonte,capturado_em')
      .eq('id', input.km_leitura_id).eq('veiculo_id', input.veiculo_id)
      .eq('fonte', 'questar').single()
    if (erroLeitura || !leitura || leitura.km !== input.km) {
      throw new Error('O KM informado nao corresponde a leitura Questar registrada para este veiculo.')
    }
    if (!isFreshReading(leitura.capturado_em, Date.now(), Number(process.env.QUESTAR_MAX_AGE_HOURS ?? 48) + 4)) {
      throw new Error('Leitura Questar desatualizada. Reinicie o checklist ou solicite excecao manual.')
    }
    // O sensor pode atualizar enquanto o operador preenche. Nesse caso,
    // registrar o KM da leitura mais recente, preservando a leitura inicial
    // como evidência. Isso evita a rejeição por regressão do marco do banco.
    const { data: latest, error: latestError } = await createAdminClient()
      .from('telemetria_odometro').select('id,km,capturado_em')
      .eq('veiculo_id', input.veiculo_id).eq('fonte', 'questar')
      .order('capturado_em', { ascending: false }).limit(1).maybeSingle()
    if (latestError) throw new Error(`Erro ao atualizar KM Questar: ${latestError.message}`)
    const finalReading = latest && isFreshReading(
      latest.capturado_em, Date.now(), Number(process.env.QUESTAR_MAX_AGE_HOURS ?? 48) + 4,
    ) && latest.km >= leitura.km ? latest : leitura
    if (veiculoConfiguracao.km_atual !== null && finalReading.km < veiculoConfiguracao.km_atual) {
      throw new Error('O KM do cadastro está maior que a leitura Questar. Revise a divergência antes de finalizar.')
    }
    input.km = finalReading.km
    evidenciaKm = `[KM Questar: ${finalReading.km} km | leitura final ${finalReading.id} | capturado ${finalReading.capturado_em} | leitura inicial ${leitura.id} ${leitura.km} km]`
  } else if (input.km_origem === 'nao_aplica') {
    const { data: codigoPerfil, error: erroPerfilKm } = await supabase
      .from('checklist_perfis').select('codigo')
      .eq('id', veiculoConfiguracao.checklist_perfil_id).single()
    if (erroPerfilKm || codigoPerfil?.codigo !== 'carreta_p4') {
      throw new Error('Somente carretas P4 podem dispensar hodometro.')
    }
    if (input.km !== undefined && input.km !== 0) throw new Error('Carreta P4 nao admite KM informado.')
    evidenciaKm = '[KM: não se aplica — carreta P4]'
  } else if (input.km_origem === 'manual') {
    const motivo = input.km_justificativa?.trim() ?? ''
    if (motivo.length < 10 || motivo.length > 300) throw new Error('Informe justificativa entre 10 e 300 caracteres para o KM manual.')
    if (!Number.isInteger(input.km) || (input.km ?? -1) < 0) throw new Error('KM manual invalido.')
    evidenciaKm = `[KM manual excepcional: ${input.km} km | motivo: ${motivo.replace(/[\r\n]+/g, ' ')}]`
  } else if (input.km_origem !== undefined) {
    throw new Error('Origem do KM invalida.')
  }
  const observacoesComFonteKm = [input.observacoes_gerais?.trim(), evidenciaKm].filter(Boolean).join('\n') || null

  const perfilId =
    input.checklist_perfil_id ??
    veiculoConfiguracao
      .checklist_perfil_id ??
    null

  if (
    input.checklist_perfil_id &&
    input.checklist_perfil_id !== veiculoConfiguracao.checklist_perfil_id
  ) {
    throw new Error(
      'O perfil informado no checklist nao corresponde ao perfil atual do veiculo.'
    )
  }

  if (perfilId) {
    await assertPerfilChecklistAutorizado(perfilId)
  }


  const naturezaEfetiva:
    | 'inicial'
    | 'periodico'
    | 'operacional' =
      input.tipo === 'base'
        ? 'inicial'
        : input.tipo === 'saida' ||
            input.tipo === 'retorno'
          ? 'operacional'
          : input.tipo


  const usaModeloNovo =
    input.tipo === 'inicial' ||
    input.tipo === 'periodico' ||
    input.tipo === 'operacional'


  if (
    usaModeloNovo &&
    !perfilId
  ) {
    throw new Error(
      `O veículo ${veiculoConfiguracao.placa} não possui perfil de checklist configurado.`
    )
  }


  if (
    usaModeloNovo &&
    !input.contexto_id
  ) {
    throw new Error(
      'Informe o contexto operacional do checklist.'
    )
  }


  let perfilCodigoEfetivo:
    string |
    null =
      null

  let intervaloChecklistDias =
    15


  if (perfilId) {

    const {
      data: perfilConfiguracao,
      error: errPerfilConfiguracao,
    } = await supabase
      .from(
        'checklist_perfis'
      )
      .select(`
        id,
        codigo,
        template_id,
        intervalo_dias
      `)
      .eq(
        'id',
        perfilId
      )
      .eq(
        'ativo',
        true
      )
      .single()


    if (errPerfilConfiguracao) {
      throw new Error(
        `Erro ao validar perfil do checklist: ${errPerfilConfiguracao.message}`
      )
    }


    perfilCodigoEfetivo =
      perfilConfiguracao.codigo

    intervaloChecklistDias =
      perfilConfiguracao
        .intervalo_dias


    if (
      perfilConfiguracao
        .template_id
    ) {

      const {
        data: versaoConfiguracao,
        error: errVersaoConfiguracao,
      } = await supabase
        .from(
          'checklist_template_versions'
        )
        .select(`
          id,
          template_id,
          publicado
        `)
        .eq(
          'id',
          input.template_version_id
        )
        .single()


      if (errVersaoConfiguracao) {
        throw new Error(
          `Erro ao validar versão do template: ${errVersaoConfiguracao.message}`
        )
      }


      if (
        !versaoConfiguracao
          .publicado
      ) {
        throw new Error(
          'A versão informada do template não está publicada.'
        )
      }


      if (
        versaoConfiguracao
          .template_id !==
        perfilConfiguracao
          .template_id
      ) {
        throw new Error(
          'O template informado não pertence ao perfil configurado para este veículo.'
        )
      }
    }
  }


  const perfilTemMapaAvarias =
    perfilCodigoEfetivo ===
      'veiculo_leve_gol' ||
    perfilCodigoEfetivo ===
      'veiculo_leve_fiorino'


  if (
    perfilTemMapaAvarias &&
    !input.avarias_visuais
  ) {
    throw new Error(
      'Confirme o mapa visual de avarias antes de finalizar o checklist.'
    )
  }


  if (
    !perfilTemMapaAvarias &&
    input.avarias_visuais
  ) {
    throw new Error(
      'Mapa visual de avarias não se aplica ao perfil deste veículo.'
    )
  }


  if (
    input.avarias_visuais
  ) {
    if (
      !input.avarias_visuais
        .possui_avarias &&
      input.avarias_visuais
        .avarias.length >
        0
    ) {
      throw new Error(
        'Mapa marcado sem avarias possui registros incompatíveis.'
      )
    }


    if (
      input.avarias_visuais
        .possui_avarias &&
      input.avarias_visuais
        .avarias.length ===
        0
    ) {
      throw new Error(
        'Mapa marcado com avarias exige ao menos um registro.'
      )
    }
  }

  const origemHistorico =
    naturezaEfetiva ===
      'periodico'
      ? 'checklist_periodico'
      : naturezaEfetiva ===
          'operacional'
        ? 'checklist_operacional'
        : 'checklist_base'


  // 1. Cria o checklist
  const { data: checklist, error: errChecklist } = await supabase
    .from('checklists')
    .insert({
      id: input.checklist_id,
      veiculo_id: input.veiculo_id,
      motorista_id: input.motorista_id || null,
      template_version_id: input.template_version_id,

      checklist_perfil_id:
        perfilId,

      contexto_id:
        input.contexto_id ??
        null,

      tipo: input.tipo as never,
      status: 'concluido' as never,
      km: input.km || null,
      observacoes_gerais: observacoesComFonteKm,
      responsavel_id: user.id,
      data_inicio: input.offline?.started_at ?? new Date().toISOString(),
      data_conclusao: input.offline?.finalized_at ?? new Date().toISOString(),
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      offline_operation_id: input.offline?.operation_id,
      offline_payload_hash: input.offline?.payload_hash,
      offline_snapshot_version: input.offline?.snapshot_version,
      offline_snapshot_at: input.offline?.snapshot_at,
      offline_km_baseline: input.offline?.km_baseline,
      offline_sync_status: input.offline ? 'PROCESSING' : null,
    })
    .select()
    .single()

  if (errChecklist) throw new Error(`Erro ao criar checklist: ${errChecklist.message}`)

  const checklistId = checklist.id

  try {
    // ========================================================
    // P5.6-D4-B
    // FOTOS-BASE DO CHECKLIST INICIAL
    // ========================================================

    const ehChecklistInicialFotosBase =
      input.tipo === 'inicial' ||
      input.tipo === 'base'


    if (
      ehChecklistInicialFotosBase
    ) {

      const {
        data: veiculoFotoBase,
        error: errVeiculoFotoBase,
      } =
        await supabase
          .from('veiculos')
          .select('checklist_perfil_id')
          .eq('id', input.veiculo_id)
          .single()


      if (errVeiculoFotoBase) {

        throw new Error(
          `Erro ao validar perfil das fotos-base: ${errVeiculoFotoBase.message}`
        )
      }


      if (
        !veiculoFotoBase
          ?.checklist_perfil_id
      ) {

        throw new Error(
          'O veículo não possui perfil de checklist configurado.'
        )
      }


      if (
        input.checklist_perfil_id &&
        input.checklist_perfil_id !==
          veiculoFotoBase.checklist_perfil_id
      ) {

        throw new Error(
          'O perfil informado no checklist não corresponde ao perfil atual do veículo.'
        )
      }


      const {
        data: slotsFotoBase,
        error: errSlotsFotoBase,
      } =
        await supabase
          .from(
            'checklist_perfil_foto_slots'
          )
          .select(
            `
            id,
            codigo,
            nome,
            ordem,
            obrigatoria
            `
          )
          .eq(
            'perfil_id',
            veiculoFotoBase
              .checklist_perfil_id
          )
          .eq(
            'ativo',
            true
          )
          .order(
            'ordem',
            {
              ascending: true,
            }
          )


      if (errSlotsFotoBase) {

        throw new Error(
          `Erro ao carregar fotos-base do perfil: ${errSlotsFotoBase.message}`
        )
      }


      const slotsObrigatorios =
        (
          slotsFotoBase ??
          []
        ).filter(
          (slot) =>
            slot.obrigatoria
        )


      if (
        slotsObrigatorios.length !==
          10
      ) {

        throw new Error(
          `Configuração inválida do perfil: esperado 10 fotos-base obrigatórias; encontrado ${slotsObrigatorios.length}.`
        )
      }


      const fotosBase =
        input.fotos_base ??
        []


      if (
        fotosBase.length !==
          10
      ) {

        throw new Error(
          `Checklist inicial exige exatamente 10 fotos-base. Recebidas: ${fotosBase.length}.`
        )
      }


      const fotosPorSlot =
        new Map(
          fotosBase.map(
            (foto) => [
              foto.slot_id,
              foto,
            ]
          )
        )


      if (
        fotosPorSlot.size !==
          fotosBase.length
      ) {

        throw new Error(
          'Existem posições de foto-base duplicadas.'
        )
      }


      const slotsValidos =
        new Set(
          (
            slotsFotoBase ??
            []
          ).map(
            (slot) =>
              slot.id
          )
        )


      const fotosInvalidas =
        fotosBase.filter(
          (foto) =>
            !slotsValidos.has(
              foto.slot_id
            )
        )


      if (
        fotosInvalidas.length >
          0
      ) {

        throw new Error(
          'Uma ou mais fotos-base não pertencem ao perfil deste veículo.'
        )
      }


      const slotsFaltantes =
        slotsObrigatorios.filter(
          (slot) =>
            !fotosPorSlot.has(
              slot.id
            )
        )


      if (
        slotsFaltantes.length >
          0
      ) {

        throw new Error(
          `Checklist-base incompleto. Faltam: ${slotsFaltantes.map((slot) => slot.nome).join(', ')}.`
        )
      }


      for (
        const fotoBase
        of fotosBase
      ) {

        const {
          data: fotoSalva,
          error: errFotoBase,
        } =
          await supabase
            .from('checklist_fotos')
            .insert({
              checklist_id:
                checklistId,

              resposta_id:
                null,

              storage_path:
                fotoBase.storage_path,

              nome_original:
                fotoBase.nome_original,

              tamanho_bytes:
                fotoBase.tamanho_bytes,

              mime_type:
                fotoBase.mime_type,

              descricao:
                'Foto-base do estado inicial do equipamento',

              enviado_por:
                user.id,
            })
            .select('id')
            .single()


        if (
          errFotoBase ||
          !fotoSalva
        ) {

          throw new Error(
            `Erro ao salvar foto-base: ${errFotoBase?.message ?? 'registro não retornado'}`
          )
        }


        const {
          error: errVinculoFotoBase,
        } =
          await supabase
            .from(
              'checklist_fotos_base'
            )
            .insert({
              checklist_id:
                checklistId,

              slot_id:
                fotoBase.slot_id,

              foto_id:
                fotoSalva.id,

              criado_por:
                user.id,
            })


        if (errVinculoFotoBase) {

          throw new Error(
            `Erro ao vincular foto-base: ${errVinculoFotoBase.message}`
          )
        }
      }


      const {
        data: fotosFaltantes,
        error: errFotosFaltantes,
      } =
        await supabase.rpc(
          'listar_fotos_base_faltantes',
          {
            p_checklist_id:
              checklistId,
          }
        )


      if (errFotosFaltantes) {

        throw new Error(
          `Erro na validação final das fotos-base: ${errFotosFaltantes.message}`
        )
      }


      if (
        (
          fotosFaltantes ??
          []
        ).length >
          0
      ) {

        throw new Error(
          'Checklist-base não possui todas as fotos obrigatórias.'
        )
      }
    }


    // ========================================================
    // P5.6-D5-C
    // MAPA VISUAL DE AVARIAS
    // ========================================================

    if (
      perfilTemMapaAvarias
    ) {
      const mapa =
        input.avarias_visuais!


      const {
        error:
          errAvariasVisuais,
      } =
        await supabase.rpc(
          'registrar_avarias_visuais_checklist',
          {
            p_checklist_id:
              checklistId,

            p_possui_avarias:
              mapa.possui_avarias,

            p_avarias:
              mapa.avarias,
          }
        )


      if (
        errAvariasVisuais
      ) {
        throw new Error(
          `Erro ao registrar mapa visual de avarias: ${errAvariasVisuais.message}`
        )
      }
    }

    /*
      Carrega o tipo de detalhamento de todos os itens em uma
      unica consulta.

      Isso evita uma consulta ao banco para cada resposta.
    */

    const itemIdsInput =
      [
        ...new Set(
          input.respostas.map(
            (resposta) =>
              resposta.item_id
          )
        ),
      ]


    const {
      data: itensEstruturaData,
      error: itensEstruturaError,
    } =
      await supabase
        .from(
          'checklist_items'
        )
        .select(`
          id,
          nome,
          tipo_detalhamento
        `)
        .in(
          'id',
          itemIdsInput
        )


    if (
      itensEstruturaError
    ) {
      throw new Error(
        `Erro ao carregar estrutura dos itens: ${itensEstruturaError.message}`
      )
    }


    const tipoDetalhamentoMap =
      new Map(
        (
          itensEstruturaData ??
          []
        ).map(
          (
            item
          ) => [
            item.id,
            item.tipo_detalhamento ??
              'padrao',
          ]
        )
      )


    // ========================================================
    // P5.6-D5-A
    // VALIDACAO SERVER-SIDE DA POLITICA DE FOTOS
    // ========================================================

    type PoliticaFotoInputRow = {
      item_id: string
      exige_inicial: boolean
      exige_periodico: boolean
      exige_operacional: boolean
      exige_se_nao_ok: boolean
    }


    const {
      data:
        politicasFotoInputData,

      error:
        politicasFotoInputError,
    } =
      itemIdsInput.length >
        0
        ? await supabase
            .from(
              'checklist_item_foto_politicas'
            )
            .select(`
              item_id,
              exige_inicial,
              exige_periodico,
              exige_operacional,
              exige_se_nao_ok
            `)
            .in(
              'item_id',
              itemIdsInput
            )
        : {
            data: [],
            error: null,
          }


    if (politicasFotoInputError) {

      throw new Error(
        `Erro ao validar políticas de foto: ${politicasFotoInputError.message}`
      )
    }


    const politicaFotoInputMap =
      new Map<
        string,
        PoliticaFotoInputRow
      >(
        (
          politicasFotoInputData ??
          []
        ).map(
          (
            politica
          ) => [
            politica.item_id,
            politica as
              PoliticaFotoInputRow,
          ]
        )
      )


    const nomeItemMap =
      new Map(
        (
          itensEstruturaData ??
          []
        ).map(
          (
            item
          ) => [
            item.id,
            item.nome,
          ]
        )
      )


    // 2. Insere as respostas
    for (const resp of input.respostas) {

      /*
        Defeitos são validados no servidor.

        O navegador não pode enviar um defeito que não esteja
        associado ao item do checklist.
      */

      let defeitoIdsSelecionados =
        [
          ...new Set(
            (
              resp.defeito_ids ??
              []
            ).filter(Boolean)
          ),
        ]


      const tipoDetalhamento =
        tipoDetalhamentoMap.get(
          resp.item_id
        ) ??
        'padrao'


      // ======================================================
      // P5.6-D5-A
      //
      // FOTO OBRIGATORIA:
      //
      // - item estrategico da natureza atual;
      // - QUALQUER nao conformidade.
      //
      // As 10 fotos-base continuam sendo camada separada.
      // ======================================================

      const politicaFotoItem =
        politicaFotoInputMap.get(
          resp.item_id
        )


      const exigeFotoPelaNatureza =
        naturezaEfetiva ===
          'inicial'
          ? Boolean(
              politicaFotoItem
                ?.exige_inicial
            )
          : naturezaEfetiva ===
              'periodico'
            ? Boolean(
                politicaFotoItem
                  ?.exige_periodico
              )
            : Boolean(
                politicaFotoItem
                  ?.exige_operacional
              )


      const exigeFotoPorNaoConformidade =
        resp.resposta ===
          'nao_ok'


      const exigeFotoResposta =
        resp.resposta !==
          null &&
        (
          exigeFotoPelaNatureza ||
          exigeFotoPorNaoConformidade
        )


      if (
        exigeFotoResposta &&
        (
          resp.fotos
            ?.length ??
          0
        ) ===
          0
      ) {

        const nomeItem =
          nomeItemMap.get(
            resp.item_id
          ) ??
          'item do checklist'


        throw new Error(
          `Adicione uma foto obrigatória no item "${nomeItem}".`
        )
      }


      /*
        Pneus possuem uma camada adicional:

        resposta
          -> posicao
          -> defeito

        Os defeitos gerais da resposta sao derivados dos pneus
        informados, evitando divergencia entre as duas estruturas.
      */

      if (
        resp.resposta ===
          'nao_ok' &&
        tipoDetalhamento ===
          'pneu'
      ) {

        const pneus =
          resp.pneus ??
          []


        if (
          pneus.length ===
          0
        ) {
          throw new Error(
            'Informe pelo menos um pneu com problema.'
          )
        }


        for (
          const [
            indice,
            pneu,
          ] of
            pneus.entries()
        ) {

          const defeitosPneu =
            [
              ...new Set(
                (
                  pneu.defeito_ids ??
                  []
                ).filter(Boolean)
              ),
            ]


          if (
            defeitosPneu.length ===
            0
          ) {
            throw new Error(
              `Selecione o problema do pneu ${indice + 1}.`
            )
          }


          const ehEstepe =
            pneu.lado ===
              'estepe'


          const posicaoValida =
            ehEstepe
              ? (
                  pneu.eixo ==
                    null &&
                  pneu.posicao ===
                    'estepe'
                )
              : (
                  (
                    pneu.lado ===
                      'E' ||
                    pneu.lado ===
                      'D'
                  ) &&
                  (
                    pneu.eixo ===
                      1 ||
                    pneu.eixo ===
                      2
                  ) &&
                  (
                    pneu.posicao ===
                      'interno' ||
                    pneu.posicao ===
                      'externo'
                  )
                )


          if (
            !posicaoValida
          ) {
            throw new Error(
              `Complete lado, eixo e posição do pneu ${indice + 1}.`
            )
          }
        }


        defeitoIdsSelecionados =
          [
            ...new Set(
              pneus.flatMap(
                (pneu) =>
                  pneu.defeito_ids ??
                  []
              )
            ),
          ]
      }


      if (
        resp.resposta ===
        'nao_ok'
      ) {

        const {
          data: relacoesPermitidas,
          error: errRelacoes,
        } = await supabase
          .from('checklist_item_defeitos')
          .select('defeito_id')
          .eq('item_id', resp.item_id)
          .eq('ativo', true)


        if (errRelacoes) {
          throw new Error(
            `Erro ao validar defeitos do checklist: ${errRelacoes.message}`
          )
        }


        const idsPermitidos =
          new Set(
            (
              relacoesPermitidas ??
              []
            ).map(
              (relacao) =>
                relacao.defeito_id
            )
          )


        /*
          Só exigimos defeito estruturado quando aquele item
          possui matriz configurada.

          Itens destinados a outros fluxos podem continuar
          utilizando apenas a não conformidade por enquanto.
        */

        if (
          idsPermitidos.size >
            0 &&
          defeitoIdsSelecionados.length ===
            0
        ) {

          throw new Error(
            'Selecione pelo menos um problema para o item marcado como Não conforme.'
          )
        }


        const possuiDefeitoInvalido =
          defeitoIdsSelecionados.some(
            (defeitoId) =>
              !idsPermitidos.has(
                defeitoId
              )
          )


        if (
          possuiDefeitoInvalido
        ) {

          throw new Error(
            'Foi informado um defeito que não pertence ao item do checklist.'
          )
        }


        if (
          defeitoIdsSelecionados.length >
          0
        ) {

          const {
            data: defeitosAtivos,
            error: errDefeitosAtivos,
          } = await supabase
            .from('manutencao_defeitos')
            .select('id')
            .in(
              'id',
              defeitoIdsSelecionados
            )
            .eq('ativo', true)


          if (errDefeitosAtivos) {
            throw new Error(
              `Erro ao validar catálogo de defeitos: ${errDefeitosAtivos.message}`
            )
          }


          if (
            (
              defeitosAtivos ??
              []
            ).length !==
            defeitoIdsSelecionados.length
          ) {

            throw new Error(
              'Um dos defeitos selecionados não está mais ativo no catálogo.'
            )
          }
        }

      } else {

        /*
          Respostas OK / não tem / não se aplica não podem
          carregar defeitos residuais do estado da interface.
        */

        defeitoIdsSelecionados =
          []
      }


      const { data: respostaSalva, error: errResp } = await supabase
        .from('checklist_respostas')
        .insert({
          checklist_id: checklistId,
          item_id: resp.item_id,
          resposta: resp.resposta as never,
          observacao: resp.observacao || null,
          gera_ocorrencia: false,
        })
        .select()
        .single()

      if (errResp) throw new Error(`Erro ao salvar resposta: ${errResp.message}`)

      // 3. Salva referências de fotos já enviadas ao Storage
      /*
        Persiste relação 1:N:

        resposta
          -> defeito 1
          -> defeito 2
          -> defeito N
      */

      if (
        defeitoIdsSelecionados.length >
        0
      ) {

        const {
          error: errDefeitosResposta,
        } = await supabase
          .from('checklist_resposta_defeitos')
          .insert(
            defeitoIdsSelecionados.map(
              (
                defeitoId,
                indice
              ) => ({
                resposta_id:
                  respostaSalva.id,

                defeito_id:
                  defeitoId,

                ordem:
                  indice + 1,

                contexto:
                  resp
                    .defeitos_contexto
                    ?.[defeitoId] ??
                  {},
              })
            )
          )


        if (errDefeitosResposta) {
          throw new Error(
            `Erro ao salvar defeitos da resposta: ${errDefeitosResposta.message}`
          )
        }
      }


      /*
        Posicoes de pneus.

        Uma linha e criada para cada:
        pneu + defeito.
      */

      if (
        resp.resposta ===
          'nao_ok' &&
        tipoDetalhamento ===
          'pneu' &&
        resp.pneus?.length
      ) {

        const linhasPneus =
          resp.pneus.flatMap(
            (
              pneu,
              indice
            ) =>
              pneu.defeito_ids.map(
                (
                  defeitoId
                ) => ({
                  resposta_id:
                    respostaSalva.id,

                  defeito_id:
                    defeitoId,

                  lado:
                    pneu.lado,

                  eixo:
                    pneu.lado ===
                      'estepe'
                      ? null
                      : pneu.eixo,

                  posicao:
                    pneu.lado ===
                      'estepe'
                      ? 'estepe'
                      : pneu.posicao,

                  ordem:
                    indice + 1,
                })
              )
          )


        if (
          linhasPneus.length >
          0
        ) {

          const {
            error:
              errPneus,
          } =
            await supabase
              .from(
                'checklist_resposta_pneus'
              )
              .insert(
                linhasPneus
              )


          if (
            errPneus
          ) {
            throw new Error(
              `Erro ao salvar posição dos pneus: ${errPneus.message}`
            )
          }
        }
      }


      if (resp.fotos && resp.fotos.length > 0) {
        const fotosPayload = resp.fotos.map((f) => ({
          checklist_id: checklistId,
          resposta_id: respostaSalva.id,
          storage_path: f.storage_path,
          nome_original: f.nome_original,
          tamanho_bytes: f.tamanho_bytes,
          mime_type: f.mime_type,
          enviado_por: user.id,
        }))

        const { error: errFotos } = await supabase.from('checklist_fotos').insert(fotosPayload)
        if (errFotos) throw new Error(`Erro ao salvar fotos: ${errFotos.message}`)
      }

      // 4. Cria o estado atual do veículo para este item (upsert)
      if (resp.resposta) {
        const ultimaFoto = resp.fotos?.[resp.fotos.length - 1]?.storage_path ?? null

        const { error: errEstado } = await supabase
          .from('veiculo_estado_atual')
          .upsert(
            {
              veiculo_id: input.veiculo_id,
              item_id: resp.item_id,
              resposta: resp.resposta as never,
              observacao: resp.observacao || null,
              ultima_foto_path: ultimaFoto,
              atualizado_por_checklist_id: checklistId,
              data_atualizacao: new Date().toISOString(),
              quem_atualizou: user.id,
            },
            { onConflict: 'veiculo_id,item_id' }
          )

        if (errEstado) throw new Error(`Erro ao registrar estado do veículo: ${errEstado.message}`)

        // 5. Registra no histórico imutável
        const { error: errHistorico } = await supabase
          .from('veiculo_estado_historico')
          .insert({
            veiculo_id: input.veiculo_id,
            item_id: resp.item_id,
            resposta_anterior: null,
            resposta_nova: resp.resposta as never,
            observacao_anterior: null,
            observacao_nova: resp.observacao || null,
            foto_anterior_path: null,
            foto_nova_path: ultimaFoto,
            origem: origemHistorico as never,
            checklist_id: checklistId,
            quem_alterou: user.id,
          })

        if (errHistorico) throw new Error(`Erro ao registrar histórico: ${errHistorico.message}`)
      }

    }
    // ========================================================
    // PERIODICIDADE POR PERFIL
    //
    // Inicial e Periódico atualizam a próxima inspeção.
    //
    // Operacional:
    // Entrada P4 / Saída P4 / Retorno / etc.
    //
    // NÃO reinicia a periodicidade.
    // ========================================================

    let dataProximaAuditoria:
      string |
      null =
        null


    if (
      naturezaEfetiva ===
        'inicial' ||
      naturezaEfetiva ===
        'periodico'
    ) {

      const referenciaInspecao =
        new Date(
          checklist
            .data_conclusao ??
          checklist
            .data_inicio ??
          new Date()
            .toISOString()
        )


      const proximaInspecao =
        new Date(
          referenciaInspecao
        )


      proximaInspecao.setDate(
        proximaInspecao.getDate() +
        intervaloChecklistDias
      )


      dataProximaAuditoria =
        proximaInspecao
          .toISOString()
          .split('T')[0]


    }

    /*
     * auditoria_agendamentos deixa de receber novos registros.
     *
     * Auditorias antigas permanecem apenas como histórico.
     *
     * A agenda futura passa a ser representada por:
     *
     * perfil.intervalo_dias
     * +
     * veiculo.data_proxima_auditoria
     */

    // 10. Vincula o motorista ao veículo, se informado
    if (input.motorista_id) {
      const {
        data: motoristaSelecionado,
        error: errMotoristaSelecionado,
      } = await supabase
        .from('motoristas')
        .select('id')
        .eq('id', input.motorista_id)
        .eq('status', 'ativo')
        .maybeSingle()

      if (errMotoristaSelecionado) {
        throw new Error(
          `Erro ao validar motorista selecionado: ${errMotoristaSelecionado.message}`
        )
      }

      if (!motoristaSelecionado) {
        throw new Error('O motorista informado não está ativo ou não existe.')
      }

      const hoje = new Date().toISOString().split('T')[0]
      const admin = createAdminClient()

      await synchronizeVehicleDriverLink(
        {
          async findActive(vehicleId) {
            const { data, error } = await admin
              .from('veiculo_motorista_vinculos')
              .select('id, motorista_id')
              .eq('veiculo_id', vehicleId)
              .eq('ativo', true)
              .order('data_inicio', { ascending: false })
              .limit(1)
              .maybeSingle()

            if (error) {
              throw new Error(
                `Erro ao consultar motorista atual: ${error.message}`
              )
            }

            return data
              ? {
                  id: data.id,
                  motoristaId: data.motorista_id,
                }
              : null
          },

          async closeActive(vehicleId, endDate) {
            const { error } = await admin
              .from('veiculo_motorista_vinculos')
              .update({
                ativo: false,
                data_fim: endDate,
              })
              .eq('veiculo_id', vehicleId)
              .eq('ativo', true)

            if (error) {
              throw new Error(
                `Erro ao encerrar vínculo anterior: ${error.message}`
              )
            }
          },

          async createActive({ vehicleId, driverId, startDate }) {
            const { error } = await admin
              .from('veiculo_motorista_vinculos')
              .insert({
                veiculo_id: vehicleId,
                motorista_id: driverId,
                data_inicio: startDate,
                ativo: true,
              })

            if (error) {
              throw new Error(`Erro ao vincular motorista: ${error.message}`)
            }
          },
        },
        {
          vehicleId: input.veiculo_id,
          driverId: input.motorista_id,
          date: hoje,
        }
      )
    }

    revalidatePath('/checklists')
    revalidatePath('/veiculos')
    revalidatePath(`/veiculos/${input.veiculo_id}`)
    revalidatePath('/dashboard')
    revalidatePath('/ocorrencias')

    // ========================================================
    // P5.6-D5-B
    // SNAPSHOT DOCUMENTAL
    // ========================================================

    const {
      error:
        errSnapshotDocumental,
    } =
      await supabase.rpc(
        'registrar_snapshot_documental_checklist',
        {
          p_checklist_id:
            checklistId,
        }
      )


    if (
      errSnapshotDocumental
    ) {
      throw new Error(
        `Erro ao registrar snapshot documental: ${errSnapshotDocumental.message}`
      )
    }
    // 11. Motor de roteamento: gera uma OS por modulo de destino
    const {
      data: ordensGeradas,
      error: errRoteamento,
    } = await supabase.rpc(
      'processar_roteamento_checklist',
      {
        p_checklist_id: checklistId,
      }
    )

    if (errRoteamento) {
      throw new Error(
        `Erro ao rotear não conformidades: ${errRoteamento.message}`
      )
    }



        // ========================================================
    // P5.6-B
    // VALIDACAO DE PENDENCIA APARENTEMENTE CORRIGIDA
    //
    // IMPORTANTE:
    //
    // - nao conclui a OS;
    // - nao muda status da OS;
    // - apenas solicita validacao ao setor responsavel.
    //
    // O snapshot da pendencia ja foi criado dentro de
    // processar_roteamento_checklist().
    // ========================================================

    const validacoesPendencias:
      Array<{
        ordem_id: string

        status:
          | 'solicitada'
          | 'erro'

        erro?: string
      }> =
        []


    if (
      input
        .pendencias_validacao
        ?.length
    ) {

      const {
        data:
          snapshotsData,

        error:
          errSnapshots,
      } =
        await supabase
          .from(
            'checklist_pendencias_herdadas'
          )
          .select(`
            id,
            ordem_id,
            item_id,
            defeito_id,
            contexto_chave
          `)
          .eq(
            'checklist_id',
            checklistId
          )
          .is(
            'resposta_id',
            null
          )


      if (errSnapshots) {

        for (
          const solicitacao
          of input
            .pendencias_validacao
        ) {

          validacoesPendencias.push({

            ordem_id:
              solicitacao
                .ordem_id,

            status:
              'erro',

            erro:
              errSnapshots
                .message,
          })
        }
      }
      else {

        const snapshots =
          snapshotsData ??
          []


        for (
          const solicitacao
          of input
            .pendencias_validacao
        ) {

          const contextoEsperado =
            JSON.stringify(
              solicitacao
                .contexto_chave ??
              {}
            )


          const snapshot =
            snapshots.find(
              (
                item
              ) =>

                item.ordem_id ===
                  solicitacao
                    .ordem_id &&

                item.item_id ===
                  solicitacao
                    .item_id &&

                item.defeito_id ===
                  solicitacao
                    .defeito_id &&

                JSON.stringify(
                  item.contexto_chave ??
                  {}
                ) ===
                  contextoEsperado
            )


          if (!snapshot) {

            validacoesPendencias.push({

              ordem_id:
                solicitacao
                  .ordem_id,

              status:
                'erro',

              erro:
                'Snapshot da pendência não localizado.',
            })

            continue
          }


          const {
            error:
              errValidacao,
          } =
            await supabase.rpc(
              'solicitar_validacao_pendencia_checklist',
              {

                p_pendencia_id:
                  snapshot.id,

                p_observacao:
                  solicitacao
                    .observacao ??
                  null,
              }
            )


          if (errValidacao) {

            validacoesPendencias.push({

              ordem_id:
                solicitacao
                  .ordem_id,

              status:
                'erro',

              erro:
                errValidacao
                  .message,
            })

            continue
          }


          validacoesPendencias.push({

            ordem_id:
              solicitacao
                .ordem_id,

            status:
              'solicitada',
          })
        }
      }
    }

// 12. Email acompanha a OS, mas falha de SMTP nao invalida o checklist
    const notificacoes = await notificarOrdensCriadasDoChecklist(
      ordensGeradas ?? []
    )

    // ========================================================
    // P5.6-D4-C
    // MARCO INICIAL DAS ROTINAS
    //
    // Executado somente quando todo o fluxo critico anterior
    // do checklist ja terminou.
    //
    // A RPC faz atomicamente:
    //
    // - sincronizacao das rotinas do perfil;
    // - primeiro marco de data;
    // - primeiro marco de KM;
    // - historico de KM;
    // - recalculo dos proximos vencimentos;
    // - checklist_base_concluido;
    // - data_checklist_base;
    // - data_proxima_auditoria.
    // ========================================================

    if (
      naturezaEfetiva ===
        'inicial'
    ) {

      const {
        error:
          errMarcoRotinas,
      } =
        await supabase.rpc(
          input.offline
            ? 'estabelecer_base_rotinas_checklist_offline'
            : 'estabelecer_base_rotinas_checklist',
          {
            p_checklist_id:
              checklistId,
          }
        )


      if (errMarcoRotinas) {

        throw new Error(
          `Erro ao estabelecer marco inicial das rotinas: ${errMarcoRotinas.message}`
        )
      }


      revalidatePath(
        '/frota/rotina'
      )

      revalidatePath(
        '/manutencao-carretas/rotina'
      )

      revalidatePath(
        '/abastecimento/rotina'
      )

      revalidatePath(
        '/registro-vida'
      )
    }
    else {
      const {
        error:
          errMarcoContinuo,
      } =
        await supabase.rpc(
          input.offline
            ? 'registrar_marco_checklist_continuo_offline'
            : 'registrar_marco_checklist_continuo',
          {
            p_checklist_id:
              checklistId,
          }
        )

      if (errMarcoContinuo) {
        throw new Error(
          `Erro ao registrar KM e agenda do checklist: ${errMarcoContinuo.message}`
        )
      }
    }

    if (input.offline) {
      const { error: erroConfirmacaoOffline } = await supabase.rpc(
        'confirmar_checklist_offline',
        {
          p_checklist_id: checklistId,
          p_operation_id: input.offline.operation_id,
          p_payload_hash: input.offline.payload_hash,
        }
      )

      if (erroConfirmacaoOffline) {
        throw new Error(
          `Erro ao confirmar idempotência offline: ${erroConfirmacaoOffline.message}`
        )
      }
    }

    return {
      checklistId,
      dataProximaAuditoria,
      ordensGeradas: ordensGeradas ?? [],

      validacoesPendencias,

      notificacoes,
      idempotentReplay: false,
    }
  } catch (err) {
    const { error: erroRollback } =
      await supabase.rpc(
        'remover_checklist_rollback',
        {
          p_checklist_id:
            checklistId,
        }
      )

    if (erroRollback) {
      const mensagemOriginal =
        err instanceof Error
          ? err.message
          : String(err)

      throw new Error(
        `${mensagemOriginal} Falha no rollback do checklist: ${erroRollback.message}`
      )
    }

    throw err
  }
}

// Erros esperados de uma Server Action devem ser retornados como estado. Em
// produção, exceções lançadas pelo servidor são deliberadamente ocultadas pelo
// Next.js e chegam ao navegador apenas com um digest.
export async function finalizarChecklistOnline(input: FinalizarChecklistInput) {
  try {
    const data = await finalizarChecklist(input)
    return { ok: true as const, data }
  } catch (error) {
    console.error('[finalizarChecklistOnline] falha na finalização', error)

    return {
      ok: false as const,
      error: publicChecklistFinalizationError(error),
    }
  }
}

// Server Actions ocultam mensagens de exceção em builds de produção. O motor
// offline precisa do código operacional para distinguir retry, autenticação e
// conflito sem perder o payload congelado, por isso o envelope é explícito.
export async function finalizarChecklistOffline(input: FinalizarChecklistInput) {
  if (!input.offline || !input.checklist_id) {
    return {
      ok: false as const,
      error:
        'OFFLINE_PERMANENT_ERROR: payload offline e checklist_id são obrigatórios.',
    }
  }

  try {
    const data = await finalizarChecklist(input)
    return { ok: true as const, data }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false as const,
      error: message.startsWith('OFFLINE_')
        ? message
        : `OFFLINE_RETRYABLE: ${message}`,
    }
  }
}

// ============================================================
// LISTAGEM E DETALHES
// ============================================================

export async function listarChecklists(filtros?: {
  veiculo_id?: string
  veiculo_ids?: string[]
  tipo?: string
}) {
  if (filtros?.veiculo_ids && filtros.veiculo_ids.length === 0) return []

  const supabase = await createClient()

  const lotes = filtros?.veiculo_ids
    ? dividirIdsVeiculos(filtros.veiculo_ids)
    : [null]
  const resultados = await Promise.all(lotes.map(async (ids) => {
    let query = supabase
      .from('checklists')
      .select(`
        id, tipo, status, km, data_inicio, data_conclusao,
        veiculos(id, placa, codigo_frota, tipo),
        motoristas(id, nome, matricula)
      `)
      .order('data_conclusao', { ascending: false, nullsFirst: false })
      .limit(100)

    if (filtros?.veiculo_id) query = query.eq('veiculo_id', filtros.veiculo_id)
    if (ids) query = query.in('veiculo_id', ids)
    if (filtros?.tipo) query = query.eq('tipo', filtros.tipo)
    return query
  }))

  const falha = resultados.find((resultado) => resultado.error)?.error
  if (falha) throw new Error(`Erro ao listar checklists: ${falha.code ?? 'consulta'}: ${falha.message}`)
  return resultados
    .flatMap((resultado) => resultado.data ?? [])
    .sort((a, b) => new Date(b.data_conclusao ?? 0).getTime() - new Date(a.data_conclusao ?? 0).getTime())
    .slice(0, 100)
}

export async function buscarChecklistCompleto(checklistId: string) {
  const supabase = await createClient()

  const { data: checklist, error: errChecklist } = await supabase
    .from('checklists')
    .select(`
      id, tipo, status, km, observacoes_gerais, data_inicio, data_conclusao,
      latitude, longitude,
      veiculos(id, placa, codigo_frota, tipo, fabricante, modelo),
      motoristas(id, nome, matricula)
    `)
    .eq('id', checklistId)
    .single()

  if (errChecklist) throw new Error(errChecklist.message)

  const { data: respostas, error: errRespostas } = await supabase
    .from('checklist_respostas')
    .select(`
      id, resposta, observacao, gera_ocorrencia, ocorrencia_id,
      checklist_items(id, nome, categoria_id, item_critico,
        checklist_categorias(nome)
      ),
      checklist_fotos(id, storage_path, nome_original)
    `)
    .eq('checklist_id', checklistId)

  if (errRespostas) throw new Error(errRespostas.message)

    const {
    data:
      documentosSnapshot,

    error:
      errDocumentosSnapshot,
  } =
    await supabase
      .from(
        'checklist_documentos_snapshot'
      )
      .select(`
        id,
        checklist_id,
        item_id,
        item_nome,
        entidade_origem,
        entidade_id,
        status_resumo,
        regular,
        quantidade_documentos,
        estado,
        capturado_em
      `)
      .eq(
        'checklist_id',
        checklistId
      )
      .order(
        'capturado_em',
        {
          ascending:
            true,
        }
      )


  if (
    errDocumentosSnapshot
  ) {
    throw new Error(
      errDocumentosSnapshot.message
    )
  }


  const {
    data:
      avariasVisuais,

    error:
      errAvariasVisuais,
  } =
    await supabase.rpc(
      'carregar_avarias_visuais_checklist',
      {
        p_checklist_id:
          checklistId,
      }
    )


  if (
    errAvariasVisuais
  ) {
    throw new Error(
      errAvariasVisuais.message
    )
  }

  return {
    checklist,

    respostas:
      respostas ??
      [],

    documentos_snapshot:
      documentosSnapshot ??
      [],

    avarias_visuais:
      avariasVisuais ??
      null,
  }
}

// ============================================================
// VEÍCULOS PENDENTES DE CHECKLIST BASE
// ============================================================

export async function listarVeiculosSemChecklistBase() {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('veiculos')
    .select('id, placa, codigo_frota, tipo, status')
    .eq('checklist_base_concluido', false)
    .eq('status', 'ativo')
    .order('placa')

  if (error) throw new Error(error.message)
  return data ?? []
}

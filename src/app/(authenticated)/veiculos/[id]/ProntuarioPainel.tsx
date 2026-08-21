import Link from 'next/link'

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileClock,
  History,
  ShieldAlert,
  User,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

import {
  createClient,
} from '@/lib/supabase/server'

import {
  chaveOrigemVida,
  consolidarEventosVida,
} from '@/lib/registro-vida/normalizar-eventos'

import {
  AlertStrip,
} from '@/components/system/ui/AlertStrip'

import {
  MetricStrip,
  type MetricTone,
} from '@/components/system/ui/MetricStrip'

import {
  StatusDot,
  type StatusTone,
} from '@/components/system/ui/StatusDot'

import {
  STATUS_OPERACIONAL_LABEL,
} from '@/lib/constants'

import {
  formatarData,
  formatarDataHora,
  formatarKm,
} from '@/utils'


type EventoVidaRaw = {
  id: string
  tipo_evento: string
  titulo: string
  descricao: string | null
  origem_tipo: string | null
  origem_id: string | null
  km: number | null
  data_evento: string
}


type OrdemResumo = {
  id: string
  numero: number
  titulo: string
  descricao: string | null

  prioridade:
    | 'baixa'
    | 'media'
    | 'alta'
    | 'critica'

  status:
    | 'aberta'
    | 'triagem'
    | 'em_execucao'
    | 'aguardando_peca'
    | 'aguardando_terceiro'
    | 'aguardando_validacao'
    | 'concluida'
    | 'cancelada'

  bloqueia_veiculo: boolean
  km_abertura: number | null
  prazo_em: string | null
  criado_em: string
}


type ChecklistRaw = {
  id: string
  tipo: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null
  criado_em: string
}


type AuditoriaRaw = {
  id: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null
  criado_em: string
}


type OcorrenciaRaw = {
  id: string
  numero: number
  descricao: string
  gravidade: string
  status: string
  bloqueante: boolean
  criado_em: string
}


type VinculoRaw = {
  id: string
  ativo: boolean
  data_inicio: string

  motoristas:
    {
      id: string
      nome: string
      matricula: string
    } |
    null
}


type VeiculoOperacional = {
  status_operacional: string
  bloqueado_checklist: boolean
  bloqueio_motivo: string | null
  km_atual: number | null
}


type TimelineItem = {
  id: string

  categoria:
    | 'evento'
    | 'checklist'
    | 'auditoria'
    | 'ocorrencia'
    | 'motorista'

  titulo: string
  descricao: string | null
  data: string
  km: number | null
  href: string | null

  destaque:
    | 'neutro'
    | 'sucesso'
    | 'atencao'
    | 'critico'
}


const STATUS_OS_LABEL:
Record<
  OrdemResumo['status'],
  string
> = {

  aberta:
    'Pendente',

  triagem:
    'Em análise',

  em_execucao:
    'Em tratamento',

  aguardando_peca:
    'Aguardando peça',

  aguardando_terceiro:
    'Aguardando terceiro',

  aguardando_validacao:
    'Aguardando validação',

  concluida:
    'Concluída',

  cancelada:
    'Cancelada',
}


const PRIORIDADE_LABEL:
Record<
  OrdemResumo['prioridade'],
  string
> = {

  baixa:
    'Baixa',

  media:
    'Média',

  alta:
    'Alta',

  critica:
    'Crítica',
}


function tipoChecklistLabel(
  tipo: string
) {

  const labels:
  Record<
    string,
    string
  > = {

    base:
      'Base',

    saida:
      'Saída',

    retorno:
      'Retorno',
  }


  return (
    labels[tipo] ??
    tipo
  )
}


function formatarMomento(
  data: string
) {

  if (
    /^\d{4}-\d{2}-\d{2}$/
      .test(
        data
      )
  ) {

    return formatarData(
      `${data}T12:00:00`
    )
  }


  return formatarDataHora(
    data
  )
}


function statusOperacionalTone(
  status: string,
  bloqueado: boolean
):
MetricTone {

  if (
    bloqueado ||
    status ===
      'em_oficina'
  ) {

    return 'danger'
  }


  if (
    status ===
    'liberado'
  ) {

    return 'ok'
  }


  if (
    status ===
      'aguardando_envio_oficina' ||
    status ===
      'nao_conformidade_aberta' ||
    status ===
      'aguardando_devolutiva_manutencao'
  ) {

    return 'warn'
  }


  if (
    status ===
      'resolvido_aguardando_validacao' ||
    status ===
      'encaminhado_manutencao'
  ) {

    return 'info'
  }


  return 'neutral'
}


function statusOsTone(
  status:
    OrdemResumo['status']
):
StatusTone {

  if (
    status ===
    'concluida'
  ) {

    return 'ok'
  }


  if (
    status ===
    'cancelada'
  ) {

    return 'idle'
  }


  if (
    status ===
    'em_execucao'
  ) {

    return 'info'
  }


  return 'warn'
}


function prioridadeTone(
  prioridade:
    OrdemResumo['prioridade']
):
StatusTone {

  if (
    prioridade ===
    'critica'
  ) {

    return 'danger'
  }


  if (
    prioridade ===
    'alta'
  ) {

    return 'warn'
  }


  return 'idle'
}


function timelineVisual(
  item:
    TimelineItem
): {
  Icone:
    LucideIcon

  tone:
    StatusTone

  categoria:
    string
} {

  if (
    item.destaque ===
    'critico'
  ) {

    return {
      Icone:
        ShieldAlert,

      tone:
        'danger',

      categoria:
        item.categoria ===
          'ocorrencia'
          ? 'Ocorrência'
          : 'Crítico',
    }
  }


  if (
    item.destaque ===
    'sucesso'
  ) {

    return {
      Icone:
        CheckCircle2,

      tone:
        'ok',

      categoria:
        item.categoria ===
          'motorista'
          ? 'Motorista'
          : 'Concluído',
    }
  }


  if (
    item.destaque ===
    'atencao'
  ) {

    return {
      Icone:
        AlertTriangle,

      tone:
        'warn',

      categoria:
        'Atenção',
    }
  }


  if (
    item.categoria ===
    'checklist'
  ) {

    return {
      Icone:
        ClipboardCheck,

      tone:
        'info',

      categoria:
        'Checklist',
    }
  }


  if (
    item.categoria ===
    'auditoria'
  ) {

    return {
      Icone:
        FileClock,

      tone:
        'info',

      categoria:
        'Auditoria',
    }
  }


  if (
    item.categoria ===
    'ocorrencia'
  ) {

    return {
      Icone:
        AlertTriangle,

      tone:
        'warn',

      categoria:
        'Ocorrência',
    }
  }


  if (
    item.categoria ===
    'motorista'
  ) {

    return {
      Icone:
        User,

      tone:
        'idle',

      categoria:
        'Motorista',
    }
  }


  return {
    Icone:
      Activity,

    tone:
      'idle',

    categoria:
      'Evento',
  }
}


function hrefEventoVida(
  evento:
    EventoVidaRaw
) {

  if (
    !evento.origem_tipo ||
    !evento.origem_id
  ) {

    return null
  }


  const tipo =
    evento.origem_tipo
      .toLowerCase()


  if (
    tipo ===
      'ordem_servico' ||
    tipo ===
      'ordem_trabalho' ||
    tipo ===
      'os'
  ) {

    return `/os/${evento.origem_id}`
  }


  if (
    tipo.startsWith(
      'checklist'
    )
  ) {

    return `/checklists/${evento.origem_id}`
  }


  if (
    tipo.startsWith(
      'auditoria'
    )
  ) {

    return `/auditorias/${evento.origem_id}`
  }


  if (
    tipo.startsWith(
      'ocorrencia'
    )
  ) {

    return `/ocorrencias/${evento.origem_id}`
  }


  return null
}


export async function ProntuarioPainel({
  veiculoId,
}: {
  veiculoId: string
}) {

  const supabase =
    await createClient()


  const [
    veiculoResult,
    eventosResult,
    ordensResult,
    checklistsResult,
    auditoriasResult,
    ocorrenciasResult,
    vinculosResult,
  ] =
    await Promise.all([

      supabase
        .from(
          'veiculos'
        )
        .select(`
          status_operacional,
          bloqueado_checklist,
          bloqueio_motivo,
          km_atual
        `)
        .eq(
          'id',
          veiculoId
        )
        .maybeSingle(),


      supabase
        .from(
          'eventos_vida'
        )
        .select(`
          id,
          tipo_evento,
          titulo,
          descricao,
          origem_tipo,
          origem_id,
          km,
          data_evento
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'data_evento',
          {
            ascending:
              false,
          }
        )
        .limit(
          100
        ),


      supabase
        .from(
          'ordens_trabalho'
        )
        .select(`
          id,
          numero,
          titulo,
          descricao,
          prioridade,
          status,
          bloqueia_veiculo,
          km_abertura,
          prazo_em,
          criado_em
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        )
        .limit(
          100
        ),


      supabase
        .from(
          'checklists'
        )
        .select(`
          id,
          tipo,
          status,
          km,
          data_inicio,
          data_conclusao,
          criado_em
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        )
        .limit(
          50
        ),


      supabase
        .from(
          'auditorias'
        )
        .select(`
          id,
          status,
          km,
          data_inicio,
          data_conclusao,
          criado_em
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        )
        .limit(
          50
        ),


      supabase
        .from(
          'ocorrencias'
        )
        .select(`
          id,
          numero,
          descricao,
          gravidade,
          status,
          bloqueante,
          criado_em
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'criado_em',
          {
            ascending:
              false,
          }
        )
        .limit(
          50
        ),


      supabase
        .from(
          'veiculo_motorista_vinculos'
        )
        .select(`
          id,
          ativo,
          data_inicio,
          motoristas(
            id,
            nome,
            matricula
          )
        `)
        .eq(
          'veiculo_id',
          veiculoId
        )
        .order(
          'data_inicio',
          {
            ascending:
              false,
          }
        )
        .limit(
          50
        ),
    ])


  if (
    veiculoResult.error
  ) {

    console.error(
      'Erro ao carregar estado operacional:',
      veiculoResult.error
    )
  }


  if (
    eventosResult.error
  ) {

    console.error(
      'Erro ao carregar eventos de vida:',
      eventosResult.error
    )
  }


  if (
    ordensResult.error
  ) {

    console.error(
      'Erro ao carregar OS:',
      ordensResult.error
    )
  }


  if (
    checklistsResult.error
  ) {

    console.error(
      'Erro ao carregar checklists:',
      checklistsResult.error
    )
  }


  if (
    auditoriasResult.error
  ) {

    console.error(
      'Erro ao carregar auditorias:',
      auditoriasResult.error
    )
  }


  if (
    ocorrenciasResult.error
  ) {

    console.error(
      'Erro ao carregar ocorrências:',
      ocorrenciasResult.error
    )
  }


  if (
    vinculosResult.error
  ) {

    console.error(
      'Erro ao carregar vínculos de motorista:',
      vinculosResult.error
    )
  }


  const veiculo =
    veiculoResult.data as
      unknown as
      VeiculoOperacional |
      null


  const eventosBrutos =
    (
      eventosResult.data ??
      []
    ) as
      unknown as
      EventoVidaRaw[]


  const eventos =
    consolidarEventosVida(
      eventosBrutos
    )


  const ordens =
    (
      ordensResult.data ??
      []
    ) as
      unknown as
      OrdemResumo[]


  const checklists =
    (
      checklistsResult.data ??
      []
    ) as
      unknown as
      ChecklistRaw[]


  const auditorias =
    (
      auditoriasResult.data ??
      []
    ) as
      unknown as
      AuditoriaRaw[]


  const ocorrencias =
    (
      ocorrenciasResult.data ??
      []
    ) as
      unknown as
      OcorrenciaRaw[]


  const vinculos =
    (
      vinculosResult.data ??
      []
    ) as
      unknown as
      VinculoRaw[]


  /*
   * Consolida regravacoes tecnicas do mesmo motorista.
   * Mantem somente mudancas reais de condutor.
   */
  const vinculosConsolidados =
    [
      ...vinculos,
    ]
      .sort(
        (
          a,
          b
        ) =>
          new Date(
            a.data_inicio
          ).getTime() -
          new Date(
            b.data_inicio
          ).getTime()
      )
      .filter(
        (
          vinculo,
          indice,
          lista
        ) => {

          if (
            indice === 0
          ) {

            return true
          }


          const anterior =
            lista[
              indice -
              1
            ]


          const motoristaAtual =
            vinculo
              .motoristas
              ?.id ??
            null


          const motoristaAnterior =
            anterior
              .motoristas
              ?.id ??
            null


          return (
            motoristaAtual !==
            motoristaAnterior
          )
        }
      )


  const origensV2 =
    new Set<string>(

      eventos
        .map(
          (
            evento
          ) =>
            chaveOrigemVida(
              evento.origem_tipo,
              evento.origem_id
            )
        )
        .filter(
          (
            chave
          ):
            chave is string =>
              Boolean(
                chave
              )
        )
    )


  const timeline:
    TimelineItem[] = [

      ...eventos.map<
        TimelineItem
      >(
        (
          evento
        ) => ({

          id:
            `evento-${evento.id}`,

          categoria:
            'evento',

          titulo:
            evento.titulo,

          descricao:
            evento.descricao,

          data:
            evento.data_evento,

          km:
            evento.km,

          href:
            hrefEventoVida(
              evento
            ),

          destaque:
            evento
              .tipo_evento
              .includes(
                'bloque'
              ) ||
            evento
              .tipo_evento
              .includes(
                'crit'
              )
              ? 'critico'

              : evento
                  .tipo_evento
                  .includes(
                    'libera'
                  ) ||
                evento
                  .tipo_evento
                  .includes(
                    'concl'
                  )
                ? 'sucesso'
                : 'neutro',
        })
      ),


      ...checklists

        .filter(
          (
            checklist
          ) =>
            !origensV2.has(
              chaveOrigemVida(
                'checklist',
                checklist.id
              ) as string
            )
        )

        .map<
          TimelineItem
        >(
          (
            checklist
          ) => ({

            id:
              `checklist-${checklist.id}`,

            categoria:
              'checklist',

            titulo:
              `Checklist ${tipoChecklistLabel(checklist.tipo)}`,

            descricao:
              `Status: ${checklist.status.replaceAll('_', ' ')}`,

            data:
              checklist
                .data_conclusao ??
              checklist
                .data_inicio ??
              checklist
                .criado_em,

            km:
              checklist.km,

            href:
              `/checklists/${checklist.id}`,

            destaque:
              checklist.status ===
                'concluido'
                ? 'sucesso'
                : 'neutro',
          })
        ),


      ...auditorias

        .filter(
          (
            auditoria
          ) =>
            !origensV2.has(
              chaveOrigemVida(
                'auditoria',
                auditoria.id
              ) as string
            )
        )

        .map<
          TimelineItem
        >(
          (
            auditoria
          ) => ({

            id:
              `auditoria-${auditoria.id}`,

            categoria:
              'auditoria',

            titulo:
              'Auditoria do veículo',

            descricao:
              `Status: ${auditoria.status.replaceAll('_', ' ')}`,

            data:
              auditoria
                .data_conclusao ??
              auditoria
                .data_inicio ??
              auditoria
                .criado_em,

            km:
              auditoria.km,

            href:
              `/auditorias/${auditoria.id}`,

            destaque:
              auditoria.status ===
                'concluida'
                ? 'sucesso'
                : 'atencao',
          })
        ),


      ...ocorrencias

        .filter(
          (
            ocorrencia
          ) =>
            !origensV2.has(
              chaveOrigemVida(
                'ocorrencia',
                ocorrencia.id
              ) as string
            )
        )

        .map<
          TimelineItem
        >(
          (
            ocorrencia
          ) => ({

            id:
              `ocorrencia-${ocorrencia.id}`,

            categoria:
              'ocorrencia',

            titulo:
              `Ocorrência #${ocorrencia.numero}`,

            descricao:
              ocorrencia.descricao,

            data:
              ocorrencia.criado_em,

            km:
              null,

            href:
              `/ocorrencias/${ocorrencia.id}`,

            destaque:
              ocorrencia.gravidade ===
                'critica'
                ? 'critico'

                : ocorrencia.gravidade ===
                    'alta'
                  ? 'atencao'
                  : 'neutro',
          })
        ),


      ...vinculosConsolidados
        .map<
          TimelineItem
        >(
          (
            vinculo
          ) => ({

            id:
              `motorista-${vinculo.id}`,

            categoria:
              'motorista',

            titulo:
              vinculo.ativo
                ? 'Motorista atual vinculado'
                : 'Vínculo de motorista',

            descricao:
              vinculo.motoristas
                ? `${vinculo.motoristas.nome} · Matrícula ${vinculo.motoristas.matricula}`
                : 'Motorista não identificado',

            data:
              vinculo.data_inicio,

            km:
              null,

            href:
              null,

            destaque:
              vinculo.ativo
                ? 'sucesso'
                : 'neutro',
          })
        ),
    ]
      .filter(
        (
          item
        ) =>
          Boolean(
            item.data
          )
      )
      .sort(
        (
          a,
          b
        ) =>
          new Date(
            b.data
          ).getTime() -
          new Date(
            a.data
          ).getTime()
      )
      .slice(
        0,
        100
      )


  const ordensAbertas =
    ordens.filter(
      (
        ordem
      ) =>
        ordem.status !==
          'concluida' &&
        ordem.status !==
          'cancelada'
    )


  const ocorrenciasAtivas =
    ocorrencias.filter(
      (
        ocorrencia
      ) =>
        ocorrencia.status !==
          'resolvida' &&
        ocorrencia.status !==
          'cancelada'
    )


  const statusOperacional =
    veiculo
      ?.status_operacional ??
    'não informado'


  const statusOperacionalLabel =
    STATUS_OPERACIONAL_LABEL[
      statusOperacional as
        keyof typeof STATUS_OPERACIONAL_LABEL
    ] ??
    statusOperacional


  return (
    <div className="space-y-4">

      <MetricStrip
        columns={4}
        metrics={[

          {
            label:
              'Status operacional',

            value:
              statusOperacionalLabel,

            description:
              veiculo
                ?.bloqueado_checklist
                ? 'Bloqueio ativo'
                : 'Situação atual',

            tone:
              statusOperacionalTone(
                statusOperacional,
                Boolean(
                  veiculo
                    ?.bloqueado_checklist
                )
              ),

            icon:
              <Activity className="h-4 w-4" />,
          },

          {
            label:
              'OS abertas',

            value:
              ordensAbertas.length,

            description:
              'Pendências operacionais',

            tone:
              ordensAbertas.length > 0
                ? 'warn'
                : 'ok',

            icon:
              <Wrench className="h-4 w-4" />,
          },

          {
            label:
              'Ocorrências ativas',

            value:
              ocorrenciasAtivas.length,

            description:
              'Registros pendentes',

            tone:
              ocorrenciasAtivas.length > 0
                ? 'warn'
                : 'ok',

            icon:
              <AlertTriangle className="h-4 w-4" />,
          },

          {
            label:
              'Eventos consolidados',

            value:
              timeline.length,

            description:
              'Linha de vida carregada',

            tone:
              'neutral',

            icon:
              <History className="h-4 w-4" />,
          },
        ]}
      />


      {
        veiculo
          ?.bloqueado_checklist &&
        (
          <AlertStrip
            tone="danger"
            message={
              veiculo
                .bloqueio_motivo ||
              'Existe uma pendência bloqueante vinculada a este veículo.'
            }
          />
        )
      }


      <div
        className="
          grid grid-cols-1
          gap-4
          xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]
          xl:items-start
        "
      >

        <section
          className="
            overflow-hidden
            rounded-[8px]
            border border-line
            bg-white
          "
        >

          <div
            className="
              flex items-center
              justify-between
              gap-4
              border-b border-line
              px-4 py-3
            "
          >

            <div>

              <h2
                className="
                  text-sm
                  font-semibold
                  text-ink
                "
              >
                Linha de Vida
              </h2>


              <p
                className="
                  mt-0.5
                  text-xs
                  text-ink-muted
                "
              >
                Histórico cronológico consolidado do ativo
              </p>

            </div>


            <span
              className="
                tabular
                text-xs
                text-ink-muted
              "
            >
              {timeline.length} eventos
            </span>

          </div>


          {
            timeline.length ===
            0
              ? (
                  <div
                    className="
                      flex min-h-[260px]
                      flex-col
                      items-center
                      justify-center
                      px-6
                      text-center
                    "
                  >

                    <History
                      className="
                        h-8 w-8
                        text-ink-faint
                      "
                    />


                    <p
                      className="
                        mt-3
                        text-sm
                        font-semibold
                        text-ink-secondary
                      "
                    >
                      Nenhum evento registrado
                    </p>


                    <p
                      className="
                        mt-1
                        text-xs
                        text-ink-muted
                      "
                    >
                      Novos acontecimentos operacionais aparecerão aqui.
                    </p>

                  </div>
                )
              : (
                  <div
                    className="
                      divide-y
                      divide-line-soft
                    "
                  >

                    {
                      timeline.map(
                        (
                          item
                        ) => {

                          const visual =
                            timelineVisual(
                              item
                            )


                          const Icone =
                            visual.Icone


                          const conteudo = (
                            <>

                              <div
                                className="
                                  grid h-8 w-8
                                  shrink-0
                                  place-items-center
                                  rounded-[7px]
                                  border border-line
                                  bg-surface-subtle
                                  text-ink-muted
                                "
                              >
                                <Icone
                                  className="h-4 w-4"
                                  strokeWidth={1.7}
                                />
                              </div>


                              <div
                                className="
                                  min-w-0
                                  flex-1
                                "
                              >

                                <div
                                  className="
                                    flex flex-col
                                    justify-between
                                    gap-1
                                    sm:flex-row
                                    sm:items-start
                                  "
                                >

                                  <div className="min-w-0">

                                    <div
                                      className="
                                        flex flex-wrap
                                        items-center
                                        gap-2
                                      "
                                    >

                                      <StatusDot
                                        tone={
                                          visual.tone
                                        }
                                        className="
                                          text-[10px]
                                          text-ink-muted
                                        "
                                      >
                                        {
                                          visual
                                            .categoria
                                        }
                                      </StatusDot>


                                      <p
                                        className="
                                          text-sm
                                          font-semibold
                                          text-ink
                                        "
                                      >
                                        {item.titulo}
                                      </p>

                                    </div>


                                    {
                                      item.descricao &&
                                      (
                                        <p
                                          className="
                                            mt-1
                                            line-clamp-2
                                            whitespace-pre-line
                                            text-xs
                                            leading-relaxed
                                            text-ink-muted
                                          "
                                        >
                                          {
                                            item.descricao
                                          }
                                        </p>
                                      )
                                    }

                                  </div>


                                  <div
                                    className="
                                      shrink-0
                                      sm:text-right
                                    "
                                  >

                                    <p
                                      className="
                                        tabular
                                        whitespace-nowrap
                                        text-[11px]
                                        font-medium
                                        text-ink-muted
                                      "
                                    >
                                      {
                                        formatarMomento(
                                          item.data
                                        )
                                      }
                                    </p>


                                    {
                                      item.km !==
                                      null &&
                                      (
                                        <p
                                          className="
                                            tabular
                                            mt-0.5
                                            text-[10px]
                                            text-ink-faint
                                          "
                                        >
                                          {
                                            formatarKm(
                                              item.km
                                            )
                                          }
                                        </p>
                                      )
                                    }

                                  </div>

                                </div>

                              </div>

                            </>
                          )


                          if (
                            item.href
                          ) {

                            return (
                              <Link
                                key={
                                  item.id
                                }
                                href={
                                  item.href
                                }
                                className="
                                  flex gap-3
                                  px-4 py-3
                                  transition-colors
                                  hover:bg-surface-subtle
                                "
                              >
                                {conteudo}
                              </Link>
                            )
                          }


                          return (
                            <div
                              key={
                                item.id
                              }
                              className="
                                flex gap-3
                                px-4 py-3
                              "
                            >
                              {conteudo}
                            </div>
                          )
                        }
                      )
                    }

                  </div>
                )
          }

        </section>


        <aside
          className="
            overflow-hidden
            rounded-[8px]
            border border-line
            bg-white
          "
        >

          <div
            className="
              border-b border-line
              px-4 py-3
            "
          >

            <div
              className="
                flex items-center
                justify-between
                gap-3
              "
            >

              <div>

                <h2
                  className="
                    text-sm
                    font-semibold
                    text-ink
                  "
                >
                  Ordens de Serviço
                </h2>


                <p
                  className="
                    mt-0.5
                    text-xs
                    text-ink-muted
                  "
                >
                  Pendências do ativo
                </p>

              </div>


              <span
                className="
                  tabular
                  text-xs
                  font-semibold
                  text-ink-muted
                "
              >
                {
                  ordensAbertas.length
                }
              </span>

            </div>

          </div>


          {
            ordensAbertas.length ===
            0
              ? (
                  <div
                    className="
                      flex min-h-[180px]
                      flex-col
                      items-center
                      justify-center
                      px-5
                      text-center
                    "
                  >

                    <CheckCircle2
                      className="
                        h-7 w-7
                        text-state-ok
                      "
                      strokeWidth={1.5}
                    />


                    <p
                      className="
                        mt-3
                        text-sm
                        font-semibold
                        text-ink-secondary
                      "
                    >
                      Nenhuma OS aberta
                    </p>


                    <p
                      className="
                        mt-1
                        text-xs
                        text-ink-muted
                      "
                    >
                      O ativo não possui Ordem de Serviço pendente.
                    </p>

                  </div>
                )
              : (
                  <div
                    className="
                      divide-y
                      divide-line-soft
                    "
                  >

                    {
                      ordensAbertas
                        .slice(
                          0,
                          8
                        )
                        .map(
                          (
                            ordem
                          ) => (

                            <Link
                              key={
                                ordem.id
                              }
                              href={
                                `/os/${ordem.id}`
                              }
                              className="
                                block
                                px-4 py-3
                                transition-colors
                                hover:bg-surface-subtle
                              "
                            >

                              <div
                                className="
                                  flex items-start
                                  justify-between
                                  gap-3
                                "
                              >

                                <div>

                                  <p
                                    className="
                                      tabular
                                      text-[11px]
                                      font-semibold
                                      text-navy-700
                                    "
                                  >
                                    OS #
                                    {
                                      String(
                                        ordem.numero
                                      )
                                        .padStart(
                                          6,
                                          '0'
                                        )
                                    }
                                  </p>


                                  <p
                                    className="
                                      mt-1
                                      line-clamp-2
                                      text-sm
                                      font-semibold
                                      text-ink
                                    "
                                  >
                                    {
                                      ordem.titulo
                                    }
                                  </p>

                                </div>


                                {
                                  ordem
                                    .bloqueia_veiculo &&
                                  (
                                    <ShieldAlert
                                      className="
                                        h-4 w-4
                                        shrink-0
                                        text-state-danger
                                      "
                                    />
                                  )
                                }

                              </div>


                              <div
                                className="
                                  mt-2
                                  flex flex-wrap
                                  items-center
                                  gap-x-4
                                  gap-y-1
                                "
                              >

                                <StatusDot
                                  tone={
                                    statusOsTone(
                                      ordem.status
                                    )
                                  }
                                  className="text-xs"
                                >
                                  {
                                    STATUS_OS_LABEL[
                                      ordem.status
                                    ]
                                  }
                                </StatusDot>


                                <StatusDot
                                  tone={
                                    prioridadeTone(
                                      ordem.prioridade
                                    )
                                  }
                                  className="text-xs"
                                >
                                  {
                                    PRIORIDADE_LABEL[
                                      ordem.prioridade
                                    ]
                                  }
                                </StatusDot>

                              </div>


                              <div
                                className="
                                  mt-2
                                  flex items-center
                                  justify-between
                                  gap-2
                                  text-[10px]
                                  text-ink-faint
                                "
                              >

                                <span className="tabular">
                                  {
                                    formatarDataHora(
                                      ordem.criado_em
                                    )
                                  }
                                </span>


                                {
                                  ordem
                                    .km_abertura !==
                                    null &&
                                  (
                                    <span className="tabular">
                                      {
                                        formatarKm(
                                          ordem
                                            .km_abertura
                                        )
                                      }
                                    </span>
                                  )
                                }

                              </div>

                            </Link>
                          )
                        )
                    }

                  </div>
                )
          }

        </aside>

      </div>

    </div>
  )
}
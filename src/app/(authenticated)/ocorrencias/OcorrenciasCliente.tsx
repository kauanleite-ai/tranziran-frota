'use client'

import {
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  XCircle,
} from 'lucide-react'

import {
  DataTable,
  type Column,
} from '@/components/system/ui/DataTable'

import {
  EmptyState,
} from '@/components/system/ui/EmptyState'

import {
  FilterBar,
} from '@/components/system/layout/FilterBar'

import {
  MetricStrip,
} from '@/components/system/ui/MetricStrip'

import {
  Pagination,
} from '@/components/system/ui/Pagination'

import {
  RowAction,
} from '@/components/system/ui/RowAction'

import {
  StatusDot,
  type StatusTone,
} from '@/components/system/ui/StatusDot'

import {
  GRAVIDADE_LABEL,
  RESPONSAVEL_OCORRENCIA_LABEL,
  STATUS_OCORRENCIA_LABEL,
  STATUS_TRATATIVA_LABEL,
  TIPO_VEICULO_LABEL,
} from '@/lib/constants'

import {
  diasAteVencer,
  formatarData,
} from '@/utils'


type Ocorrencia = {
  id: string
  numero: number
  descricao: string
  gravidade: string
  responsavel: string
  prazo: string | null
  status: string
  criado_em: string
  data_resolucao: string | null

  veiculos:
    {
      id: string
      placa: string
      codigo_frota: string | null
      tipo: string
    } |
    null

  checklist_items:
    {
      id: string
      nome: string
    } |
    null

  status_tratativa?: string | null
  email_status?: string | null
  email_enviado_em?: string | null
  bloqueante?: boolean | null
}


interface Props {
  ocorrenciasIniciais:
    Ocorrencia[]

  contadores: {
    abertas: number
    criticas: number
    emAnalise: number
    aguardando: number
  }
}


const PAGE_SIZE =
  16


const STATUS_OCORRENCIA_ENCERRADOS = [
  'resolvida',
  'reprovada',
  'cancelada',
]


const STATUS_TRATATIVA_ENCERRADOS = [
  'validada_liberada',
  'liberado_apos_validacao',
  'liberada_apos_validacao',
  'cancelada',
]


function getStatusPrincipal(
  ocorrencia:
    Ocorrencia
) {

  return (
    ocorrencia
      .status_tratativa ||
    ocorrencia.status
  )
}


function isEncerrada(
  ocorrencia:
    Ocorrencia
) {

  const statusPrincipal =
    getStatusPrincipal(
      ocorrencia
    )


  return (
    STATUS_OCORRENCIA_ENCERRADOS
      .includes(
        ocorrencia.status
      ) ||
    STATUS_TRATATIVA_ENCERRADOS
      .includes(
        statusPrincipal
      )
  )
}


function isAtiva(
  ocorrencia:
    Ocorrencia
) {

  return !isEncerrada(
    ocorrencia
  )
}


function statusLegivel(
  ocorrencia:
    Ocorrencia
) {

  const statusPrincipal =
    getStatusPrincipal(
      ocorrencia
    )


  if (
    ocorrencia
      .status_tratativa
  ) {

    return (
      STATUS_TRATATIVA_LABEL[
        ocorrencia.status_tratativa as
          keyof typeof STATUS_TRATATIVA_LABEL
      ] ??
      statusPrincipal
    )
  }


  return (
    STATUS_OCORRENCIA_LABEL[
      ocorrencia.status as
        keyof typeof STATUS_OCORRENCIA_LABEL
    ] ??
    statusPrincipal
  )
}


function gravidadeTone(
  gravidade: string
):
StatusTone {

  if (
    gravidade ===
    'critica'
  ) {

    return 'danger'
  }


  if (
    gravidade ===
      'alta' ||
    gravidade ===
      'media'
  ) {

    return 'warn'
  }


  return 'idle'
}


function statusTone(
  ocorrencia:
    Ocorrencia
):
StatusTone {

  if (
    isEncerrada(
      ocorrencia
    )
  ) {

    return 'ok'
  }


  const status =
    getStatusPrincipal(
      ocorrencia
    )


  if (
    status ===
      'nao_conformidade_aberta' ||
    ocorrencia.status ===
      'aberta'
  ) {

    return 'danger'
  }


  if (
    status ===
      'em_oficina' ||
    status ===
      'encaminhado_manutencao'
  ) {

    return 'info'
  }


  return 'warn'
}


function emailTone(
  status:
    string |
    null |
    undefined
):
StatusTone {

  if (
    status ===
    'enviado'
  ) {

    return 'ok'
  }


  if (
    status ===
    'erro'
  ) {

    return 'danger'
  }


  return 'idle'
}


function emailLabel(
  status:
    string |
    null |
    undefined
) {

  if (
    status ===
    'enviado'
  ) {

    return 'Enviado'
  }


  if (
    status ===
    'erro'
  ) {

    return 'Erro'
  }


  return 'Não enviado'
}


function prazoRender(
  ocorrencia:
    Ocorrencia
):
ReactNode {

  if (
    !ocorrencia.prazo
  ) {

    return (
      <span className="text-ink-faint">
        —
      </span>
    )
  }


  const dias =
    diasAteVencer(
      ocorrencia.prazo
    )


  if (
    dias === null
  ) {

    return (
      <span
        className="
          tabular
          text-xs
          text-ink-muted
        "
      >
        {
          formatarData(
            ocorrencia.prazo
          )
        }
      </span>
    )
  }


  if (
    dias < 0
  ) {

    return (
      <StatusDot tone="danger">
        {
          Math.abs(
            dias
          )
        }d vencido
      </StatusDot>
    )
  }


  if (
    dias <= 2
  ) {

    return (
      <StatusDot tone="danger">
        {dias}d
      </StatusDot>
    )
  }


  if (
    dias <= 7
  ) {

    return (
      <StatusDot tone="warn">
        {dias}d
      </StatusDot>
    )
  }


  return (
    <span
      className="
        tabular
        text-xs
        text-ink-muted
      "
    >
      {
        formatarData(
          ocorrencia.prazo
        )
      }
    </span>
  )
}


const statusOptions = [

  {
    value:
      '',

    label:
      'Todos os status',
  },

  ...Object.entries(
    STATUS_OCORRENCIA_LABEL
  )
    .map(
      (
        [
          value,
          label,
        ]
      ) => ({
        value,
        label,
      })
    ),

  ...Object.entries(
    STATUS_TRATATIVA_LABEL
  )
    .map(
      (
        [
          value,
          label,
        ]
      ) => ({
        value,
        label,
      })
    ),
]


const gravidadeOptions = [

  {
    value:
      '',

    label:
      'Toda gravidade',
  },

  ...Object.entries(
    GRAVIDADE_LABEL
  )
    .map(
      (
        [
          value,
          label,
        ]
      ) => ({
        value,
        label,
      })
    ),
]


const responsavelOptions = [

  {
    value:
      '',

    label:
      'Todos responsáveis',
  },

  ...Object.entries(
    RESPONSAVEL_OCORRENCIA_LABEL
  )
    .map(
      (
        [
          value,
          label,
        ]
      ) => ({
        value,
        label,
      })
    ),
]


export function OcorrenciasCliente({
  ocorrenciasIniciais,
}: Props) {

  const router =
    useRouter()


  const [
    busca,
    setBusca,
  ] =
    useState('')


  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState('')


  const [
    filtroGravidade,
    setFiltroGravidade,
  ] =
    useState('')


  const [
    filtroResponsavel,
    setFiltroResponsavel,
  ] =
    useState('')


  const [
    pageAtivas,
    setPageAtivas,
  ] =
    useState(1)


  const [
    pageEncerradas,
    setPageEncerradas,
  ] =
    useState(1)


  const contadoresTela =
    useMemo(
      () => {

        const ativas =
          ocorrenciasIniciais
            .filter(
              isAtiva
            )


        return {

          abertas:
            ativas.length,

          criticas:
            ativas.filter(
              (
                ocorrencia
              ) =>
                ocorrencia
                  .gravidade ===
                'critica'
            ).length,

          emAnalise:
            ativas.filter(
              (
                ocorrencia
              ) => {

                const statusPrincipal =
                  getStatusPrincipal(
                    ocorrencia
                  )


                return (
                  ocorrencia.status ===
                    'em_analise' ||
                  statusPrincipal ===
                    'em_analise_manutencao'
                )
              }
            ).length,

          aguardando:
            ativas.filter(
              (
                ocorrencia
              ) => {

                const statusPrincipal =
                  getStatusPrincipal(
                    ocorrencia
                  )


                return (
                  ocorrencia.status ===
                    'aguardando_manutencao' ||
                  statusPrincipal ===
                    'encaminhado_manutencao' ||
                  statusPrincipal ===
                    'aguardando_devolutiva_manutencao' ||
                  statusPrincipal ===
                    'aguardando_envio_oficina'
                )
              }
            ).length,
        }
      },
      [
        ocorrenciasIniciais,
      ]
    )


  const filtradas =
    useMemo(
      () => {

        return ocorrenciasIniciais
          .filter(
            (
              ocorrencia
            ) => {

              const termo =
                busca
                  .toLowerCase()
                  .trim()


              const statusPrincipal =
                getStatusPrincipal(
                  ocorrencia
                )


              const matchBusca =
                !termo ||
                ocorrencia
                  .descricao
                  .toLowerCase()
                  .includes(
                    termo
                  ) ||
                (
                  ocorrencia
                    .veiculos
                    ?.placa ??
                  ''
                )
                  .toLowerCase()
                  .includes(
                    termo
                  ) ||
                (
                  ocorrencia
                    .veiculos
                    ?.codigo_frota ??
                  ''
                )
                  .toLowerCase()
                  .includes(
                    termo
                  ) ||
                (
                  ocorrencia
                    .checklist_items
                    ?.nome ??
                  ''
                )
                  .toLowerCase()
                  .includes(
                    termo
                  ) ||
                String(
                  ocorrencia.numero
                )
                  .includes(
                    termo
                  )


              const matchStatus =
                !filtroStatus ||
                ocorrencia.status ===
                  filtroStatus ||
                ocorrencia
                  .status_tratativa ===
                  filtroStatus ||
                statusPrincipal ===
                  filtroStatus


              const matchGravidade =
                !filtroGravidade ||
                ocorrencia.gravidade ===
                  filtroGravidade


              const matchResponsavel =
                !filtroResponsavel ||
                ocorrencia.responsavel ===
                  filtroResponsavel


              return (
                matchBusca &&
                matchStatus &&
                matchGravidade &&
                matchResponsavel
              )
            }
          )
      },
      [
        ocorrenciasIniciais,
        busca,
        filtroStatus,
        filtroGravidade,
        filtroResponsavel,
      ]
    )


  const ocorrenciasAtivas =
    useMemo(
      () =>
        filtradas.filter(
          isAtiva
        ),
      [
        filtradas,
      ]
    )


  const ocorrenciasEncerradas =
    useMemo(
      () =>
        filtradas.filter(
          isEncerrada
        ),
      [
        filtradas,
      ]
    )


  const ativasPagina =
    useMemo(
      () => {

        const inicio =
          (
            pageAtivas -
            1
          ) *
          PAGE_SIZE


        return ocorrenciasAtivas
          .slice(
            inicio,
            inicio +
              PAGE_SIZE
          )
      },
      [
        ocorrenciasAtivas,
        pageAtivas,
      ]
    )


  const encerradasPagina =
    useMemo(
      () => {

        const inicio =
          (
            pageEncerradas -
            1
          ) *
          PAGE_SIZE


        return ocorrenciasEncerradas
          .slice(
            inicio,
            inicio +
              PAGE_SIZE
          )
      },
      [
        ocorrenciasEncerradas,
        pageEncerradas,
      ]
    )


  function resetPages() {

    setPageAtivas(
      1
    )

    setPageEncerradas(
      1
    )
  }


  function limparFiltros() {

    setBusca(
      ''
    )

    setFiltroStatus(
      ''
    )

    setFiltroGravidade(
      ''
    )

    setFiltroResponsavel(
      ''
    )

    resetPages()
  }


  const columnsAtivas:
    Column<Ocorrencia>[] =
    [

      {
        key:
          'numero',

        header:
          'Ocorrência',

        width:
          'w-[105px]',

        render:
          (
            ocorrencia
          ) => (

            <div>

              <p
                className="
                  tabular
                  font-semibold
                  text-navy-700
                "
              >
                #
                {
                  String(
                    ocorrencia.numero
                  )
                    .padStart(
                      5,
                      '0'
                    )
                }
              </p>


              {
                ocorrencia
                  .bloqueante &&
                (
                  <p
                    className="
                      mt-0.5
                      text-[10px]
                      font-medium
                      text-state-danger
                    "
                  >
                    Bloqueante
                  </p>
                )
              }

            </div>
          ),
      },


      {
        key:
          'gravidade',

        header:
          'Gravidade',

        width:
          'w-[120px]',

        render:
          (
            ocorrencia
          ) => (

            <StatusDot
              tone={
                gravidadeTone(
                  ocorrencia
                    .gravidade
                )
              }
            >
              {
                GRAVIDADE_LABEL[
                  ocorrencia.gravidade as
                    keyof typeof GRAVIDADE_LABEL
                ] ??
                ocorrencia.gravidade
              }
            </StatusDot>
          ),
      },


      {
        key:
          'veiculo',

        header:
          'Veículo',

        width:
          'w-[135px]',

        render:
          (
            ocorrencia
          ) => (

            <div>

              <p
                className="
                  tabular
                  font-semibold
                  text-ink
                "
              >
                {
                  ocorrencia
                    .veiculos
                    ?.placa ??
                  '—'
                }
              </p>


              <p
                className="
                  text-[10px]
                  text-ink-faint
                "
              >
                {
                  TIPO_VEICULO_LABEL[
                    ocorrencia
                      .veiculos
                      ?.tipo as
                      keyof typeof TIPO_VEICULO_LABEL
                  ] ??
                  '—'
                }
              </p>

            </div>
          ),
      },


      {
        key:
          'problema',

        header:
          'Problema',

        width:
          'min-w-[250px]',

        render:
          (
            ocorrencia
          ) => (

            <div
              className="
                max-w-[360px]
              "
            >

              <p
                className="
                  truncate
                  text-sm
                  font-medium
                  text-ink-secondary
                "
              >
                {
                  ocorrencia
                    .checklist_items
                    ?.nome ??
                  'Item não identificado'
                }
              </p>


              <p
                className="
                  mt-0.5
                  truncate
                  text-[10px]
                  text-ink-muted
                "
              >
                {
                  ocorrencia
                    .descricao
                }
              </p>

            </div>
          ),
      },


      {
        key:
          'status',

        header:
          'Status',

        width:
          'w-[180px]',

        render:
          (
            ocorrencia
          ) => (

            <StatusDot
              tone={
                statusTone(
                  ocorrencia
                )
              }
            >
              {
                statusLegivel(
                  ocorrencia
                )
              }
            </StatusDot>
          ),
      },


      {
        key:
          'email',

        header:
          'E-mail',

        width:
          'w-[115px]',

        render:
          (
            ocorrencia
          ) => (

            <StatusDot
              tone={
                emailTone(
                  ocorrencia
                    .email_status
                )
              }
            >
              {
                emailLabel(
                  ocorrencia
                    .email_status
                )
              }
            </StatusDot>
          ),
      },


      {
        key:
          'responsavel',

        header:
          'Responsável',

        width:
          'w-[150px]',

        render:
          (
            ocorrencia
          ) => (

            <span className="text-ink-muted">
              {
                RESPONSAVEL_OCORRENCIA_LABEL[
                  ocorrencia.responsavel as
                    keyof typeof RESPONSAVEL_OCORRENCIA_LABEL
                ] ??
                ocorrencia.responsavel ??
                '—'
              }
            </span>
          ),
      },


      {
        key:
          'prazo',

        header:
          'Prazo',

        width:
          'w-[120px]',

        render:
          prazoRender,
      },


      {
        key:
          'abertura',

        header:
          'Abertura',

        width:
          'w-[125px]',

        render:
          (
            ocorrencia
          ) => (

            <span
              className="
                tabular
                text-xs
                text-ink-muted
              "
            >
              {
                formatarData(
                  ocorrencia.criado_em
                )
              }
            </span>
          ),
      },
    ]


  const columnsEncerradas:
    Column<Ocorrencia>[] =
    [

      {
        key:
          'numero',

        header:
          'Ocorrência',

        width:
          'w-[105px]',

        render:
          (
            ocorrencia
          ) => (

            <span
              className="
                tabular
                font-semibold
                text-navy-700
              "
            >
              #
              {
                String(
                  ocorrencia.numero
                )
                  .padStart(
                    5,
                    '0'
                  )
              }
            </span>
          ),
      },


      {
        key:
          'veiculo',

        header:
          'Veículo',

        width:
          'w-[135px]',

        render:
          (
            ocorrencia
          ) => (

            <span
              className="
                tabular
                font-semibold
                text-ink
              "
            >
              {
                ocorrencia
                  .veiculos
                  ?.placa ??
                '—'
              }
            </span>
          ),
      },


      {
        key:
          'item',

        header:
          'Item',

        width:
          'min-w-[220px]',

        render:
          (
            ocorrencia
          ) => (

            <span className="text-ink-secondary">
              {
                ocorrencia
                  .checklist_items
                  ?.nome ??
                '—'
              }
            </span>
          ),
      },


      {
        key:
          'gravidade',

        header:
          'Gravidade',

        width:
          'w-[120px]',

        render:
          (
            ocorrencia
          ) => (

            <StatusDot
              tone={
                gravidadeTone(
                  ocorrencia
                    .gravidade
                )
              }
            >
              {
                GRAVIDADE_LABEL[
                  ocorrencia.gravidade as
                    keyof typeof GRAVIDADE_LABEL
                ] ??
                ocorrencia.gravidade
              }
            </StatusDot>
          ),
      },


      {
        key:
          'status',

        header:
          'Status',

        width:
          'w-[180px]',

        render:
          (
            ocorrencia
          ) => (

            <StatusDot
              tone="ok"
            >
              {
                statusLegivel(
                  ocorrencia
                )
              }
            </StatusDot>
          ),
      },


      {
        key:
          'encerrada',

        header:
          'Encerrada em',

        width:
          'w-[135px]',

        render:
          (
            ocorrencia
          ) => (

            <span
              className="
                tabular
                text-xs
                text-ink-muted
              "
            >
              {
                formatarData(
                  ocorrencia
                    .data_resolucao ??
                  ocorrencia
                    .criado_em
                )
              }
            </span>
          ),
      },
    ]


  return (
    <div
      className="
        flex-1 space-y-4
        bg-surface-muted
        p-5
      "
    >

      <MetricStrip
        columns={4}
        metrics={[

          {
            label:
              'Abertas',

            value:
              contadoresTela
                .abertas,

            description:
              'Pendências ativas',

            tone:
              contadoresTela
                .abertas > 0
                ? 'warn'
                : 'ok',

            icon:
              <AlertTriangle className="h-4 w-4" />,
          },

          {
            label:
              'Críticas',

            value:
              contadoresTela
                .criticas,

            description:
              'Ação imediata',

            tone:
              contadoresTela
                .criticas > 0
                ? 'danger'
                : 'ok',

            icon:
              <XCircle className="h-4 w-4" />,
          },

          {
            label:
              'Em análise',

            value:
              contadoresTela
                .emAnalise,

            description:
              'Avaliação em andamento',

            tone:
              contadoresTela
                .emAnalise > 0
                ? 'warn'
                : 'neutral',

            icon:
              <Eye className="h-4 w-4" />,
          },

          {
            label:
              'Aguardando',

            value:
              contadoresTela
                .aguardando,

            description:
              'Retorno / manutenção',

            tone:
              contadoresTela
                .aguardando > 0
                ? 'warn'
                : 'neutral',

            icon:
              <Clock className="h-4 w-4" />,
          },
        ]}
      />


      <section
        className="
          overflow-hidden
          rounded-[8px]
          border border-line
          bg-white
        "
      >

        <FilterBar
          searchValue={
            busca
          }
          onSearchChange={
            (
              valor
            ) => {

              setBusca(
                valor
              )

              resetPages()
            }
          }
          searchPlaceholder="Buscar placa, item, descrição ou número..."
          resultCount={
            filtradas.length
          }
          filters={

            <div
              className="
                flex flex-wrap
                items-center
                gap-2
              "
            >

              <select
                value={
                  filtroStatus
                }
                onChange={
                  (
                    event
                  ) => {

                    setFiltroStatus(
                      event
                        .target
                        .value
                    )

                    resetPages()
                  }
                }
                className="
                  trz-r3-filter-select
                  w-[190px]
                "
                aria-label="Status"
              >

                {
                  statusOptions.map(
                    (
                      opcao,
                      index
                    ) => (

                      <option
                        key={
                          `${opcao.value}-${index}`
                        }
                        value={
                          opcao.value
                        }
                      >
                        {
                          opcao.label
                        }
                      </option>
                    )
                  )
                }

              </select>


              <select
                value={
                  filtroGravidade
                }
                onChange={
                  (
                    event
                  ) => {

                    setFiltroGravidade(
                      event
                        .target
                        .value
                    )

                    resetPages()
                  }
                }
                className="
                  trz-r3-filter-select
                  w-[155px]
                "
                aria-label="Gravidade"
              >

                {
                  gravidadeOptions.map(
                    (
                      opcao
                    ) => (

                      <option
                        key={
                          opcao.value
                        }
                        value={
                          opcao.value
                        }
                      >
                        {
                          opcao.label
                        }
                      </option>
                    )
                  )
                }

              </select>


              <select
                value={
                  filtroResponsavel
                }
                onChange={
                  (
                    event
                  ) => {

                    setFiltroResponsavel(
                      event
                        .target
                        .value
                    )

                    resetPages()
                  }
                }
                className="
                  trz-r3-filter-select
                  w-[180px]
                "
                aria-label="Responsável"
              >

                {
                  responsavelOptions.map(
                    (
                      opcao
                    ) => (

                      <option
                        key={
                          opcao.value
                        }
                        value={
                          opcao.value
                        }
                      >
                        {
                          opcao.label
                        }
                      </option>
                    )
                  )
                }

              </select>


              {
                (
                  busca ||
                  filtroStatus ||
                  filtroGravidade ||
                  filtroResponsavel
                ) &&
                (
                  <button
                    type="button"
                    onClick={
                      limparFiltros
                    }
                    className="
                      flex h-9
                      items-center
                      gap-1.5
                      rounded-[6px]
                      px-2
                      text-xs
                      font-medium
                      text-ink-muted
                      hover:bg-surface-subtle
                      hover:text-ink
                    "
                  >

                    <Filter className="h-3.5 w-3.5" />

                    Limpar

                  </button>
                )
              }

            </div>
          }
        />

      </section>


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
            gap-3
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
              Pendências em tratamento
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-ink-muted
              "
            >
              Ocorrências que ainda exigem acompanhamento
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
              ocorrenciasAtivas
                .length
            }
          </span>

        </div>


        <DataTable
          columns={
            columnsAtivas
          }
          rows={
            ativasPagina
          }
          rowKey={
            (
              ocorrencia
            ) =>
              ocorrencia.id
          }
          onRowClick={
            (
              ocorrencia
            ) =>
              router.push(
                `/ocorrencias/${ocorrencia.id}`
              )
          }
          empty={

            <EmptyState
              icon={
                <CheckCircle2 className="h-8 w-8" />
              }
              title="Nenhuma pendência em tratamento"
              description="Não há ocorrências ativas para os filtros informados."
            />
          }
          actions={
            (
              ocorrencia
            ) => (

              <RowAction
                label="Abrir ocorrência"
                icon={
                  <Eye className="h-4 w-4" />
                }
                onClick={() =>
                  router.push(
                    `/ocorrencias/${ocorrencia.id}`
                  )
                }
              />
            )
          }
          footer={

            <Pagination
              page={
                pageAtivas
              }
              pageSize={
                PAGE_SIZE
              }
              total={
                ocorrenciasAtivas
                  .length
              }
              onPageChange={
                setPageAtivas
              }
            />
          }
        />

      </section>


      {
        ocorrenciasEncerradas
          .length > 0 &&
        (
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
                gap-3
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
                  Encerradas
                </h2>


                <p
                  className="
                    mt-0.5
                    text-xs
                    text-ink-muted
                  "
                >
                  Histórico de ocorrências já finalizadas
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
                  ocorrenciasEncerradas
                    .length
                }
              </span>

            </div>


            <DataTable
              columns={
                columnsEncerradas
              }
              rows={
                encerradasPagina
              }
              rowKey={
                (
                  ocorrencia
                ) =>
                  ocorrencia.id
              }
              onRowClick={
                (
                  ocorrencia
                ) =>
                  router.push(
                    `/ocorrencias/${ocorrencia.id}`
                  )
              }
              actions={
                (
                  ocorrencia
                ) => (

                  <RowAction
                    label="Abrir ocorrência"
                    icon={
                      <Eye className="h-4 w-4" />
                    }
                    onClick={() =>
                      router.push(
                        `/ocorrencias/${ocorrencia.id}`
                      )
                    }
                  />
                )
              }
              footer={

                <Pagination
                  page={
                    pageEncerradas
                  }
                  pageSize={
                    PAGE_SIZE
                  }
                  total={
                    ocorrenciasEncerradas
                      .length
                  }
                  onPageChange={
                    setPageEncerradas
                  }
                />
              }
            />

          </section>
        )
      }

    </div>
  )
}
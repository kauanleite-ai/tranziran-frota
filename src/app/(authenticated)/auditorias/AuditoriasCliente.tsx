'use client'

import {
  useMemo,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  CheckCircle2,
  Clock,
  Play,
  Search,
} from 'lucide-react'

import {
  AlertStrip,
} from '@/components/system/ui/AlertStrip'

import {
  Button,
} from '@/components/system/ui/Button'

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
  StatusDot,
} from '@/components/system/ui/StatusDot'

import {
  TIPO_VEICULO_LABEL,
} from '@/lib/constants'

import {
  diasAteVencer,
  formatarData,
  formatarDataHora,
} from '@/utils'


type Agendamento = {
  id: string
  data_agendada: string
  status: string
  auditoria_id: string | null

  veiculos:
    {
      id: string
      placa: string
      codigo_frota: string | null
      tipo: string
      km_atual: number | null

      empresas:
        {
          nome: string
        } |
        null

      unidades:
        {
          nome: string
        } |
        null
    } |
    null
}


type AuditoriaHistorico = {
  id: string
  status: string
  km: number | null
  data_inicio: string
  data_conclusao: string | null

  veiculos:
    {
      id: string
      placa: string
      codigo_frota: string | null
      tipo: string
    } |
    null

  motoristas:
    {
      id: string
      nome: string
    } |
    null
}


interface Props {
  agendamentosIniciais: Agendamento[]
  historicoIniciais: AuditoriaHistorico[]
}


const PAGE_SIZE =
  18


export function AuditoriasCliente({
  agendamentosIniciais,
  historicoIniciais,
}: Props) {

  const router =
    useRouter()


  const [
    busca,
    setBusca,
  ] =
    useState('')


  const [
    page,
    setPage,
  ] =
    useState(1)


  const vencidas =
    useMemo(
      () =>
        agendamentosIniciais
          .filter(
            (
              item
            ) =>
              item.status ===
              'vencida'
          ),
      [
        agendamentosIniciais,
      ]
    )


  const pendentes =
    useMemo(
      () =>
        agendamentosIniciais
          .filter(
            (
              item
            ) =>
              item.status ===
              'pendente'
          ),
      [
        agendamentosIniciais,
      ]
    )


  const historicoFiltrado =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return historicoIniciais
          .filter(
            (
              auditoria
            ) =>
              !termo ||
              (
                auditoria
                  .veiculos
                  ?.placa ??
                ''
              )
                .toLocaleLowerCase(
                  'pt-BR'
                )
                .includes(
                  termo
                ) ||
              (
                auditoria
                  .motoristas
                  ?.nome ??
                ''
              )
                .toLocaleLowerCase(
                  'pt-BR'
                )
                .includes(
                  termo
                )
          )
      },
      [
        busca,
        historicoIniciais,
      ]
    )


  const historicoPagina =
    useMemo(
      () => {

        const inicio =
          (
            page -
            1
          ) *
          PAGE_SIZE


        return historicoFiltrado
          .slice(
            inicio,
            inicio +
              PAGE_SIZE
          )
      },
      [
        historicoFiltrado,
        page,
      ]
    )


  const columns:
    Column<AuditoriaHistorico>[] =
    [

      {
        key:
          'veiculo',

        header:
          'Veículo',

        width:
          'w-[145px]',

        render:
          (
            auditoria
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
                  auditoria
                    .veiculos
                    ?.placa ??
                  '—'
                }
              </p>


              {
                auditoria
                  .veiculos
                  ?.codigo_frota &&
                (
                  <p
                    className="
                      tabular
                      text-[10px]
                      text-ink-faint
                    "
                  >
                    Frota{' '}
                    {
                      auditoria
                        .veiculos
                        .codigo_frota
                    }
                  </p>
                )
              }

            </div>
          ),
      },


      {
        key:
          'motorista',

        header:
          'Motorista',

        width:
          'min-w-[200px]',

        render:
          (
            auditoria
          ) => (

            <span className="text-ink-secondary">
              {
                auditoria
                  .motoristas
                  ?.nome ??
                '—'
              }
            </span>
          ),
      },


      {
        key:
          'km',

        header:
          'KM',

        align:
          'right',

        width:
          'w-[120px]',

        render:
          (
            auditoria
          ) => (

            <span className="tabular">
              {
                auditoria.km
                  ? auditoria.km
                      .toLocaleString(
                        'pt-BR'
                      )
                  : '—'
              }
            </span>
          ),
      },


      {
        key:
          'status',

        header:
          'Status',

        width:
          'w-[145px]',

        render:
          (
            auditoria
          ) => (

            <StatusDot
              tone={
                auditoria.status ===
                'concluida'
                  ? 'ok'
                  : 'warn'
              }
            >
              {
                auditoria.status ===
                'concluida'
                  ? 'Concluída'
                  : 'Em andamento'
              }
            </StatusDot>
          ),
      },


      {
        key:
          'data',

        header:
          'Realizada em',

        width:
          'w-[175px]',

        render:
          (
            auditoria
          ) => (

            <span
              className="
                tabular
                text-ink-muted
              "
            >
              {
                formatarDataHora(
                  auditoria
                    .data_conclusao ??
                  auditoria
                    .data_inicio
                )
              }
            </span>
          ),
      },


      {
        key:
          'tipo',

        header:
          'Tipo',

        width:
          'w-[145px]',

        render:
          (
            auditoria
          ) => (

            <span className="text-ink-muted">
              {
                TIPO_VEICULO_LABEL[
                  auditoria
                    .veiculos
                    ?.tipo as
                    keyof typeof TIPO_VEICULO_LABEL
                ] ??
                '—'
              }
            </span>
          ),
      },
    ]


  return (
    <div
      className="
        flex min-h-0 flex-1
        flex-col
        bg-surface-muted
        p-5
      "
    >

      <MetricStrip
        columns={3}
        metrics={[

          {
            label:
              'Pendentes',

            value:
              pendentes.length,

            description:
              'Dentro do prazo',

            tone:
              pendentes.length > 0
                ? 'warn'
                : 'ok',

            icon:
              <Clock className="h-4 w-4" />,
          },

          {
            label:
              'Vencidas',

            value:
              vencidas.length,

            description:
              'Exigem ação',

            tone:
              vencidas.length > 0
                ? 'danger'
                : 'ok',
          },

          {
            label:
              'Realizadas',

            value:
              historicoIniciais
                .length,

            description:
              'Histórico consolidado',

            tone:
              'neutral',

            icon:
              <CheckCircle2 className="h-4 w-4" />,
          },
        ]}
      />


      {
        vencidas.length > 0 &&
        (
          <div className="mt-4">

            <AlertStrip
              tone="danger"
              message={`${vencidas.length} auditoria(s) estão vencidas e precisam ser realizadas.`}
            />

          </div>
        )
      }


      {
        agendamentosIniciais
          .length === 0
          ? (
              <div
                className="
                  mt-4
                  rounded-[8px]
                  border border-line
                  bg-white
                "
              >

                <EmptyState
                  icon={
                    <CheckCircle2 className="h-8 w-8" />
                  }
                  title="Nenhuma auditoria pendente"
                  description="Todas as auditorias estão em dia."
                />

              </div>
            )
          : (
              <section
                className="
                  mt-4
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
                      Agenda de auditorias
                    </h2>


                    <p
                      className="
                        mt-0.5
                        text-xs
                        text-ink-muted
                      "
                    >
                      Auditorias pendentes e vencidas
                    </p>

                  </div>

                </div>


                <div className="divide-y divide-line-soft">

                  {
                    [
                      ...vencidas,
                      ...pendentes,
                    ]
                      .slice(
                        0,
                        20
                      )
                      .map(
                        (
                          agendamento
                        ) => {

                          const dias =
                            diasAteVencer(
                              agendamento
                                .data_agendada
                            )


                          const vencida =
                            agendamento
                              .status ===
                            'vencida'


                          const urgente =
                            !vencida &&
                            (
                              dias ??
                              999
                            ) <= 3


                          return (
                            <div
                              key={
                                agendamento.id
                              }
                              className="
                                flex flex-wrap
                                items-center
                                gap-4
                                px-4 py-3
                              "
                            >

                              <div
                                className="
                                  min-w-[130px]
                                "
                              >

                                <p
                                  className="
                                    tabular
                                    font-semibold
                                    text-ink
                                  "
                                >
                                  {
                                    agendamento
                                      .veiculos
                                      ?.placa ??
                                    '—'
                                  }
                                </p>


                                <p
                                  className="
                                    text-[10px]
                                    text-ink-muted
                                  "
                                >
                                  {
                                    TIPO_VEICULO_LABEL[
                                      agendamento
                                        .veiculos
                                        ?.tipo as
                                        keyof typeof TIPO_VEICULO_LABEL
                                    ] ??
                                    '—'
                                  }
                                </p>

                              </div>


                              <div
                                className="
                                  min-w-[180px]
                                  flex-1
                                "
                              >

                                <StatusDot
                                  tone={
                                    vencida
                                      ? 'danger'
                                      : urgente
                                        ? 'warn'
                                        : 'info'
                                  }
                                >
                                  {
                                    vencida
                                      ? `Venceu em ${formatarData(agendamento.data_agendada)}`
                                      : dias !==
                                          null &&
                                        dias > 0
                                        ? `${dias}d restantes`
                                        : 'Vence hoje'
                                  }
                                </StatusDot>


                                <p
                                  className="
                                    mt-1
                                    text-xs
                                    text-ink-muted
                                  "
                                >
                                  {
                                    agendamento
                                      .veiculos
                                      ?.unidades
                                      ?.nome ??
                                    agendamento
                                      .veiculos
                                      ?.empresas
                                      ?.nome ??
                                    'Base não informada'
                                  }
                                </p>

                              </div>


                              <Button
                                variant={
                                  vencida
                                    ? 'danger'
                                    : 'secondary'
                                }
                                size="sm"
                                icon={
                                  <Play className="h-3.5 w-3.5" />
                                }
                                onClick={() =>
                                  router.push(
                                    `/auditorias/realizar?agendamento=${agendamento.id}`
                                  )
                                }
                              >
                                {
                                  vencida
                                    ? 'Realizar agora'
                                    : 'Iniciar'
                                }
                              </Button>

                            </div>
                          )
                        }
                      )
                  }

                </div>

              </section>
            )
      }


      <section
        className="
          mt-4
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

          <h2
            className="
              text-sm
              font-semibold
              text-ink
            "
          >
            Histórico de auditorias
          </h2>

        </div>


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

              setPage(
                1
              )
            }
          }
          searchPlaceholder="Buscar placa ou motorista..."
          resultCount={
            historicoFiltrado
              .length
          }
        />


        <DataTable
          columns={
            columns
          }
          rows={
            historicoPagina
          }
          rowKey={
            (
              auditoria
            ) =>
              auditoria.id
          }
          onRowClick={
            (
              auditoria
            ) =>
              router.push(
                `/auditorias/${auditoria.id}`
              )
          }
          empty={

            <EmptyState
              icon={
                <Search className="h-8 w-8" />
              }
              title="Nenhuma auditoria realizada"
              description="O histórico das auditorias aparecerá aqui."
            />
          }
          footer={

            <Pagination
              page={
                page
              }
              pageSize={
                PAGE_SIZE
              }
              total={
                historicoFiltrado
                  .length
              }
              onPageChange={
                setPage
              }
            />
          }
        />

      </section>

    </div>
  )
}
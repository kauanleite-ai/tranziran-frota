'use client'

import {
  useMemo,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  ClipboardCheck,
  Eye,
  Plus,
  Truck,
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
  TIPO_CHECKLIST_LABEL,
  TIPO_VEICULO_LABEL,
} from '@/lib/constants'

import {
  formatarDataHora,
} from '@/utils'


type Checklist = {
  id: string
  tipo: string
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
      matricula: string
    } |
    null
}


type VeiculoPendente = {
  id: string
  placa: string
  codigo_frota: string | null
  tipo: string
  status: string
}


interface Props {
  checklistsIniciais: Checklist[]
  veiculosPendentes: VeiculoPendente[]
}


const PAGE_SIZE =
  18


function toneChecklist(
  status: string
):
StatusTone {

  if (
    status ===
    'concluido'
  ) {

    return 'ok'
  }


  if (
    status ===
    'cancelado'
  ) {

    return 'idle'
  }


  return 'warn'
}


function labelChecklist(
  status: string
) {

  if (
    status ===
    'concluido'
  ) {
    return 'Concluído'
  }


  if (
    status ===
    'cancelado'
  ) {
    return 'Cancelado'
  }


  return 'Em andamento'
}


export function ChecklistsCliente({
  checklistsIniciais,
  veiculosPendentes,
}: Props) {

  const router =
    useRouter()


  const [
    busca,
    setBusca,
  ] =
    useState('')


  const [
    filtroTipo,
    setFiltroTipo,
  ] =
    useState('')


  const [
    page,
    setPage,
  ] =
    useState(1)


  const [
    mostrarPendentes,
    setMostrarPendentes,
  ] =
    useState(false)


  const filtrados =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return checklistsIniciais
          .filter(
            (
              checklist
            ) => {

              const matchBusca =
                !termo ||
                (
                  checklist.veiculos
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
                  checklist.motoristas
                    ?.nome ??
                  ''
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  )


              const matchTipo =
                !filtroTipo ||
                checklist.tipo ===
                  filtroTipo


              return (
                matchBusca &&
                matchTipo
              )
            }
          )
      },
      [
        busca,
        checklistsIniciais,
        filtroTipo,
      ]
    )


  const pagina =
    useMemo(
      () => {

        const inicio =
          (
            page -
            1
          ) *
          PAGE_SIZE


        return filtrados.slice(
          inicio,
          inicio +
            PAGE_SIZE
        )
      },
      [
        filtrados,
        page,
      ]
    )


  const columns:
    Column<Checklist>[] =
    [

      {
        key:
          'veiculo',

        header:
          'Veículo',

        width:
          'w-[150px]',

        render:
          (
            checklist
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
                  checklist
                    .veiculos
                    ?.placa ??
                  '—'
                }
              </p>


              {
                checklist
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
                      checklist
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
          'tipo',

        header:
          'Tipo',

        width:
          'w-[130px]',

        render:
          (
            checklist
          ) => (

            <span className="text-ink-secondary">
              {
                TIPO_CHECKLIST_LABEL[
                  checklist.tipo as
                    keyof typeof TIPO_CHECKLIST_LABEL
                ] ??
                checklist.tipo
              }
            </span>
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
            checklist
          ) => (

            <span className="text-ink-secondary">
              {
                checklist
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

        width:
          'w-[120px]',

        align:
          'right',

        render:
          (
            checklist
          ) => (

            <span className="tabular">
              {
                checklist.km
                  ? checklist.km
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
            checklist
          ) => (

            <StatusDot
              tone={
                toneChecklist(
                  checklist.status
                )
              }
            >
              {
                labelChecklist(
                  checklist.status
                )
              }
            </StatusDot>
          ),
      },


      {
        key:
          'data',

        header:
          'Data',

        width:
          'w-[175px]',

        render:
          (
            checklist
          ) => (

            <span
              className="
                tabular
                text-ink-muted
              "
            >
              {
                formatarDataHora(
                  checklist
                    .data_conclusao ??
                  checklist
                    .data_inicio
                )
              }
            </span>
          ),
      },
    ]


  return (
    <div
      className="
        flex min-h-0 flex-1
        flex-col bg-white
      "
    >

      {
        veiculosPendentes
          .length > 0 &&
        (
          <AlertStrip
            tone="warn"
            message={`${veiculosPendentes.length} veículo(s) ainda não possuem checklist base.`}
            actionLabel={
              mostrarPendentes
                ? 'Ocultar'
                : 'Ver pendentes'
            }
            onAction={() =>
              setMostrarPendentes(
                (
                  atual
                ) =>
                  !atual
              )
            }
          />
        )
      }


      {
        mostrarPendentes &&
        veiculosPendentes
          .length > 0 &&
        (
          <div
            className="
              border-b border-line
              bg-state-warn-bg
              px-6 py-3
            "
          >

            <div
              className="
                grid gap-2
                md:grid-cols-2
                xl:grid-cols-3
              "
            >

              {
                veiculosPendentes
                  .slice(
                    0,
                    18
                  )
                  .map(
                    (
                      veiculo
                    ) => (

                      <div
                        key={
                          veiculo.id
                        }
                        className="
                          flex items-center
                          gap-3
                          rounded-[7px]
                          border
                          border-state-warn/15
                          bg-white
                          px-3 py-2.5
                        "
                      >

                        <Truck
                          className="
                            h-4 w-4
                            shrink-0
                            text-state-warn
                          "
                        />


                        <div
                          className="
                            min-w-0
                            flex-1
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
                              veiculo
                                .placa
                            }
                          </p>


                          <p
                            className="
                              truncate
                              text-[10px]
                              text-ink-muted
                            "
                          >
                            {
                              TIPO_VEICULO_LABEL[
                                veiculo.tipo as
                                  keyof typeof TIPO_VEICULO_LABEL
                              ] ??
                              veiculo.tipo
                            }
                          </p>

                        </div>


                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            router.push(
                              `/checklists/novo?veiculo=${veiculo.id}`
                            )
                          }
                        >
                          Iniciar
                        </Button>

                      </div>
                    )
                  )
              }

            </div>

          </div>
        )
      }


      <div
        className="
          flex items-center
          border-b border-line
          px-6 py-2.5
        "
      >

        <p
          className="
            text-xs
            text-ink-muted
          "
        >
          Histórico operacional de inspeções
        </p>


        <Button
          variant="primary"
          size="sm"
          icon={
            <Plus className="h-3.5 w-3.5" />
          }
          onClick={() =>
            router.push(
              '/checklists/novo'
            )
          }
          className="ml-auto"
        >
          Novo checklist
        </Button>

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
          filtrados.length
        }
        filters={

          <select
            value={
              filtroTipo
            }
            onChange={
              (
                event
              ) => {

                setFiltroTipo(
                  event
                    .target
                    .value
                )

                setPage(
                  1
                )
              }
            }
            className="
              trz-r3-filter-select
              w-[155px]
            "
            aria-label="Tipo"
          >

            <option value="">
              Todos os tipos
            </option>

            <option value="base">
              Base
            </option>

            <option value="saida">
              Saída
            </option>

            <option value="retorno">
              Retorno
            </option>

          </select>
        }
      />


      <DataTable
        columns={
          columns
        }
        rows={
          pagina
        }
        rowKey={
          (
            checklist
          ) =>
            checklist.id
        }
        onRowClick={
          (
            checklist
          ) =>
            router.push(
              `/checklists/${checklist.id}`
            )
        }
        empty={

          <EmptyState
            icon={
              <ClipboardCheck className="h-8 w-8" />
            }
            title="Nenhum checklist encontrado"
            description="Ajuste os filtros ou inicie uma nova inspeção."
          />
        }
        actions={
          (
            checklist
          ) => (

            <RowAction
              label="Abrir checklist"
              icon={
                <Eye className="h-4 w-4" />
              }
              onClick={() =>
                router.push(
                  `/checklists/${checklist.id}`
                )
              }
            />
          )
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
              filtrados.length
            }
            onPageChange={
              setPage
            }
          />
        }
      />

    </div>
  )
}
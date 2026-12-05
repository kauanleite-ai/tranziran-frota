'use client'

import {
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  Download,
  Eye,
  Pencil,
  Plus,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react'

import {
  Header,
} from '@/components/layout/Header'

import {
  FilterBar,
} from '@/components/system/layout/FilterBar'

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
  Modal,
} from '@/components/ui/Modal'

import {
  useToast,
} from '@/components/ui/Toast'

import {
  VeiculoForm,
} from '@/components/veiculos/VeiculoForm'

import {
  atualizarVeiculo,
  criarVeiculo,
  excluirVeiculo,
  importarVeiculosEmMassa,
  type VeiculoFormData,
} from '@/lib/actions/veiculos'

import {
  STATUS_OPERACIONAL_LABEL,
  STATUS_VEICULO_LABEL,
  TIPO_VEICULO_LABEL,
} from '@/lib/constants'

import {
  baixarCsv,
  normalizarTexto,
  parseCsv,
} from '@/lib/csv'

import {
  diasAteVencer,
  formatarData,
} from '@/utils'


type Veiculo = {
  id: string
  placa: string
  codigo_frota: string | null
  tipo: string
  fabricante: string | null
  modelo: string | null
  ano: number | null
  status: string
  km_atual: number | null
  checklist_base_concluido: boolean
  data_proxima_auditoria: string | null
  status_operacional?: string
  bloqueado_checklist?: boolean
  bloqueio_motivo?: string | null

  empresas:
    {
      id: string
      nome: string
    } |
    null

  unidades:
    {
      id: string
      nome: string
    } |
    null
}


type Empresa = {
  id: string
  nome: string
}


type Unidade = {
  id: string
  nome: string
  empresa_id: string
}


interface VeiculosClienteProps {
  veiculosIniciais: Veiculo[]
  empresas: Empresa[]
  unidades: Unidade[]
  statusInicial?: '' | 'ativo'
  checklistInicial?: '' | 'pendente'
}


type SortKey =
  | 'placa'
  | 'tipo'
  | 'modelo'
  | 'status'
  | 'status_operacional'
  | 'km_atual'
  | 'auditoria'
  | 'unidade'


const PAGE_SIZE =
  18


const TIPO_VEICULO_IMPORT =
  Object.keys(
    TIPO_VEICULO_LABEL
  )


const STATUS_VEICULO_IMPORT =
  Object.keys(
    STATUS_VEICULO_LABEL
  )


function statusTone(
  status: string
):
StatusTone {

  if (
    status ===
    'ativo'
  ) {

    return 'ok'
  }


  if (
    status ===
    'manutencao'
  ) {

    return 'warn'
  }


  if (
    status ===
      'vendido' ||
    status ===
      'inativo'
  ) {

    return 'idle'
  }


  return 'info'
}


function operacionalTone(
  veiculo: Veiculo
):
StatusTone {

  if (
    veiculo
      .bloqueado_checklist
  ) {

    return 'danger'
  }


  const status =
    (
      veiculo
        .status_operacional ??
      ''
    )
      .toLowerCase()


  if (
    status.includes(
      'bloq'
    )
  ) {

    return 'danger'
  }


  return 'ok'
}


function textoOperacional(
  veiculo: Veiculo
) {

  if (
    veiculo
      .bloqueado_checklist
  ) {

    return 'Bloqueado'
  }


  return (
    STATUS_OPERACIONAL_LABEL[
      veiculo
        .status_operacional as
          keyof typeof STATUS_OPERACIONAL_LABEL
    ] ??
    'Aguardando avaliação'
  )
}


function modeloVeiculo(
  veiculo: Veiculo
) {

  const descricao =
    [
      veiculo.fabricante,
      veiculo.modelo,
    ]
      .filter(Boolean)
      .join(' ')


  return descricao ||
    '—'
}


export function VeiculosCliente({
  veiculosIniciais,
  empresas,
  unidades,
  statusInicial = '',
  checklistInicial = '',
}: VeiculosClienteProps) {

  const router =
    useRouter()


  const {
    success,
    error:
      toastError,
  } =
    useToast()


  const inputCsvRef =
    useRef<HTMLInputElement>(
      null
    )


  const [
    busca,
    setBusca,
  ] =
    useState('')


  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState(statusInicial as string)


  const [
    filtroTipo,
    setFiltroTipo,
  ] =
    useState('')


  const [
    filtroOperacional,
    setFiltroOperacional,
  ] =
    useState('')


  const [
    filtroChecklist,
    setFiltroChecklist,
  ] =
    useState(checklistInicial as string)


  const [
    filtroBase,
    setFiltroBase,
  ] =
    useState('')


  const [
    sortKey,
    setSortKey,
  ] =
    useState<SortKey>(
      'placa'
    )


  const [
    sortDir,
    setSortDir,
  ] =
    useState<
      'asc' |
      'desc'
    >(
      'asc'
    )


  const [
    page,
    setPage,
  ] =
    useState(1)


  const [
    modalCriar,
    setModalCriar,
  ] =
    useState(false)


  const [
    veiculoEditando,
    setVeiculoEditando,
  ] =
    useState<
      Veiculo |
      null
    >(
      null
    )


  const [
    excluindo,
    setExcluindo,
  ] =
    useState<
      string |
      null
    >(
      null
    )


  const semChecklistBase =
    useMemo(
      () =>
        veiculosIniciais
          .filter(
            (
              veiculo
            ) =>
              !veiculo
                .checklist_base_concluido
          )
          .length,
      [
        veiculosIniciais,
      ]
    )


  const veiculosFiltrados =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return veiculosIniciais
          .filter(
            (
              veiculo
            ) => {

              const matchBusca =
                !termo ||
                veiculo.placa
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                (
                  veiculo
                    .codigo_frota ??
                  ''
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                modeloVeiculo(
                  veiculo
                )
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  )


              const matchStatus =
                !filtroStatus ||
                veiculo.status ===
                  filtroStatus


              const matchTipo =
                !filtroTipo ||
                veiculo.tipo ===
                  filtroTipo


              const bloqueado =
                Boolean(
                  veiculo
                    .bloqueado_checklist
                )


              const matchOperacional =
                !filtroOperacional ||
                (
                  filtroOperacional ===
                    'liberado' &&
                  !bloqueado
                ) ||
                (
                  filtroOperacional ===
                    'bloqueado' &&
                  bloqueado
                )


              const matchChecklist =
                !filtroChecklist ||
                (
                  filtroChecklist ===
                    'concluido' &&
                  veiculo
                    .checklist_base_concluido
                ) ||
                (
                  filtroChecklist ===
                    'pendente' &&
                  veiculo
                    .checklist_base_concluido === false
                )


              const matchBase =
                !filtroBase ||
                veiculo.unidades
                  ?.id ===
                  filtroBase


              return (
                matchBusca &&
                matchStatus &&
                matchTipo &&
                matchOperacional &&
                matchChecklist &&
                matchBase
              )
            }
          )
      },
      [
        busca,
        filtroBase,
        filtroChecklist,
        filtroOperacional,
        filtroStatus,
        filtroTipo,
        veiculosIniciais,
      ]
    )


  const veiculosOrdenados =
    useMemo(
      () => {

        function valor(
          veiculo:
            Veiculo
        ):
          string |
          number {

          switch (
            sortKey
          ) {

            case 'placa':
              return veiculo
                .placa

            case 'tipo':
              return (
                TIPO_VEICULO_LABEL[
                  veiculo.tipo as
                    keyof typeof TIPO_VEICULO_LABEL
                ] ??
                veiculo.tipo
              )

            case 'modelo':
              return modeloVeiculo(
                veiculo
              )

            case 'status':
              return (
                STATUS_VEICULO_LABEL[
                  veiculo.status as
                    keyof typeof STATUS_VEICULO_LABEL
                ] ??
                veiculo.status
              )

            case 'status_operacional':
              return textoOperacional(
                veiculo
              )

            case 'km_atual':
              return (
                veiculo
                  .km_atual ??
                -1
              )

            case 'auditoria':
              return (
                veiculo
                  .data_proxima_auditoria ??
                ''
              )

            case 'unidade':
              return (
                veiculo.unidades
                  ?.nome ??
                veiculo.empresas
                  ?.nome ??
                ''
              )

            default:
              return ''
          }
        }


        return [
          ...veiculosFiltrados,
        ]
          .sort(
            (
              a,
              b
            ) => {

              const valorA =
                valor(a)

              const valorB =
                valor(b)


              let comparacao:
                number


              if (
                typeof valorA ===
                  'number' &&
                typeof valorB ===
                  'number'
              ) {

                comparacao =
                  valorA -
                  valorB
              }
              else {

                comparacao =
                  String(
                    valorA
                  )
                    .localeCompare(
                      String(
                        valorB
                      ),
                      'pt-BR',
                      {
                        numeric:
                          true,

                        sensitivity:
                          'base',
                      }
                    )
              }


              return sortDir ===
                'asc'
                ? comparacao
                : -comparacao
            }
          )
      },
      [
        sortDir,
        sortKey,
        veiculosFiltrados,
      ]
    )


  const veiculosPagina =
    useMemo(
      () => {

        const inicio =
          (
            page -
            1
          ) *
          PAGE_SIZE


        return veiculosOrdenados
          .slice(
            inicio,
            inicio +
              PAGE_SIZE
          )
      },
      [
        page,
        veiculosOrdenados,
      ]
    )


  function resetPage() {
    setPage(1)
  }


  async function handleCriar(
    data:
      VeiculoFormData
  ) {

    await criarVeiculo(
      data
    )


    success(
      'Veículo cadastrado com sucesso!'
    )


    setModalCriar(
      false
    )


    router.refresh()
  }


  async function handleEditar(
    data:
      VeiculoFormData
  ) {

    if (
      !veiculoEditando
    ) {
      return
    }


    await atualizarVeiculo(
      veiculoEditando.id,
      data
    )


    success(
      'Veículo atualizado com sucesso!'
    )


    setVeiculoEditando(
      null
    )


    router.refresh()
  }


  async function handleExcluir(
    id: string
  ) {

    if (
      !confirm(
        'Tem certeza que deseja excluir este veículo?'
      )
    ) {
      return
    }


    setExcluindo(
      id
    )


    try {

      await excluirVeiculo(
        id
      )


      success(
        'Veículo excluído.'
      )


      router.refresh()
    }
    catch (
      err
    ) {

      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao excluir.'
      )
    }
    finally {

      setExcluindo(
        null
      )
    }
  }


  function baixarModeloCsv() {

    baixarCsv(

      'modelo_importacao_veiculos.csv',

      [
        'placa',
        'codigo_frota',
        'tipo',
        'fabricante',
        'modelo',
        'ano',
        'km_atual',
        'status',
        'empresa',
        'unidade',
      ],

      [
        [
          'ABC1D23',
          '001',
          'cavalo',
          'Volvo',
          'FH 540',
          '2022',
          '100000',
          'ativo',
          empresas[0]
            ?.nome ??
            'Tranziran',
          unidades[0]
            ?.nome ??
            '',
        ],

        [
          'DEF4G56',
          '002',
          'carreta',
          'Randon',
          'Carreta 3 eixos',
          '2020',
          '',
          'ativo',
          empresas[0]
            ?.nome ??
            'Tranziran',
          unidades[0]
            ?.nome ??
            '',
        ],
      ]
    )
  }


  async function handleImportarCsv(
    arquivo:
      File
  ) {

    try {

      const texto =
        await arquivo
          .text()


      const linhas =
        parseCsv(
          texto
        )


      if (
        linhas.length ===
        0
      ) {

        toastError(
          'O arquivo CSV está vazio ou sem linhas para importar.'
        )

        return
      }


      const errosPreparacao:
        string[] =
        []


      const registros =
        linhas.map(
          (
            linha,
            index
          ) => {

            const numeroLinha =
              index +
              2


            const empresaNome =
              linha.empresa ||
              empresas[0]
                ?.nome ||
              ''


            const empresa =
              empresas.find(
                (
                  item
                ) =>
                  normalizarTexto(
                    item.nome
                  ) ===
                  normalizarTexto(
                    empresaNome
                  )
              ) ??
              empresas[0]


            const unidade =
              linha.unidade
                ? unidades.find(
                    (
                      item
                    ) =>
                      normalizarTexto(
                        item.nome
                      ) ===
                        normalizarTexto(
                          linha.unidade
                        ) &&
                      (
                        !empresa ||
                        item
                          .empresa_id ===
                          empresa.id
                      )
                  )
                : undefined


            const tipo =
              normalizarTexto(
                linha.tipo ||
                'cavalo'
              )


            const status =
              normalizarTexto(
                linha.status ||
                'ativo'
              )


            if (
              !linha.placa
            ) {

              errosPreparacao
                .push(
                  `Linha ${numeroLinha}: placa obrigatória.`
                )
            }


            if (
              !empresa
            ) {

              errosPreparacao
                .push(
                  `Linha ${numeroLinha}: empresa não encontrada.`
                )
            }


            if (
              !TIPO_VEICULO_IMPORT
                .includes(
                  tipo
                )
            ) {

              errosPreparacao
                .push(
                  `Linha ${numeroLinha}: tipo inválido (${linha.tipo}).`
                )
            }


            if (
              !STATUS_VEICULO_IMPORT
                .includes(
                  status
                )
            ) {

              errosPreparacao
                .push(
                  `Linha ${numeroLinha}: status inválido (${linha.status}).`
                )
            }


            if (
              linha.unidade &&
              !unidade
            ) {

              errosPreparacao
                .push(
                  `Linha ${numeroLinha}: unidade não encontrada (${linha.unidade}).`
                )
            }


            return {

              linha:
                numeroLinha,

              placa:
                linha.placa,

              codigo_frota:
                linha.codigo_frota ||
                undefined,

              empresa_id:
                empresa?.id ??
                '',

              unidade_id:
                unidade?.id ??
                '',

              tipo,

              fabricante:
                linha.fabricante ||
                undefined,

              modelo:
                linha.modelo ||
                undefined,

              ano:
                linha.ano
                  ? Number(
                      linha.ano
                    )
                  : undefined,

              km_atual:
                linha.km_atual
                  ? Number(
                      linha.km_atual
                    )
                  : undefined,

              status,
            }
          }
        )


      if (
        errosPreparacao
          .length > 0
      ) {

        alert(
          `Corrija o CSV antes de importar:

${errosPreparacao
  .slice(0, 20)
  .join('\n')}`
        )

        return
      }


      if (
        !confirm(
          `Importar ${registros.length} veículo(s) do CSV?`
        )
      ) {
        return
      }


      const resultado =
        await importarVeiculosEmMassa(
          registros
        )


      if (
        resultado.erros
          .length > 0
      ) {

        alert(
          `Importação concluída com alertas.

Criados: ${resultado.criados}
Erros: ${resultado.erros.length}

${resultado.erros
  .slice(0, 20)
  .map(
    (
      item
    ) =>
      `Linha ${item.linha}: ${item.mensagem}`
  )
  .join('\n')}`
        )
      }
      else {

        success(
          `${resultado.criados} veículo(s) importado(s) com sucesso!`
        )
      }


      router.refresh()
    }
    catch (
      err
    ) {

      toastError(
        err instanceof Error
          ? err.message
          : 'Erro ao importar CSV.'
      )
    }
    finally {

      if (
        inputCsvRef.current
      ) {

        inputCsvRef
          .current
          .value =
          ''
      }
    }
  }


  function statusAuditoria(
    veiculo:
      Veiculo
  ):
  ReactNode {

    if (
      !veiculo
        .checklist_base_concluido
    ) {

      return (
        <StatusDot tone="warn">
          Sem checklist base
        </StatusDot>
      )
    }


    if (
      !veiculo
        .data_proxima_auditoria
    ) {

      return (
        <span className="text-ink-faint">
          —
        </span>
      )
    }


    const dias =
      diasAteVencer(
        veiculo
          .data_proxima_auditoria
      )


    if (
      dias ===
      null
    ) {

      return (
        <span className="text-ink-faint">
          —
        </span>
      )
    }


    if (
      dias < 0
    ) {

      return (
        <StatusDot tone="danger">
          Vencida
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
          text-sm
          text-ink-secondary
        "
      >
        {
          formatarData(
            veiculo
              .data_proxima_auditoria
          )
        }
      </span>
    )
  }


  const columns:
    Column<Veiculo>[] =
    [

      {
        key:
          'placa',

        header:
          'Placa',

        width:
          'w-[145px]',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <div
              className="
                flex items-center
                gap-2.5
              "
            >

              <div
                className="
                  grid h-7 w-7
                  shrink-0
                  place-items-center
                  rounded-[5px]
                  bg-navy-50
                  text-navy-700
                "
              >
                <Truck
                  className="h-3.5 w-3.5"
                  strokeWidth={1.8}
                />
              </div>


              <div className="min-w-0">

                <p
                  className="
                    tabular truncate
                    font-semibold
                    text-ink
                  "
                >
                  {
                    veiculo
                      .placa
                  }
                </p>


                {
                  veiculo
                    .codigo_frota &&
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
                        veiculo
                          .codigo_frota
                      }
                    </p>
                  )
                }

              </div>

            </div>
          ),
      },


      {
        key:
          'modelo',

        header:
          'Veículo',

        width:
          'min-w-[190px]',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <div className="min-w-0">

              <p
                className="
                  truncate
                  text-sm
                  text-ink-secondary
                "
              >
                {
                  modeloVeiculo(
                    veiculo
                  )
                }
              </p>


              {
                veiculo.ano &&
                (
                  <p
                    className="
                      tabular
                      text-[10px]
                      text-ink-faint
                    "
                  >
                    {veiculo.ano}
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

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <span className="text-ink-secondary">
              {
                TIPO_VEICULO_LABEL[
                  veiculo.tipo as
                    keyof typeof TIPO_VEICULO_LABEL
                ] ??
                veiculo.tipo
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
          'w-[120px]',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <StatusDot
              tone={
                statusTone(
                  veiculo.status
                )
              }
            >
              {
                STATUS_VEICULO_LABEL[
                  veiculo.status as
                    keyof typeof STATUS_VEICULO_LABEL
                ] ??
                veiculo.status
              }
            </StatusDot>
          ),
      },


      {
        key:
          'status_operacional',

        header:
          'Operacional',

        width:
          'w-[135px]',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <div
              className="min-w-0"
              title={
                veiculo
                  .bloqueio_motivo ??
                undefined
              }
            >

              <StatusDot
                tone={
                  operacionalTone(
                    veiculo
                  )
                }
              >
                {
                  textoOperacional(
                    veiculo
                  )
                }
              </StatusDot>

            </div>
          ),
      },


      {
        key:
          'km_atual',

        header:
          'Última leitura',

        width:
          'w-[130px]',

        align:
          'right',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <span
              className="
                tabular
                text-sm
                text-ink-secondary
              "
            >
              {
                veiculo
                  .km_atual !==
                  null
                  ? `${veiculo.km_atual.toLocaleString('pt-BR')} km`
                  : '—'
              }
            </span>
          ),
      },


      {
        key:
          'auditoria',

        header:
          'Próx. auditoria',

        width:
          'w-[150px]',

        sortable:
          true,

        render:
          statusAuditoria,
      },


      {
        key:
          'unidade',

        header:
          'Base',

        width:
          'min-w-[150px]',

        sortable:
          true,

        render:
          (
            veiculo
          ) => (

            <span
              className="
                block max-w-[180px]
                truncate
                text-sm
                text-ink-muted
              "
              title={
                veiculo.unidades
                  ?.nome ??
                veiculo.empresas
                  ?.nome ??
                undefined
              }
            >
              {
                veiculo.unidades
                  ?.nome ??
                veiculo.empresas
                  ?.nome ??
                '—'
              }
            </span>
          ),
      },
    ]


  return (
    <div
      className="
        flex min-h-screen
        flex-1 flex-col
        bg-surface-muted
      "
    >

      <input
        ref={
          inputCsvRef
        }
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={
          (
            event
          ) => {

            const arquivo =
              event
                .target
                .files?.[0]


            if (
              arquivo
            ) {

              void handleImportarCsv(
                arquivo
              )
            }
          }
        }
      />


      <Header
        eyebrow="Frota / Cadastro mestre"
        title="Veículos"
        subtitle={`${veiculosIniciais.length.toLocaleString('pt-BR')} ativos cadastrados no sistema`}
        action={

          <div className="flex items-center gap-2">

            <Button
              variant="secondary"
              size="sm"
              onClick={
                baixarModeloCsv
              }
              icon={
                <Download className="h-3.5 w-3.5" />
              }
              className="
                hidden
                xl:inline-flex
              "
            >
              Modelo CSV
            </Button>


            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                inputCsvRef
                  .current
                  ?.click()
              }
              icon={
                <Upload className="h-3.5 w-3.5" />
              }
            >
              Importar
            </Button>


            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                setModalCriar(
                  true
                )
              }
              icon={
                <Plus className="h-3.5 w-3.5" />
              }
            >
              Novo veículo
            </Button>

          </div>
        }
      />


      {
        semChecklistBase > 0 &&
        (
          <AlertStrip
            tone="warn"
            message={`${semChecklistBase} veículo(s) ainda não possuem checklist base concluído.`}
            actionLabel="Ver pendentes"
            onAction={() => {

              setFiltroChecklist(
                'pendente'
              )

              setPage(1)
            }}
          />
        )
      }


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

            resetPage()
          }
        }
        searchPlaceholder="Buscar placa, frota ou modelo..."
        resultCount={
          veiculosFiltrados
            .length
        }
        filters={

          <div
            className="
              flex flex-wrap
              items-center gap-2
            "
          >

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

                  resetPage()
                }
              }
              aria-label="Filtrar por tipo"
              className="
                trz-r3-filter-select
                w-[150px]
              "
            >

              <option value="">
                Todos os tipos
              </option>


              {
                Object.entries(
                  TIPO_VEICULO_LABEL
                )
                  .map(
                    (
                      [
                        value,
                        label,
                      ]
                    ) => (

                      <option
                        key={
                          value
                        }
                        value={
                          value
                        }
                      >
                        {label}
                      </option>
                    )
                  )
              }

            </select>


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

                  resetPage()
                }
              }
              aria-label="Filtrar por status"
              className="
                trz-r3-filter-select
                w-[140px]
              "
            >

              <option value="">
                Todos os status
              </option>


              {
                Object.entries(
                  STATUS_VEICULO_LABEL
                )
                  .map(
                    (
                      [
                        value,
                        label,
                      ]
                    ) => (

                      <option
                        key={
                          value
                        }
                        value={
                          value
                        }
                      >
                        {label}
                      </option>
                    )
                  )
              }

            </select>


            <select
              value={
                filtroOperacional
              }
              onChange={
                (
                  event
                ) => {

                  setFiltroOperacional(
                    event
                      .target
                      .value
                  )

                  resetPage()
                }
              }
              aria-label="Filtrar situação operacional"
              className="
                trz-r3-filter-select
                w-[145px]
              "
            >

              <option value="">
                Operacional
              </option>

              <option value="liberado">
                Liberado
              </option>

              <option value="bloqueado">
                Bloqueado
              </option>

            </select>


            <select
              value={
                filtroChecklist
              }
              onChange={
                (
                  event
                ) => {

                  setFiltroChecklist(
                    event
                      .target
                      .value
                  )

                  resetPage()
                }
              }
              aria-label="Filtrar checklist base"
              className="
                trz-r3-filter-select
                w-[150px]
              "
            >

              <option value="">
                Checklist base
              </option>

              <option value="concluido">
                Concluído
              </option>

              <option value="pendente">
                Pendente
              </option>

            </select>


            <select
              value={
                filtroBase
              }
              onChange={
                (
                  event
                ) => {

                  setFiltroBase(
                    event
                      .target
                      .value
                  )

                  resetPage()
                }
              }
              aria-label="Filtrar por base"
              className="
                trz-r3-filter-select
                w-[155px]
              "
            >

              <option value="">
                Todas as bases
              </option>


              {
                unidades.map(
                  (
                    unidade
                  ) => (

                    <option
                      key={
                        unidade.id
                      }
                      value={
                        unidade.id
                      }
                    >
                      {
                        unidade.nome
                      }
                    </option>
                  )
                )
              }

            </select>

          </div>
        }
      />


      <div
        className="
          min-h-0 flex-1
          bg-white
        "
      >

        <DataTable
          columns={
            columns
          }
          rows={
            veiculosPagina
          }
          rowKey={
            (
              veiculo
            ) =>
              veiculo.id
          }
          onRowClick={
            (
              veiculo
            ) =>
              router.push(
                `/veiculos/${veiculo.id}`
              )
          }
          sortKey={
            sortKey
          }
          sortDir={
            sortDir
          }
          onSortChange={
            (
              key,
              dir
            ) => {

              setSortKey(
                key as SortKey
              )

              setSortDir(
                dir
              )

              setPage(
                1
              )
            }
          }
          empty={

            <EmptyState
              icon={
                <Truck className="h-8 w-8" />
              }
              title="Nenhum veículo encontrado"
              description="Ajuste os filtros ou cadastre um novo veículo."
              action={

                <Button
                  variant="primary"
                  onClick={() =>
                    setModalCriar(
                      true
                    )
                  }
                  icon={
                    <Plus className="h-4 w-4" />
                  }
                >
                  Novo veículo
                </Button>
              }
            />
          }
          actions={
            (
              veiculo
            ) => (

              <>

                <RowAction
                  label="Abrir prontuário"
                  icon={
                    <Eye className="h-4 w-4" />
                  }
                  onClick={() =>
                    router.push(
                      `/veiculos/${veiculo.id}`
                    )
                  }
                />


                <RowAction
                  label="Editar veículo"
                  icon={
                    <Pencil className="h-4 w-4" />
                  }
                  onClick={() =>
                    setVeiculoEditando(
                      veiculo
                    )
                  }
                />


                <RowAction
                  label={
                    veiculo
                      .checklist_base_concluido
                      ? 'Veículo com checklist não pode ser excluído'
                      : excluindo ===
                          veiculo.id
                        ? 'Excluindo...'
                        : 'Excluir veículo'
                  }
                  tone="danger"
                  disabled={
                    excluindo ===
                      veiculo.id ||
                    veiculo
                      .checklist_base_concluido
                  }
                  icon={
                    <Trash2 className="h-4 w-4" />
                  }
                  onClick={() =>
                    void handleExcluir(
                      veiculo.id
                    )
                  }
                />

              </>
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
                veiculosOrdenados
                  .length
              }
              onPageChange={
                setPage
              }
            />
          }
        />

      </div>


      <Modal
        open={
          modalCriar
        }
        onClose={() =>
          setModalCriar(
            false
          )
        }
        title="Novo Veículo"
        description="Preencha os dados do veículo para cadastrá-lo no sistema"
        size="lg"
      >

        <VeiculoForm
          empresas={
            empresas
          }
          unidades={
            unidades
          }
          onSave={
            handleCriar
          }
          onCancel={() =>
            setModalCriar(
              false
            )
          }
        />

      </Modal>


      <Modal
        open={
          Boolean(
            veiculoEditando
          )
        }
        onClose={() =>
          setVeiculoEditando(
            null
          )
        }
        title="Editar Veículo"
        description={
          veiculoEditando
            ?.placa
        }
        size="lg"
      >

        {
          veiculoEditando &&
          (
            <VeiculoForm
              inicial={{

                id:
                  veiculoEditando.id,

                placa:
                  veiculoEditando.placa,

                codigo_frota:
                  veiculoEditando
                    .codigo_frota ??
                  '',

                empresa_id:
                  veiculoEditando
                    .empresas
                    ?.id ??
                  '',

                unidade_id:
                  veiculoEditando
                    .unidades
                    ?.id ??
                  '',

                tipo:
                  veiculoEditando.tipo,

                fabricante:
                  veiculoEditando
                    .fabricante ??
                  '',

                modelo:
                  veiculoEditando
                    .modelo ??
                  '',

                ano:
                  veiculoEditando
                    .ano ??
                  undefined,

                status:
                  veiculoEditando.status,

                km_atual:
                  veiculoEditando
                    .km_atual ??
                  undefined,
              }}
              empresas={
                empresas
              }
              unidades={
                unidades
              }
              onSave={
                handleEditar
              }
              onCancel={() =>
                setVeiculoEditando(
                  null
                )
              }
            />
          )
        }

      </Modal>

    </div>
  )
}
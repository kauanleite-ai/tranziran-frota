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
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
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
  Modal,
} from '@/components/ui/Modal'

import {
  useToast,
} from '@/components/ui/Toast'

import {
  MotoristaForm,
} from '@/components/motoristas/MotoristaForm'

import {
  atualizarMotorista,
  criarMotorista,
  excluirMotorista,
  importarMotoristasEmMassa,
  type MotoristaFormData,
} from '@/lib/actions/motoristas'

import {
  baixarCsv,
  normalizarTexto,
  parseCsv,
  textoBooleano,
} from '@/lib/csv'

import {
  diasAteVencer,
  formatarData,
} from '@/utils'


type Motorista = {
  id: string
  nome: string
  matricula: string
  cpf: string | null
  telefone: string | null
  cnh: string | null
  cnh_validade: string | null
  mopp: boolean
  mopp_validade: string | null
  status: string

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


interface Props {
  motoristasIniciais: Motorista[]
  empresas: Empresa[]
  unidades: Unidade[]
}


const PAGE_SIZE =
  18


const STATUS_LABEL:
Record<
  string,
  string
> = {

  ativo:
    'Ativo',

  inativo:
    'Inativo',

  ferias:
    'Férias',

  afastado:
    'Afastado',
}


const STATUS_MOTORISTA_IMPORT =
  Object.keys(
    STATUS_LABEL
  )


function toneStatus(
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
      'ferias' ||
    status ===
      'afastado'
  ) {

    return 'warn'
  }


  return 'idle'
}


export function MotoristasCliente({
  motoristasIniciais,
  empresas,
  unidades,
}: Props) {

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
    useState('')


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
    motorEditar,
    setMotorEditar,
  ] =
    useState<
      Motorista |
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


  const alertasCnh =
    useMemo(
      () =>
        motoristasIniciais
          .filter(
            (
              motorista
            ) => {

              const dias =
                diasAteVencer(
                  motorista
                    .cnh_validade
                )


              return (
                dias !== null &&
                dias <= 30
              )
            }
          )
          .length,
      [
        motoristasIniciais,
      ]
    )


  const filtrados =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return motoristasIniciais
          .filter(
            (
              motorista
            ) => {

              const matchBusca =
                !termo ||
                motorista.nome
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  ) ||
                motorista
                  .matricula
                  .toLocaleLowerCase(
                    'pt-BR'
                  )
                  .includes(
                    termo
                  )


              const matchStatus =
                !filtroStatus ||
                motorista.status ===
                  filtroStatus


              return (
                matchBusca &&
                matchStatus
              )
            }
          )
          .sort(
            (
              a,
              b
            ) =>
              a.nome.localeCompare(
                b.nome,
                'pt-BR'
              )
          )
      },
      [
        busca,
        filtroStatus,
        motoristasIniciais,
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


  async function handleCriar(
    data:
      MotoristaFormData
  ) {

    await criarMotorista(
      data
    )


    success(
      'Motorista cadastrado!'
    )


    setModalCriar(
      false
    )


    router.refresh()
  }


  async function handleEditar(
    data:
      MotoristaFormData
  ) {

    if (
      !motorEditar
    ) {
      return
    }


    await atualizarMotorista(
      motorEditar.id,
      data
    )


    success(
      'Motorista atualizado!'
    )


    setMotorEditar(
      null
    )


    router.refresh()
  }


  async function handleExcluir(
    id: string
  ) {

    if (
      !confirm(
        'Excluir este motorista?'
      )
    ) {
      return
    }


    setExcluindo(
      id
    )


    try {

      await excluirMotorista(
        id
      )


      success(
        'Motorista excluído.'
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

      'modelo_importacao_motoristas.csv',

      [
        'nome',
        'matricula',
        'cpf',
        'telefone',
        'cnh',
        'cnh_validade',
        'mopp',
        'mopp_validade',
        'status',
        'empresa',
        'unidade',
      ],

      [
        [
          'João da Silva',
          '0001',
          '12345678900',
          '21999999999',
          '12345678901',
          '2027-12-31',
          'sim',
          '2027-12-31',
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
        await arquivo.text()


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


            const status =
              normalizarTexto(
                linha.status ||
                'ativo'
              )


            if (
              !linha.nome
            ) {

              errosPreparacao.push(
                `Linha ${numeroLinha}: nome obrigatório.`
              )
            }


            if (
              !linha.matricula
            ) {

              errosPreparacao.push(
                `Linha ${numeroLinha}: matrícula obrigatória.`
              )
            }


            if (
              !empresa
            ) {

              errosPreparacao.push(
                `Linha ${numeroLinha}: empresa não encontrada.`
              )
            }


            if (
              !STATUS_MOTORISTA_IMPORT
                .includes(
                  status
                )
            ) {

              errosPreparacao.push(
                `Linha ${numeroLinha}: status inválido (${linha.status}).`
              )
            }


            if (
              linha.unidade &&
              !unidade
            ) {

              errosPreparacao.push(
                `Linha ${numeroLinha}: unidade não encontrada (${linha.unidade}).`
              )
            }


            return {

              linha:
                numeroLinha,

              nome:
                linha.nome,

              matricula:
                linha.matricula,

              cpf:
                linha.cpf ||
                undefined,

              telefone:
                linha.telefone ||
                undefined,

              empresa_id:
                empresa?.id ??
                '',

              unidade_id:
                unidade?.id ??
                '',

              cnh:
                linha.cnh ||
                undefined,

              cnh_validade:
                linha.cnh_validade ||
                undefined,

              mopp:
                textoBooleano(
                  linha.mopp
                ),

              mopp_validade:
                linha.mopp_validade ||
                undefined,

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
          `Importar ${registros.length} motorista(s) do CSV?`
        )
      ) {
        return
      }


      const resultado =
        await importarMotoristasEmMassa(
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
          `${resultado.criados} motorista(s) importado(s) com sucesso!`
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


  function validadeCnh(
    motorista:
      Motorista
  ):
  ReactNode {

    if (
      !motorista
        .cnh_validade
    ) {

      return (
        <span className="text-ink-faint">
          —
        </span>
      )
    }


    const dias =
      diasAteVencer(
        motorista
          .cnh_validade
      )


    if (
      dias === null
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
      dias <= 30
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
            motorista
              .cnh_validade
          )
        }
      </span>
    )
  }


  function validadeMopp(
    motorista:
      Motorista
  ):
  ReactNode {

    if (
      !motorista.mopp
    ) {

      return (
        <span className="text-ink-faint">
          Não
        </span>
      )
    }


    const dias =
      diasAteVencer(
        motorista
          .mopp_validade
      )


    if (
      dias !== null &&
      dias < 0
    ) {

      return (
        <StatusDot tone="danger">
          Vencido
        </StatusDot>
      )
    }


    if (
      dias !== null &&
      dias <= 30
    ) {

      return (
        <StatusDot tone="warn">
          {dias}d
        </StatusDot>
      )
    }


    return (
      <StatusDot tone="ok">
        Sim
      </StatusDot>
    )
  }


  const columns:
    Column<Motorista>[] =
    [

      {
        key:
          'nome',

        header:
          'Motorista',

        width:
          'min-w-[220px]',

        render:
          (
            motorista
          ) => (

            <div className="min-w-0">

              <p
                className="
                  truncate
                  font-semibold
                  text-ink
                "
              >
                {
                  motorista.nome
                }
              </p>


              <p
                className="
                  tabular
                  mt-0.5
                  text-[10px]
                  text-ink-faint
                "
              >
                Matrícula{' '}
                {
                  motorista
                    .matricula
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
          'w-[120px]',

        render:
          (
            motorista
          ) => (

            <StatusDot
              tone={
                toneStatus(
                  motorista.status
                )
              }
            >
              {
                STATUS_LABEL[
                  motorista.status
                ] ??
                motorista.status
              }
            </StatusDot>
          ),
      },


      {
        key:
          'cnh',

        header:
          'Validade CNH',

        width:
          'w-[145px]',

        render:
          validadeCnh,
      },


      {
        key:
          'mopp',

        header:
          'MOPP',

        width:
          'w-[110px]',

        render:
          validadeMopp,
      },


      {
        key:
          'telefone',

        header:
          'Telefone',

        width:
          'w-[150px]',

        render:
          (
            motorista
          ) => (

            <span className="text-ink-secondary">
              {
                motorista
                  .telefone ??
                '—'
              }
            </span>
          ),
      },


      {
        key:
          'base',

        header:
          'Base',

        width:
          'min-w-[180px]',

        render:
          (
            motorista
          ) => (

            <span className="text-ink-muted">
              {
                motorista.unidades
                  ?.nome ??
                motorista.empresas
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
        flex min-h-0 flex-1
        flex-col bg-white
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


      {
        alertasCnh > 0 &&
        (
          <AlertStrip
            tone="warn"
            message={`${alertasCnh} motorista(s) possuem CNH vencida ou com vencimento em até 30 dias.`}
          />
        )
      }


      <div
        className="
          flex flex-wrap
          items-center gap-2
          border-b border-line
          bg-white
          px-6 py-2.5
        "
      >

        <Button
          variant="secondary"
          size="sm"
          icon={
            <Download className="h-3.5 w-3.5" />
          }
          onClick={
            baixarModeloCsv
          }
        >
          Modelo CSV
        </Button>


        <Button
          variant="secondary"
          size="sm"
          icon={
            <Upload className="h-3.5 w-3.5" />
          }
          onClick={() =>
            inputCsvRef
              .current
              ?.click()
          }
        >
          Importar
        </Button>


        <Button
          variant="primary"
          size="sm"
          icon={
            <Plus className="h-3.5 w-3.5" />
          }
          onClick={() =>
            setModalCriar(
              true
            )
          }
          className="ml-auto"
        >
          Novo motorista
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
        searchPlaceholder="Buscar nome ou matrícula..."
        resultCount={
          filtrados.length
        }
        filters={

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

                setPage(
                  1
                )
              }
            }
            className="
              trz-r3-filter-select
              w-[155px]
            "
            aria-label="Status"
          >

            <option value="">
              Todos os status
            </option>


            {
              Object.entries(
                STATUS_LABEL
              )
                .map(
                  (
                    [
                      valor,
                      label,
                    ]
                  ) => (

                    <option
                      key={
                        valor
                      }
                      value={
                        valor
                      }
                    >
                      {label}
                    </option>
                  )
                )
            }

          </select>
        }
      />


      <div className="min-h-0 flex-1">

        <DataTable
          columns={
            columns
          }
          rows={
            pagina
          }
          rowKey={
            (
              motorista
            ) =>
              motorista.id
          }
          empty={

            <EmptyState
              icon={
                <Users className="h-8 w-8" />
              }
              title="Nenhum motorista encontrado"
              description="Ajuste os filtros ou cadastre um novo motorista."
            />
          }
          actions={
            (
              motorista
            ) => (

              <>

                <RowAction
                  label="Editar motorista"
                  icon={
                    <Pencil className="h-4 w-4" />
                  }
                  onClick={() =>
                    setMotorEditar(
                      motorista
                    )
                  }
                />


                <RowAction
                  label="Excluir motorista"
                  tone="danger"
                  disabled={
                    excluindo ===
                    motorista.id
                  }
                  icon={
                    <Trash2 className="h-4 w-4" />
                  }
                  onClick={() =>
                    void handleExcluir(
                      motorista.id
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
                filtrados.length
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
        title="Novo Motorista"
        size="lg"
      >

        <MotoristaForm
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
            motorEditar
          )
        }
        onClose={() =>
          setMotorEditar(
            null
          )
        }
        title="Editar Motorista"
        description={
          motorEditar?.nome
        }
        size="lg"
      >

        {
          motorEditar &&
          (
            <MotoristaForm
              inicial={{

                id:
                  motorEditar.id,

                nome:
                  motorEditar.nome,

                matricula:
                  motorEditar.matricula,

                cpf:
                  motorEditar.cpf ??
                  '',

                telefone:
                  motorEditar.telefone ??
                  '',

                empresa_id:
                  motorEditar.empresas
                    ?.id ??
                  '',

                unidade_id:
                  motorEditar.unidades
                    ?.id ??
                  '',

                cnh:
                  motorEditar.cnh ??
                  '',

                cnh_validade:
                  motorEditar
                    .cnh_validade ??
                  '',

                mopp:
                  motorEditar.mopp,

                mopp_validade:
                  motorEditar
                    .mopp_validade ??
                  '',

                status:
                  motorEditar.status,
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
                setMotorEditar(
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
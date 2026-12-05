'use client'

import Link from 'next/link'

import {
  FormEvent,
  useMemo,
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  AlertTriangle,
  Building2,
  ClipboardList,
  Plus,
  Trash2,
  Truck,
  Wrench,
} from 'lucide-react'

import {
  criarOrdemServicoV2,
} from '@/lib/actions/manutencao-nova-os'

import type {
  DadosNovaOS,
  ExecucaoOS,
  ItemNovaOSInput,
  TipoOS,
} from '@/types/manutencao-os'

import type {
  PrioridadeOS,
} from '@/types/manutencao'


interface Props {
  dados:
    DadosNovaOS
}


type ItemForm =
  ItemNovaOSInput & {
    localId: string
}


function criarItem():
ItemForm {
  return {
    localId:
      crypto.randomUUID(),

    grupo_id:
      '',

    defeito_id:
      '',

    observacao:
      '',
  }
}


export function NovaOSForm({
  dados,
}: Props) {
  const router =
    useRouter()


  const origemManual =
    dados.origens.find(
      (
        origem
      ) =>
        origem.codigo ===
        'manual'
    )


  const [
    tipoOS,
    setTipoOS,
  ] =
    useState<TipoOS>(
      'corretiva'
    )


  const [
    veiculoId,
    setVeiculoId,
  ] =
    useState('')


  const [
    km,
    setKm,
  ] =
    useState('')


  const [
    origemId,
    setOrigemId,
  ] =
    useState(
      origemManual?.id ??
        dados.origens[0]
          ?.id ??
        ''
    )


  const [
    execucao,
    setExecucao,
  ] =
    useState<ExecucaoOS>(
      'interna'
    )


  const [
    prestador,
    setPrestador,
  ] =
    useState('')


  const [
    itens,
    setItens,
  ] =
    useState<ItemForm[]>([
      criarItem(),
    ])


  const [
    prioridade,
    setPrioridade,
  ] =
    useState<PrioridadeOS>(
      'media'
    )


  const [
    areaId,
    setAreaId,
  ] =
    useState('')


  const [
    responsavelId,
    setResponsavelId,
  ] =
    useState('')


  const [
    prazo,
    setPrazo,
  ] =
    useState('')


  const [
    retornoPrevisto,
    setRetornoPrevisto,
  ] =
    useState('')


  const [
    bloqueiaVeiculo,
    setBloqueiaVeiculo,
  ] =
    useState(false)


  const [
    salvando,
    setSalvando,
  ] =
    useState(false)


  const [
    erro,
    setErro,
  ] =
    useState<string | null>(
      null
    )


  const defeitosPorGrupo =
    useMemo(
      () => {
        const mapa =
          new Map<
            string,
            DadosNovaOS['defeitos']
          >()

        for (
          const defeito of
          dados.defeitos
        ) {
          const atuais =
            mapa.get(
              defeito.grupo_id
            ) ?? []

          atuais.push(
            defeito
          )

          mapa.set(
            defeito.grupo_id,
            atuais
          )
        }

        return mapa
      },
      [
        dados.defeitos,
      ]
    )


  const defeitosSelecionados =
    useMemo(
      () =>
        itens
          .map(
            (
              item
            ) =>
              dados.defeitos.find(
                (
                  defeito
                ) =>
                  defeito.id ===
                  item.defeito_id
              )
          )
          .filter(
            Boolean
          ),
      [
        dados.defeitos,
        itens,
      ]
    )


  const temImpeditivo =
    defeitosSelecionados.some(
      (
        defeito
      ) =>
        defeito?.impeditivo
    )


  const veiculoSelecionado =
    dados.veiculos.find(
      (
        veiculo
      ) =>
        veiculo.id ===
        veiculoId
    )


  function atualizarItem(
    localId: string,
    alteracao:
      Partial<ItemForm>
  ) {
    setItens(
      (
        atuais
      ) =>
        atuais.map(
          (
            item
          ) =>
            item.localId ===
              localId
              ? {
                  ...item,
                  ...alteracao,
                }
              : item
        )
    )
  }


  function alterarGrupo(
    localId: string,
    grupoId: string
  ) {
    atualizarItem(
      localId,
      {
        grupo_id:
          grupoId,

        defeito_id:
          '',
      }
    )
  }


  function adicionarItem() {
    setItens(
      (
        atuais
      ) => [
        ...atuais,
        criarItem(),
      ]
    )
  }


  function removerItem(
    localId: string
  ) {
    if (
      itens.length === 1
    ) {
      return
    }

    setItens(
      (
        atuais
      ) =>
        atuais.filter(
          (
            item
          ) =>
            item.localId !==
            localId
        )
    )
  }


  function toIso(
    valor: string
  ) {
    if (!valor) {
      return null
    }

    const data =
      new Date(
        valor
      )

    if (
      Number.isNaN(
        data.getTime()
      )
    ) {
      return null
    }

    return data.toISOString()
  }


  async function handleSubmit(
    event:
      FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    setErro(null)


    if (
      !veiculoId
    ) {
      setErro(
        'Selecione o veículo.'
      )

      return
    }


    if (
      !origemId
    ) {
      setErro(
        'Selecione a origem da OS.'
      )

      return
    }


    const itemIncompleto =
      itens.findIndex(
        (
          item
        ) =>
          !item.grupo_id ||
          !item.defeito_id
      )


    if (
      itemIncompleto >=
      0
    ) {
      setErro(
        `Preencha sistema e defeito no item ${
          itemIncompleto +
          1
        }.`
      )

      return
    }


    if (
      execucao ===
        'externa' &&
      !prestador.trim()
    ) {
      setErro(
        'Informe o prestador do serviço externo.'
      )

      return
    }


    setSalvando(
      true
    )


    try {
      await criarOrdemServicoV2({
        veiculo_id:
          veiculoId,

        tipo_os:
          tipoOS,

        execucao_tipo:
          execucao,

        origem_os_id:
          origemId,

        area_id:
          areaId ||
          null,

        prioridade,

        km_abertura:
          km.trim()
            ? Number(
                km
              )
            : null,

        prazo_em:
          toIso(
            prazo
          ),

        retorno_previsto:
          toIso(
            retornoPrevisto
          ),

        responsavel_id:
          responsavelId ||
          null,

        prestador_externo:
          execucao ===
            'externa'
            ? prestador.trim()
            : null,

        bloqueia_veiculo:
          bloqueiaVeiculo ||
          temImpeditivo,

        itens:
          itens.map(
            (
              item
            ) => ({
              grupo_id:
                item.grupo_id,

              defeito_id:
                item.defeito_id,

              observacao:
                item.observacao.trim(),
            })
          ),
      })


      router.push(
        '/manutencao/os'
      )

      router.refresh()

    } catch (error) {
      setErro(
        error instanceof
          Error
          ? error.message
          : 'Erro ao criar Ordem de Serviço.'
      )
    } finally {
      setSalvando(
        false
      )
    }
  }


  const semCatalogo =
    dados.grupos.length ===
      0 ||
    dados.defeitos.length ===
      0


  if (semCatalogo) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-amber-200 bg-amber-50 p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

          <div>
            <p className="font-semibold text-amber-900">
              O Catálogo de Manutenção ainda não está pronto
            </p>

            <p className="mt-1 text-sm text-amber-800">
              Cadastre pelo menos um Sistema / Grupo e um Defeito antes de abrir uma OS estruturada.
            </p>

            <Link
              href="/manutencao/catalogo"
              className="mt-4 inline-flex h-9 items-center rounded-lg bg-amber-900 px-3 text-sm font-semibold text-white"
            >
              Abrir Catálogo
            </Link>
          </div>
        </div>
      </div>
    )
  }


  return (
    <form
      onSubmit={
        handleSubmit
      }
      className="mx-auto max-w-6xl space-y-6"
    >
      {erro && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />

          <p className="text-sm font-medium text-red-800">
            {erro}
          </p>
        </div>
      )}


      {/* ===================================================
          IDENTIFICACAO
      =================================================== */}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-start gap-3 border-b border-slate-100 px-6 py-5">
          <div className="rounded-xl bg-blue-50 p-2.5">
            <ClipboardList className="h-5 w-5 text-blue-700" />
          </div>

          <div>
            <h2 className="font-semibold text-slate-900">
              Identificação
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Dados de abertura e contexto da Ordem de Serviço.
            </p>
          </div>
        </div>

        <div className="grid gap-5 p-6 md:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Tipo da OS *
            </span>

            <select
              value={
                tipoOS
              }
              onChange={(
                event
              ) =>
                setTipoOS(
                  event
                    .target
                    .value as
                    TipoOS
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="corretiva">
                Corretiva
              </option>

              <option value="preventiva">
                Preventiva
              </option>

              <option value="inspecao">
                Inspeção
              </option>

              <option value="campanha">
                Campanha / Recall
              </option>

              <option value="socorro">
                Socorro
              </option>
            </select>
          </label>


          <label className="space-y-2 xl:col-span-2">
            <span className="text-sm font-medium text-slate-700">
              Veículo *
            </span>

            <select
              required
              value={
                veiculoId
              }
              onChange={(
                event
              ) =>
                setVeiculoId(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                Selecione o veículo
              </option>

              {dados.veiculos.map(
                (
                  veiculo
                ) => (
                  <option
                    key={
                      veiculo.id
                    }
                    value={
                      veiculo.id
                    }
                  >
                    {
                      veiculo.placa
                    }

                    {veiculo.codigo_frota
                      ? ` · Frota ${veiculo.codigo_frota}`
                      : ''}

                    {veiculo.modelo
                      ? ` · ${veiculo.modelo}`
                      : ''}
                  </option>
                )
              )}
            </select>

            {veiculoSelecionado && (
              <p className="text-xs text-slate-500">
                {
                  veiculoSelecionado.fabricante ??
                  ''
                }{' '}
                {
                  veiculoSelecionado.modelo ??
                  ''
                }
              </p>
            )}
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              KM na abertura
            </span>

            <input
              type="number"
              min="0"
              value={
                km
              }
              onChange={(
                event
              ) =>
                setKm(
                  event
                    .target
                    .value
                )
              }
              placeholder="Opcional"
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Origem da OS *
            </span>

            <select
              required
              value={
                origemId
              }
              onChange={(
                event
              ) =>
                setOrigemId(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              {dados.origens.map(
                (
                  origem
                ) => (
                  <option
                    key={
                      origem.id
                    }
                    value={
                      origem.id
                    }
                  >
                    {
                      origem.nome
                    }
                  </option>
                )
              )}
            </select>
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Solicitante
            </span>

            <input
              value={
                dados.solicitanteNome
              }
              readOnly
              className="h-11 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600"
            />
          </label>


          <div className="space-y-2 md:col-span-2 xl:col-span-3">
            <span className="text-sm font-medium text-slate-700">
              Execução
            </span>

            <div className="grid max-w-xl grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  setExecucao(
                    'interna'
                  )
                }
                className={
                  execucao ===
                  'interna'
                    ? 'rounded-xl border-2 border-blue-600 bg-blue-50 p-4 text-left'
                    : 'rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300'
                }
              >
                <div className="flex items-center gap-2">
                  <Wrench
                    className={
                      execucao ===
                      'interna'
                        ? 'h-4 w-4 text-blue-700'
                        : 'h-4 w-4 text-slate-500'
                    }
                  />

                  <span className="text-sm font-semibold text-slate-800">
                    Interna
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  Executada pela própria oficina.
                </p>
              </button>


              <button
                type="button"
                onClick={() =>
                  setExecucao(
                    'externa'
                  )
                }
                className={
                  execucao ===
                  'externa'
                    ? 'rounded-xl border-2 border-blue-600 bg-blue-50 p-4 text-left'
                    : 'rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300'
                }
              >
                <div className="flex items-center gap-2">
                  <Building2
                    className={
                      execucao ===
                      'externa'
                        ? 'h-4 w-4 text-blue-700'
                        : 'h-4 w-4 text-slate-500'
                    }
                  />

                  <span className="text-sm font-semibold text-slate-800">
                    Externa
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  Encaminhada para fornecedor ou terceiro.
                </p>
              </button>
            </div>
          </div>


          {execucao ===
            'externa' && (
            <label className="space-y-2 md:col-span-2 xl:col-span-3">
              <span className="text-sm font-medium text-slate-700">
                Prestador / Oficina externa *
              </span>

              <input
                required
                value={
                  prestador
                }
                onChange={(
                  event
                ) =>
                  setPrestador(
                    event
                      .target
                      .value
                  )
                }
                placeholder="Nome do fornecedor ou oficina"
                className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
              />
            </label>
          )}
        </div>
      </section>


      {/* ===================================================
          ITENS DA OS
      =================================================== */}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="font-semibold text-slate-900">
              Itens da OS
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Registre todos os defeitos identificados no veículo.
            </p>
          </div>

          <button
            type="button"
            onClick={
              adicionarItem
            }
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
          >
            <Plus className="h-4 w-4" />

            Adicionar item
          </button>
        </div>


        <div className="space-y-4 p-6">
          {itens.map(
            (
              item,
              indice
            ) => {
              const defeitos =
                defeitosPorGrupo.get(
                  item.grupo_id
                ) ?? []

              const defeitoSelecionado =
                dados.defeitos.find(
                  (
                    defeito
                  ) =>
                    defeito.id ===
                    item.defeito_id
                )


              return (
                <div
                  key={
                    item.localId
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-5"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        {
                          indice +
                          1
                        }
                      </span>

                      <span className="text-sm font-semibold text-slate-800">
                        Item da OS
                      </span>

                      {defeitoSelecionado?.impeditivo && (
                        <span className="rounded-full bg-red-100 px-2 py-1 text-[11px] font-bold text-red-700">
                          IMPEDITIVO
                        </span>
                      )}
                    </div>

                    {itens.length >
                      1 && (
                      <button
                        type="button"
                        onClick={() =>
                          removerItem(
                            item.localId
                          )
                        }
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                        title="Remover item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>


                  <div className="grid gap-4 md:grid-cols-2">
                    <label className="space-y-2">
                      <span className="text-sm font-medium text-slate-700">
                        Sistema / Grupo *
                      </span>

                      <select
                        required
                        value={
                          item.grupo_id
                        }
                        onChange={(
                          event
                        ) =>
                          alterarGrupo(
                            item.localId,
                            event
                              .target
                              .value
                          )
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      >
                        <option value="">
                          Selecione
                        </option>

                        {dados.grupos.map(
                          (
                            grupo
                          ) => (
                            <option
                              key={
                                grupo.id
                              }
                              value={
                                grupo.id
                              }
                            >
                              {
                                grupo.nome
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>


                    <label className="space-y-2">
                      <span className="text-sm font-medium text-slate-700">
                        Defeito *
                      </span>

                      <select
                        required
                        disabled={
                          !item.grupo_id
                        }
                        value={
                          item.defeito_id
                        }
                        onChange={(
                          event
                        ) =>
                          atualizarItem(
                            item.localId,
                            {
                              defeito_id:
                                event
                                  .target
                                  .value,
                            }
                          )
                        }
                        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition disabled:cursor-not-allowed disabled:bg-slate-100 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      >
                        <option value="">
                          {item.grupo_id
                            ? 'Selecione'
                            : 'Selecione o sistema primeiro'}
                        </option>

                        {defeitos.map(
                          (
                            defeito
                          ) => (
                            <option
                              key={
                                defeito.id
                              }
                              value={
                                defeito.id
                              }
                            >
                              {
                                defeito.nome
                              }
                            </option>
                          )
                        )}
                      </select>
                    </label>


                    <label className="space-y-2 md:col-span-2">
                      <span className="text-sm font-medium text-slate-700">
                        Observação
                      </span>

                      <textarea
                        rows={3}
                        value={
                          item.observacao
                        }
                        onChange={(
                          event
                        ) =>
                          atualizarItem(
                            item.localId,
                            {
                              observacao:
                                event
                                  .target
                                  .value,
                            }
                          )
                        }
                        placeholder="Detalhes percebidos, sintomas, local da falha..."
                        className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                      />
                    </label>
                  </div>
                </div>
              )
            }
          )}
        </div>
      </section>


      {/* ===================================================
          PLANEJAMENTO
      =================================================== */}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-start gap-3 border-b border-slate-100 px-6 py-5">
          <div className="rounded-xl bg-indigo-50 p-2.5">
            <Truck className="h-5 w-5 text-indigo-700" />
          </div>

          <div>
            <h2 className="font-semibold text-slate-900">
              Planejamento
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Prioridade, responsabilidade e previsão da manutenção.
            </p>
          </div>
        </div>


        <div className="grid gap-5 p-6 md:grid-cols-2 xl:grid-cols-3">
          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Prioridade *
            </span>

            <select
              value={
                prioridade
              }
              onChange={(
                event
              ) =>
                setPrioridade(
                  event
                    .target
                    .value as
                    PrioridadeOS
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="baixa">
                Baixa
              </option>

              <option value="media">
                Média
              </option>

              <option value="alta">
                Alta
              </option>

              <option value="critica">
                Crítica
              </option>
            </select>
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Área da manutenção
            </span>

            <select
              value={
                areaId
              }
              onChange={(
                event
              ) =>
                setAreaId(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                A definir
              </option>

              {dados.areas.map(
                (
                  area
                ) => (
                  <option
                    key={
                      area.id
                    }
                    value={
                      area.id
                    }
                  >
                    {
                      area.nome
                    }
                  </option>
                )
              )}
            </select>
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Responsável
            </span>

            <select
              value={
                responsavelId
              }
              onChange={(
                event
              ) =>
                setResponsavelId(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            >
              <option value="">
                A definir
              </option>

              {dados.responsaveis.map(
                (
                  usuario
                ) => (
                  <option
                    key={
                      usuario.user_id
                    }
                    value={
                      usuario.user_id
                    }
                  >
                    {
                      usuario.nome
                    }
                  </option>
                )
              )}
            </select>
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Prazo da OS
            </span>

            <input
              type="datetime-local"
              value={
                prazo
              }
              onChange={(
                event
              ) =>
                setPrazo(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </label>


          <label className="space-y-2">
            <span className="text-sm font-medium text-slate-700">
              Retorno previsto do veículo
            </span>

            <input
              type="datetime-local"
              value={
                retornoPrevisto
              }
              onChange={(
                event
              ) =>
                setRetornoPrevisto(
                  event
                    .target
                    .value
                )
              }
              className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            />
          </label>


          <label className="flex min-h-[76px] items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <input
              type="checkbox"
              checked={
                bloqueiaVeiculo ||
                temImpeditivo
              }
              disabled={
                temImpeditivo
              }
              onChange={(
                event
              ) =>
                setBloqueiaVeiculo(
                  event
                    .target
                    .checked
                )
              }
              className="mt-1 h-4 w-4"
            />

            <div>
              <p className="text-sm font-semibold text-slate-800">
                Veículo indisponível
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {temImpeditivo
                  ? 'Um defeito impeditivo foi selecionado. A OS será marcada como bloqueante.'
                  : 'Marque quando o veículo não puder permanecer em operação.'}
              </p>
            </div>
          </label>
        </div>
      </section>


      {/* ===================================================
          ACOES
      =================================================== */}

      <div className="flex items-center justify-between pb-6">
        <p className="hidden text-xs text-slate-500 md:block">
          O número e o título da OS serão gerados automaticamente.
        </p>

        <div className="ml-auto flex items-center gap-3">
          <Link
            href="/manutencao/os"
            className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancelar
          </Link>

          <button
            type="submit"
            disabled={
              salvando
            }
            className="inline-flex h-10 min-w-[130px] items-center justify-center rounded-lg bg-[#1b4eb4] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#163f91] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {salvando
              ? 'Criando OS...'
              : 'Criar OS'}
          </button>
        </div>
      </div>
    </form>
  )
}
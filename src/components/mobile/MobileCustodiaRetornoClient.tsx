'use client'

import {
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'

import {
  FotoUpload,
} from '@/components/checklists/FotoUpload'

import type {
  FotoUploadResult,
} from '@/lib/storage'

import {
  registrarRetornoCustodia,
  type PreparacaoRetornoCustodia,
  type RetornoCustodiaResultado,
} from '@/lib/actions/custodia-retorno'

import {
  useToast,
} from '@/components/ui/Toast'


type ModoRetorno =
  | 'sem_alteracoes'
  | 'com_alteracoes'
  | null


type DivergenciaEdicao = {
  condicaoEncontrada: string
  observacao: string
  fotos: FotoUploadResult[]
}


function labelResposta(
  valor: string | null
) {
  switch (valor) {
    case 'ok':
      return 'OK'
    case 'nao_ok':
      return 'Não conforme'
    case 'nao_se_aplica':
      return 'Não se aplica'
    case 'nao_tem':
      return 'Não possui'
    default:
      return valor || 'Sem registro'
  }
}


export function MobileCustodiaRetornoClient({
  preparacao,
}: {
  preparacao: PreparacaoRetornoCustodia
}) {
  const router = useRouter()

  const {
    success,
    error: toastError,
  } = useToast()

  const [
    modo,
    setModo,
  ] = useState<ModoRetorno>(null)

  const [
    kmRetorno,
    setKmRetorno,
  ] = useState('')

  const [
    observacaoGeral,
    setObservacaoGeral,
  ] = useState('')

  const [
    divergencias,
    setDivergencias,
  ] = useState<
    Record<string, DivergenciaEdicao>
  >({})

  const [
    salvando,
    setSalvando,
  ] = useState(false)

  const [
    resultado,
    setResultado,
  ] = useState<RetornoCustodiaResultado | null>(
    null
  )


  const pendenciasPorItem = new Set(
    preparacao.pendenciasExistentes.map(
      (pendencia) => pendencia.item_id
    )
  )

  const itensSelecionados =
    preparacao.itens.filter(
      (item) =>
        Boolean(
          divergencias[item.item_id]
        )
    )


  function alternarItem(
    itemId: string
  ) {
    setDivergencias(
      (atual) => {
        const proximo = {
          ...atual,
        }

        if (proximo[itemId]) {
          delete proximo[itemId]
        } else {
          proximo[itemId] = {
            condicaoEncontrada: '',
            observacao: '',
            fotos: [],
          }
        }

        return proximo
      }
    )
  }


  function atualizarItem(
    itemId: string,
    patch: Partial<DivergenciaEdicao>
  ) {
    setDivergencias(
      (atual) => ({
        ...atual,
        [itemId]: {
          ...atual[itemId],
          ...patch,
        },
      })
    )
  }


  function obterKm() {
    if (!preparacao.exigeKmRetorno) {
      return null
    }

    const somenteNumeros =
      kmRetorno.replace(
        /\D/g,
        ''
      )

    if (!somenteNumeros) {
      throw new Error(
        'Informe o KM de retorno.'
      )
    }

    const km =
      Number(somenteNumeros)

    if (!Number.isFinite(km)) {
      throw new Error(
        'KM de retorno inválido.'
      )
    }

    if (
      preparacao.kmSaida !== null &&
      km < preparacao.kmSaida
    ) {
      throw new Error(
        'KM de retorno não pode ser menor que o KM de saída.'
      )
    }

    return km
  }


  async function confirmar() {
    if (!modo) {
      toastError(
        'Informe se o equipamento retornou sem alterações ou com alterações.'
      )
      return
    }

    try {
      const km =
        obterKm()

      if (
        modo ===
        'com_alteracoes'
      ) {
        if (
          itensSelecionados.length === 0
        ) {
          throw new Error(
            'Selecione ao menos um item que apresentou alteração.'
          )
        }

        for (
          const item of itensSelecionados
        ) {
          const divergencia =
            divergencias[item.item_id]

          if (
            !divergencia
              .condicaoEncontrada
              .trim()
          ) {
            throw new Error(
              `Informe a condição encontrada em "${item.item}".`
            )
          }

          if (
            !divergencia
              .observacao
              .trim()
          ) {
            throw new Error(
              `Preencha a observação em "${item.item}".`
            )
          }

          if (
            divergencia
              .fotos
              .length === 0
          ) {
            throw new Error(
              `Adicione uma foto em "${item.item}".`
            )
          }
        }
      }

      setSalvando(true)

      const retorno =
        await registrarRetornoCustodia({
          cicloId:
            preparacao.cicloId,

          kmRetorno:
            km,

          semDivergencias:
            modo ===
            'sem_alteracoes',

          divergencias:
            modo ===
            'com_alteracoes'
              ? itensSelecionados.map(
                  (item) => {
                    const divergencia =
                      divergencias[
                        item.item_id
                      ]

                    return {
                      item_id:
                        item.item_id,
                      condicao_encontrada:
                        divergencia
                          .condicaoEncontrada
                          .trim(),
                      observacao:
                        divergencia
                          .observacao
                          .trim(),
                      fotos:
                        divergencia.fotos,
                    }
                  }
                )
              : [],

          observacao:
            observacaoGeral ||
            undefined,
        })

      setResultado(retorno)

      success(
        modo ===
        'sem_alteracoes'
          ? 'Retorno registrado sem alterações.'
          : 'Retorno registrado com divergências.'
      )
    } catch (error) {
      toastError(
        error instanceof Error
          ? error.message
          : 'Erro ao registrar retorno.'
      )
    } finally {
      setSalvando(false)
    }
  }


  if (resultado) {
    return (
      <main className="min-h-[100dvh] bg-surface-muted px-4 py-6">
        <section className="mx-auto max-w-lg rounded-[12px] border border-line bg-white p-5">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-7 w-7" />
          </div>

          <h1 className="mt-4 text-center text-lg font-semibold text-ink">
            Custódia encerrada
          </h1>

          <p className="mt-2 text-center text-sm text-ink-muted">
            {
              resultado.ocorrencias_criadas > 0
                ? `${resultado.ocorrencias_criadas} divergência(s) registrada(s) como ocorrência.`
                : 'Equipamento devolvido sem divergências registradas.'
            }
          </p>

          {
            resultado.km_percorrido !== null && (
              <div className="mt-4 rounded-[8px] bg-surface-muted px-4 py-3 text-center">
                <p className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">
                  KM percorrido
                </p>

                <p className="mt-1 text-lg font-semibold tabular text-ink">
                  {
                    resultado
                      .km_percorrido
                      .toLocaleString(
                        'pt-BR'
                      )
                  } km
                </p>
              </div>
            )
          }

          <button
            type="button"
            onClick={() =>
              router.replace(
                '/mobile/checklists'
              )
            }
            className="mt-6 h-12 w-full rounded-[8px] bg-navy-700 text-sm font-semibold text-white"
          >
            Concluir
          </button>
        </section>
      </main>
    )
  }


  return (
    <main className="min-h-[100dvh] bg-surface-muted pb-28">
      <div className="mx-auto max-w-lg space-y-3 px-4 py-4">

        <section className="rounded-[10px] border border-line bg-white p-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-faint">
            Retorno de custódia
          </p>

          <h1 className="mt-1 text-lg font-semibold tabular text-ink">
            {preparacao.placa}
          </h1>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-ink-faint">
                Custodiante no período
              </p>

              <p className="mt-0.5 font-semibold text-ink">
                {
                  preparacao
                    .custodianteNome ??
                  'Não informado'
                }
              </p>
            </div>

            <div>
              <p className="text-ink-faint">
                Perfil
              </p>

              <p className="mt-0.5 font-semibold text-ink">
                {preparacao.perfilNome}
              </p>
            </div>

            {
              preparacao.cavaloPlaca && (
                <div>
                  <p className="text-ink-faint">
                    Cavalo associado
                  </p>

                  <p className="mt-0.5 font-semibold tabular text-ink">
                    {preparacao.cavaloPlaca}
                  </p>
                </div>
              )
            }

            {
              preparacao.kmSaida !== null && (
                <div>
                  <p className="text-ink-faint">
                    KM de saída
                  </p>

                  <p className="mt-0.5 font-semibold tabular text-ink">
                    {
                      preparacao
                        .kmSaida
                        .toLocaleString(
                          'pt-BR'
                        )
                    } km
                  </p>
                </div>
              )
            }
          </div>
        </section>


        <section className="rounded-[10px] border border-line bg-white p-4">
          <h2 className="text-sm font-semibold text-ink">
            Como o equipamento retornou?
          </h2>

          <div className="mt-3 grid gap-2">

            <button
              type="button"
              onClick={() => {
                setModo(
                  'sem_alteracoes'
                )
                setDivergencias({})
              }}
              className={
                modo ===
                'sem_alteracoes'
                  ? 'min-h-14 rounded-[8px] border border-emerald-500 bg-emerald-50 px-4 text-left'
                  : 'min-h-14 rounded-[8px] border border-line bg-white px-4 text-left'
              }
            >
              <p className="text-sm font-semibold text-ink">
                SIM, SEM ALTERAÇÕES
              </p>

              <p className="mt-0.5 text-[11px] text-ink-muted">
                Estado atual confere com o baseline recebido.
              </p>
            </button>


            <button
              type="button"
              onClick={() =>
                setModo(
                  'com_alteracoes'
                )
              }
              className={
                modo ===
                'com_alteracoes'
                  ? 'min-h-14 rounded-[8px] border border-amber-500 bg-amber-50 px-4 text-left'
                  : 'min-h-14 rounded-[8px] border border-line bg-white px-4 text-left'
              }
            >
              <p className="text-sm font-semibold text-ink">
                EXISTEM ALTERAÇÕES
              </p>

              <p className="mt-0.5 text-[11px] text-ink-muted">
                Selecione somente o que mudou desde o recebimento.
              </p>
            </button>

          </div>
        </section>


        {
          preparacao.exigeKmRetorno && (
            <section className="rounded-[10px] border border-line bg-white p-4">
              <label className="text-xs font-semibold text-ink">
                KM de retorno
              </label>

              <input
                type="text"
                inputMode="numeric"
                value={kmRetorno}
                onChange={
                  (event) =>
                    setKmRetorno(
                      event
                        .target
                        .value
                        .replace(
                          /\D/g,
                          ''
                        )
                    )
                }
                placeholder="Informe o hodômetro"
                className="mt-2 h-12 w-full rounded-[8px] border border-line bg-white px-3 text-sm tabular text-ink"
              />
            </section>
          )
        }


        {
          modo ===
          'com_alteracoes' && (
            <section className="overflow-hidden rounded-[10px] border border-amber-200 bg-white">

              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold text-ink">
                  Selecione os itens alterados
                </h2>

                <p className="mt-0.5 text-[11px] leading-4 text-ink-muted">
                  Marque somente diferenças em relação ao estado recebido.
                </p>
              </div>


              <div className="divide-y divide-line-soft">

                {
                  preparacao.itens.map(
                    (item) => {
                      const selecionado =
                        Boolean(
                          divergencias[
                            item.item_id
                          ]
                        )

                      const pendenciaAntiga =
                        pendenciasPorItem.has(
                          item.item_id
                        )

                      const edicao =
                        divergencias[
                          item.item_id
                        ]

                      return (
                        <div
                          key={item.item_id}
                          className="p-4"
                        >

                          <button
                            type="button"
                            onClick={() =>
                              alternarItem(
                                item.item_id
                              )
                            }
                            className="flex w-full items-start gap-3 text-left"
                          >

                            <span
                              className={
                                selecionado
                                  ? 'mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border border-amber-600 bg-amber-600 text-white'
                                  : 'mt-0.5 h-5 w-5 shrink-0 rounded border border-line bg-white'
                              }
                            >
                              {
                                selecionado
                                  ? '✓'
                                  : ''
                              }
                            </span>


                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-ink">
                                {item.item}
                              </span>

                              <span className="mt-0.5 block text-[10px] text-ink-faint">
                                {item.categoria}
                              </span>

                              <span className="mt-1 block text-[11px] text-ink-muted">
                                Referência: {
                                  labelResposta(
                                    item.resposta
                                  )
                                }
                                {
                                  item.observacao
                                    ? ` · ${item.observacao}`
                                    : ''
                                }
                              </span>

                              {
                                pendenciaAntiga && (
                                  <span className="mt-1.5 inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                    Pendência técnica já existente na saída
                                  </span>
                                )
                              }
                            </span>
                          </button>


                          {
                            selecionado &&
                            edicao && (
                              <div className="mt-4 space-y-3 border-t border-line-soft pt-4">

                                {
                                  pendenciaAntiga && (
                                    <div className="rounded-[8px] border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] leading-4 text-blue-900">
                                      Este item já possuía pendência técnica quando saiu. Registre divergência somente se houve nova mudança, nova avaria ou piora da condição.
                                    </div>
                                  )
                                }


                                <div>
                                  <label className="text-xs font-semibold text-ink">
                                    Condição encontrada *
                                  </label>

                                  <input
                                    type="text"
                                    value={
                                      edicao
                                        .condicaoEncontrada
                                    }
                                    onChange={
                                      (event) =>
                                        atualizarItem(
                                          item.item_id,
                                          {
                                            condicaoEncontrada:
                                              event
                                                .target
                                                .value,
                                          }
                                        )
                                    }
                                    placeholder="Ex.: novo amassado, item faltando, condição agravada"
                                    className="mt-1.5 h-11 w-full rounded-[8px] border border-line px-3 text-sm"
                                  />
                                </div>


                                <div>
                                  <label className="text-xs font-semibold text-ink">
                                    Observação *
                                  </label>

                                  <textarea
                                    rows={2}
                                    value={
                                      edicao
                                        .observacao
                                    }
                                    onChange={
                                      (event) =>
                                        atualizarItem(
                                          item.item_id,
                                          {
                                            observacao:
                                              event
                                                .target
                                                .value,
                                          }
                                        )
                                    }
                                    placeholder="Descreva objetivamente a diferença identificada"
                                    className="mt-1.5 w-full resize-none rounded-[8px] border border-line p-3 text-sm"
                                  />
                                </div>


                                <div>
                                  <label className="text-xs font-semibold text-ink">
                                    Evidência fotográfica *
                                  </label>

                                  <div className="mt-2">
                                    <FotoUpload
                                      bucket="ocorrencia-fotos"
                                      pasta={
                                        `custodia/retorno/${preparacao.cicloId}/${item.item_id}`
                                      }
                                      fotos={
                                        edicao.fotos
                                      }
                                      onChange={
                                        (fotos) =>
                                          atualizarItem(
                                            item.item_id,
                                            {
                                              fotos,
                                            }
                                          )
                                      }
                                      obrigatorio
                                      maxFotos={3}
                                    />
                                  </div>
                                </div>

                              </div>
                            )
                          }

                        </div>
                      )
                    }
                  )
                }

              </div>
            </section>
          )
        }


        <section className="rounded-[10px] border border-line bg-white p-4">
          <label className="text-xs font-semibold text-ink">
            Observação geral do retorno
          </label>

          <textarea
            rows={3}
            value={observacaoGeral}
            onChange={
              (event) =>
                setObservacaoGeral(
                  event.target.value
                )
            }
            placeholder="Opcional"
            className="mt-2 w-full resize-none rounded-[8px] border border-line p-3 text-sm"
          />
        </section>


        {
          modo ===
          'com_alteracoes' && (
            <section className="rounded-[10px] border border-amber-200 bg-amber-50 p-4">
              <div className="flex gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <p className="text-xs leading-5 text-amber-950">
                  Cada divergência gera uma ocorrência vinculada ao ciclo e ao custodiante do período. Isso não representa atribuição automática de responsabilidade pelo dano.
                </p>
              </div>
            </section>
          )
        }

      </div>


      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button
          type="button"
          disabled={
            salvando ||
            !modo
          }
          onClick={confirmar}
          className="h-12 w-full rounded-[8px] bg-navy-700 text-sm font-semibold text-white disabled:opacity-50"
        >
          {
            salvando
              ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Registrando retorno...
                  </span>
                )
              : (
                  <span className="inline-flex items-center gap-2">
                    <RotateCcw className="h-4 w-4" />
                    Confirmar retorno
                  </span>
                )
          }
        </button>
      </div>

    </main>
  )
}
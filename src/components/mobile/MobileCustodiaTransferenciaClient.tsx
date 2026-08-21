'use client'

import {
  useState,
} from 'react'

import {
  useRouter,
} from 'next/navigation'

import {
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from 'lucide-react'

import {
  FotoUpload,
} from '@/components/checklists/FotoUpload'

import type {
  FotoUploadResult,
} from '@/lib/storage'

import {
  registrarTransferenciaCustodia,
  type PreparacaoTransferenciaCustodia,
  type ResultadoTransferenciaCustodia,
} from '@/lib/actions/custodia-transferencia'

import {
  useToast,
} from '@/components/ui/Toast'


type Modo =
  | 'sem_alteracoes'
  | 'com_alteracoes'
  | null


type RespostaAtual =
  | ''
  | 'ok'
  | 'nao_ok'
  | 'nao_se_aplica'


type DivergenciaEdicao = {
  respostaAtual: RespostaAtual
  condicaoEncontrada: string
  observacao: string
  fotos: FotoUploadResult[]
}


function labelResposta(
  resposta: string | null
) {
  switch (resposta) {
    case 'ok':
      return 'OK'

    case 'nao_ok':
      return 'Não conforme'

    case 'nao_se_aplica':
      return 'Não se aplica'

    case 'nao_tem':
      return 'Não possui'

    default:
      return resposta || 'Sem registro'
  }
}


export function MobileCustodiaTransferenciaClient({
  preparacao,
}: {
  preparacao: PreparacaoTransferenciaCustodia
}) {
  const router =
    useRouter()


  const {
    success,
    error: toastError,
  } =
    useToast()


  const [
    novoMotoristaId,
    setNovoMotoristaId,
  ] =
    useState('')


  const [
    novoCavaloId,
    setNovoCavaloId,
  ] =
    useState(
      preparacao.cavaloId ??
      ''
    )


  const [
    km,
    setKm,
  ] =
    useState('')


  const [
    modo,
    setModo,
  ] =
    useState<Modo>(
      null
    )


  const [
    divergencias,
    setDivergencias,
  ] =
    useState<
      Record<
        string,
        DivergenciaEdicao
      >
    >({})


  const [
    observacaoGeral,
    setObservacaoGeral,
  ] =
    useState('')


  const [
    salvando,
    setSalvando,
  ] =
    useState(false)


  const [
    resultado,
    setResultado,
  ] =
    useState<
      ResultadoTransferenciaCustodia |
      null
    >(null)


  const pendenciasPorItem =
    new Set(
      preparacao
        .pendenciasExistentes
        .map(
          (pendencia) =>
            pendencia.item_id
        )
    )


  const itensSelecionados =
    preparacao
      .itens
      .filter(
        (item) =>
          Boolean(
            divergencias[
              item.item_id
            ]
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


        if (
          proximo[
            itemId
          ]
        ) {
          delete proximo[
            itemId
          ]
        } else {
          proximo[
            itemId
          ] = {
            respostaAtual:
              '',
            condicaoEncontrada:
              '',
            observacao:
              '',
            fotos:
              [],
          }
        }


        return proximo
      }
    )
  }


  function atualizarItem(
    itemId: string,
    patch:
      Partial<DivergenciaEdicao>
  ) {
    setDivergencias(
      (atual) => ({
        ...atual,

        [itemId]: {
          ...atual[
            itemId
          ],

          ...patch,
        },
      })
    )
  }


  function obterKm() {
    if (
      !preparacao
        .exigeKmTransferencia
    ) {
      return null
    }


    const numeros =
      km.replace(
        /\D/g,
        ''
      )


    if (!numeros) {
      throw new Error(
        'Informe o KM no momento da transferência.'
      )
    }


    const valor =
      Number(
        numeros
      )


    if (
      !Number.isFinite(
        valor
      )
    ) {
      throw new Error(
        'KM inválido.'
      )
    }


    return valor
  }


  async function confirmar() {
    if (!novoMotoristaId) {
      toastError(
        'Selecione o novo custodiante.'
      )

      return
    }


    if (
      preparacao.exigeCavalo &&
      !novoCavaloId
    ) {
      toastError(
        'Selecione o cavalo que receberá a P4.'
      )

      return
    }


    if (!modo) {
      toastError(
        'Informe se existem alterações em relação ao baseline atual.'
      )

      return
    }


    try {
      const kmTransferencia =
        obterKm()


      if (
        modo ===
        'com_alteracoes'
      ) {
        if (
          itensSelecionados
            .length === 0
        ) {
          throw new Error(
            'Selecione ao menos um item alterado.'
          )
        }


        for (
          const item of
          itensSelecionados
        ) {
          const divergencia =
            divergencias[
              item.item_id
            ]


          if (
            !divergencia
              .respostaAtual
          ) {
            throw new Error(
              `Informe o estado atual de "${item.item}".`
            )
          }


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


      setSalvando(
        true
      )


      const retorno =
        await registrarTransferenciaCustodia({
          cicloId:
            preparacao.cicloId,

          novoMotoristaId,

          novoCavaloId:
            preparacao.exigeCavalo
              ? novoCavaloId
              : null,

          km:
            kmTransferencia,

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


                    if (
                      !divergencia
                        .respostaAtual
                    ) {
                      throw new Error(
                        `Estado atual ausente em "${item.item}".`
                      )
                    }


                    return {
                      item_id:
                        item.item_id,

                      resposta_atual:
                        divergencia
                          .respostaAtual,

                      condicao_encontrada:
                        divergencia
                          .condicaoEncontrada
                          .trim(),

                      observacao:
                        divergencia
                          .observacao
                          .trim(),

                      fotos:
                        divergencia
                          .fotos,
                    }
                  }
                )
              : [],

          observacao:
            observacaoGeral ||
            undefined,
        })


      setResultado(
        retorno
      )


      success(
        `Custódia transferida. Baseline v${retorno.baseline_versao} criado.`
      )
    } catch (error) {
      toastError(
        error instanceof Error
          ? error.message
          : 'Erro ao transferir custódia.'
      )
    } finally {
      setSalvando(
        false
      )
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
            Custódia transferida
          </h1>


          <p className="mt-2 text-center text-sm text-ink-muted">
            O ciclo continua aberto com o novo custodiante.
          </p>


          <div className="mt-4 rounded-[8px] bg-surface-muted px-4 py-3 text-center">
            <p className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">
              Novo baseline
            </p>

            <p className="mt-1 text-xl font-semibold tabular text-ink">
              Versão {resultado.baseline_versao}
            </p>

            <p className="mt-1 text-[11px] text-ink-muted">
              {
                resultado.ocorrencias_criadas > 0
                  ? `${resultado.ocorrencias_criadas} divergência(s) registrada(s).`
                  : 'Nenhuma divergência registrada.'
              }
            </p>
          </div>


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
            Transferência de custódia
          </p>

          <h1 className="mt-1 text-lg font-semibold tabular text-ink">
            {preparacao.placa}
          </h1>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">

            <div>
              <p className="text-ink-faint">
                Custodiante atual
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
                Baseline atual
              </p>

              <p className="mt-0.5 font-semibold tabular text-ink">
                Versão {preparacao.baselineVersao}
              </p>
            </div>


            {
              preparacao
                .cavaloPlaca && (
                <div>
                  <p className="text-ink-faint">
                    Cavalo atual
                  </p>

                  <p className="mt-0.5 font-semibold tabular text-ink">
                    {preparacao.cavaloPlaca}
                  </p>
                </div>
              )
            }

          </div>

        </section>


        <section className="rounded-[10px] border border-line bg-white p-4">

          <label className="text-xs font-semibold text-ink">
            Novo custodiante *
          </label>

          <select
            value={novoMotoristaId}
            onChange={
              (event) =>
                setNovoMotoristaId(
                  event.target.value
                )
            }
            className="mt-2 h-12 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
          >
            <option value="">
              Selecione
            </option>

            {
              preparacao
                .motoristas
                .map(
                  (motorista) => (
                    <option
                      key={motorista.id}
                      value={motorista.id}
                    >
                      {motorista.nome}
                      {
                        motorista.matricula
                          ? ` · ${motorista.matricula}`
                          : ''
                      }
                    </option>
                  )
                )
            }
          </select>

        </section>


        {
          preparacao.exigeCavalo && (
            <section className="rounded-[10px] border border-line bg-white p-4">

              <label className="text-xs font-semibold text-ink">
                Cavalo que receberá a P4 *
              </label>

              <select
                value={novoCavaloId}
                onChange={
                  (event) =>
                    setNovoCavaloId(
                      event.target.value
                    )
                }
                className="mt-2 h-12 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
              >
                <option value="">
                  Selecione
                </option>

                {
                  preparacao
                    .cavalos
                    .map(
                      (cavalo) => (
                        <option
                          key={cavalo.id}
                          value={cavalo.id}
                        >
                          {cavalo.placa}
                          {
                            cavalo.codigo_frota
                              ? ` · Frota ${cavalo.codigo_frota}`
                              : ''
                          }
                        </option>
                      )
                    )
                }
              </select>

            </section>
          )
        }


        {
          preparacao
            .exigeKmTransferencia && (
            <section className="rounded-[10px] border border-line bg-white p-4">

              <label className="text-xs font-semibold text-ink">
                KM no momento da transferência *
              </label>

              <input
                type="text"
                inputMode="numeric"
                value={km}
                onChange={
                  (event) =>
                    setKm(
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
                className="mt-2 h-12 w-full rounded-[8px] border border-line bg-white px-3 text-sm tabular"
              />

            </section>
          )
        }


        <section className="rounded-[10px] border border-line bg-white p-4">

          <h2 className="text-sm font-semibold text-ink">
            Comparação antes da entrega
          </h2>

          <p className="mt-1 text-[11px] text-ink-muted">
            Compare o equipamento com o baseline recebido pelo custodiante atual.
          </p>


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
                O estado entregue ao próximo custodiante é igual ao baseline atual.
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
                Informe somente os itens que mudaram.
              </p>
            </button>

          </div>

        </section>


        {
          modo ===
          'com_alteracoes' && (
            <section className="overflow-hidden rounded-[10px] border border-amber-200 bg-white">

              <div className="border-b border-line px-4 py-3">
                <h2 className="text-sm font-semibold text-ink">
                  Itens alterados
                </h2>

                <p className="mt-0.5 text-[11px] text-ink-muted">
                  O novo estado informado passará a compor o próximo baseline.
                </p>
              </div>


              <div className="divide-y divide-line-soft">

                {
                  preparacao
                    .itens
                    .map(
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
                                      Pendência técnica já existente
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
                                        A pendência técnica continua independente da custódia. Registre aqui somente se o estado físico mudou.
                                      </div>
                                    )
                                  }


                                  <div>
                                    <label className="text-xs font-semibold text-ink">
                                      Estado atual *
                                    </label>

                                    <select
                                      value={
                                        edicao.respostaAtual
                                      }
                                      onChange={
                                        (event) =>
                                          atualizarItem(
                                            item.item_id,
                                            {
                                              respostaAtual:
                                                event
                                                  .target
                                                  .value as RespostaAtual,
                                            }
                                          )
                                      }
                                      className="mt-1.5 h-11 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
                                    >
                                      <option value="">
                                        Selecione
                                      </option>

                                      <option value="ok">
                                        OK
                                      </option>

                                      <option value="nao_ok">
                                        Não conforme
                                      </option>

                                      <option value="nao_se_aplica">
                                        Não se aplica
                                      </option>
                                    </select>
                                  </div>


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
                                      placeholder="Ex.: novo amassado, reparado, item faltando"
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
                                        edicao.observacao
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
                                      placeholder="Descreva a diferença identificada"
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
                                          `custodia/transferencia/${preparacao.cicloId}/${item.item_id}`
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
            Observação geral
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


        <section className="rounded-[10px] border border-blue-200 bg-blue-50 p-4">

          <div className="flex gap-3">

            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

            <p className="text-xs leading-5 text-blue-950">
              Ao confirmar, o período do custodiante atual é encerrado e um novo baseline imutável é criado para o próximo custodiante. O ciclo de custódia permanece aberto.
            </p>

          </div>

        </section>

      </div>


      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]">

        <button
          type="button"
          disabled={
            salvando ||
            !novoMotoristaId ||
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
                    Transferindo...
                  </span>
                )
              : (
                  <span className="inline-flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4" />
                    Confirmar transferência
                  </span>
                )
          }
        </button>

      </div>

    </main>
  )
}
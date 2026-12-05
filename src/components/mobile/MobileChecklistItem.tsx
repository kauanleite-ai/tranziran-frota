'use client'

import type {
  PendenciaAtivaChecklist,
} from '@/lib/actions/checklists'
import {
  useState,
} from 'react'

import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Pencil,
} from 'lucide-react'

import {
  FotoUpload,
} from '@/components/checklists/FotoUpload'

import {
  PneuDetalhamento,
} from '@/components/checklists/PneuDetalhamento'

import {
  MobileStatusButtons,
} from './MobileStatusButtons'

import type {
  RespostaEmEdicao,
} from '@/components/checklists/ItemLinha'

import type {
  StatusResposta,
} from '@/components/checklists/StatusSelector'

import type {
  DefeitoChecklistPossivel,
  PneuProblemaEdicao,
} from '@/types/checklist-defeitos'

import {
  novoPneuProblema,
  pneuProblemaCompleto,
} from '@/types/checklist-defeitos'


import {
  ChecklistDocumentoCentralCard,
} from '@/components/checklists/ChecklistDocumentoCentralCard'
type PendenciaChecklistItem =
  PendenciaAtivaChecklist & {

    validacaoSelecionada:
      boolean
  }


function labelStatusPendencia(
  status:
    string
) {

  const labels:
    Record<
      string,
      string
    > = {

      aberta:
        'Aberta',

      triagem:
        'Em triagem',

      em_execucao:
        'Em execução',

      aguardando_peca:
        'Aguardando peça',

      aguardando_terceiro:
        'Aguardando terceiro',

      aguardando_validacao:
        'Aguardando validação',
    }


  return (
    labels[status] ??
    status.replaceAll(
      '_',
      ' '
    )
  )
}

interface Props {

  numero:
    number

  total:
    number

  item: {

    id:
      string

    nome:
      string

    descricao:
      string | null

    exige_foto:
      boolean

    exige_obs_se_nao_ok:
      boolean

    item_critico:
      boolean

    foto_politica?: {
      exige_na_natureza:
        boolean

      exige_se_nao_ok:
        boolean
    }

    documento_central?:
      import(
        '@/types/checklist-documentos'
      ).DocumentoChecklistCentral |
      null
    tipo_detalhamento?:
      'padrao' |
      'pneu' |
      'foto_evidencia'

    defeitos_possiveis?:
      DefeitoChecklistPossivel[]
  }

  valor:
    RespostaEmEdicao

  onChange:
    (
      valor:
        RespostaEmEdicao
    ) => void

  pastaStorage:
    string

  pendencias?:
    PendenciaChecklistItem[]

  onAlternarValidacao?:
    (
      pendencia:
        PendenciaAtivaChecklist
    ) => void

  }


function labelResposta(
  resposta:
    StatusResposta | null
) {

  switch (
    resposta
  ) {

    case 'ok':
      return 'Conforme'

    case 'nao_ok':
      return 'Não conforme'

    case 'nao_aplica':
      return 'N/A'

    case 'nao_tem':
      return 'Não tem'

    default:
      return ''
  }
}


export function MobileChecklistItem({
  numero,
  total,
  item,
  valor,
  onChange,
  pastaStorage,
  pendencias,
  onAlternarValidacao,
  }: Props) {

  const [
    editando,
    setEditando,
  ] =
    useState(
      false
    )


  const [
    mostrarFotos,
    setMostrarFotos,
  ] =
    useState(
      false
    )


  const tipoDetalhamento =
    item.tipo_detalhamento ??
    'padrao'


  const temFoto =
    valor.fotos.length >
    0


  /*
    ==========================================================
    EVIDENCIA FOTOGRAFICA PURA

    Frente, traseira e laterais deixam de ocupar um card
    gigante com uploader aberto permanentemente.
    ==========================================================
  */

  if (
    item.documento_central
  ) {
    return (
      <ChecklistDocumentoCentralCard
        numero={numero}
        total={total}
        itemNome={
          item.nome
        }
        itemDescricao={
          item.descricao
        }
        documento={
          item.documento_central
        }
        pendenciasHistoricas={
          pendencias?.length ??
          0
        }
      />
    )
  }

  if (
    tipoDetalhamento ===
    'foto_evidencia'
  ) {

    return (

      <article className="rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-sm">

        <div className="flex items-center justify-between gap-3">

          <div className="flex min-w-0 items-center gap-2.5">

            <div
              className={
                temFoto
                  ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600'
                  : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600'
              }
            >

              {temFoto
                ? (
                  <CheckCircle2 className="h-4 w-4" />
                )
                : (
                  <Camera className="h-4 w-4" />
                )}

            </div>


            <div className="min-w-0">

              <p className="truncate text-sm font-bold text-slate-900">
                {item.nome}
              </p>


              <p
                className={
                  temFoto
                    ? 'mt-0.5 text-xs font-medium text-emerald-600'
                    : 'mt-0.5 text-xs text-slate-400'
                }
              >
                {temFoto
                  ? 'Evidência adicionada'
                  : 'Foto obrigatória'}
              </p>

            </div>

          </div>


          <button
            type="button"

            onClick={() =>
              setMostrarFotos(
                (
                  atual
                ) =>
                  !atual
              )
            }

            className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600"
          >
            {temFoto
              ? 'Alterar'
              : 'Adicionar'}
          </button>

        </div>


        {mostrarFotos && (

          <div className="mt-3 border-t border-slate-100 pt-3">

            {item.descricao && (

              <p className="mb-3 text-xs leading-relaxed text-slate-500">
                {item.descricao}
              </p>
            )}


            <FotoUpload
              draftSlot={{ kind: 'answer', id: item.id, label: item.nome }}
              bucket="checklist-fotos"

              pasta={
                `${pastaStorage}/${item.id}`
              }

              fotos={
                valor.fotos
              }

              onChange={(
                fotos
              ) => {

                onChange({
                  ...valor,

                  fotos,

                  resposta:
                    fotos.length >
                    0
                      ? 'ok'
                      : null,
                })


                if (
                  fotos.length >
                  0
                ) {
                  setMostrarFotos(
                    false
                  )
                }
              }}

              obrigatorio

              maxFotos={
                1
              }
            />

          </div>
        )}

      </article>
    )
  }


  const defeitosPossiveis =
    item.defeitos_possiveis ??
    []


  const defeitosSelecionados =
    valor.defeito_ids ??
    []


  const fotoObrigatoriaNatureza =
    Boolean(
      item
        .foto_politica
        ?.exige_na_natureza
    )


  const fotoObrigatoriaNaoConforme =
    valor.resposta ===
      'nao_ok'


  const fotoObrigatoria =
    valor.resposta !==
      null &&
    (
      fotoObrigatoriaNatureza ||
      fotoObrigatoriaNaoConforme
    )


  const obsObrigatoria =
    valor.resposta ===
      'nao_ok'


  const faltaFoto =
    fotoObrigatoria &&
    valor.fotos.length ===
      0


  const faltaObs =
    obsObrigatoria &&
    !valor.observacao.trim()


  const faltaDefeito =
    valor.resposta ===
      'nao_ok' &&
    Boolean(
      valor.defeitos_obrigatorios
    ) &&
    defeitosSelecionados.length ===
      0


  /*
    Item respondido normalmente pode recolher.

    Não conforme sempre fica aberto.
    Item com foto obrigatória pendente também permanece aberto.
  */

  const pendenciasAtivas =
    pendencias ??
    []


  const podeRecolher =
    valor.resposta !==
      null &&
    valor.resposta !==
      'nao_ok' &&
    !faltaFoto &&
    pendenciasAtivas.length ===
      0


  const recolhido =
    podeRecolher &&
    !editando


  function alterarStatus(
    resposta:
      StatusResposta
  ) {

    setMostrarFotos(
      false
    )


    if (
      resposta !==
      'nao_ok'
    ) {

      onChange({
        ...valor,

        resposta,

        defeito_ids:
          [],

        defeitos_obrigatorios:
          false,

        pneus:
          [],

        detalhamento_incompleto:
          false,
      })


      /*
        Sem foto obrigatoria:
        resposta normal recolhe imediatamente.

        Com foto obrigatoria:
        permanece aberto ate a evidencia ser adicionada.
      */

      setEditando(
        fotoObrigatoriaNatureza
      )

      return
    }


    setEditando(
      true
    )


    if (
      tipoDetalhamento ===
      'pneu'
    ) {

      onChange({
        ...valor,

        resposta,

        defeito_ids:
          [],

        defeitos_obrigatorios:
          true,

        pneus:
          valor.pneus?.length
            ? valor.pneus
            : [
                novoPneuProblema(),
              ],

        detalhamento_incompleto:
          true,
      })

      return
    }


    const selecaoAutomatica =
      defeitosPossiveis.length ===
        1
        ? [
            defeitosPossiveis[0]
              .id,
          ]
        : defeitosSelecionados


    onChange({
      ...valor,

      resposta,

      defeito_ids:
        selecaoAutomatica,

      defeitos_obrigatorios:
        defeitosPossiveis.length >
        0,

      detalhamento_incompleto:
        false,
    })
  }


  function alternarDefeito(
    defeitoId:
      string
  ) {

    const existe =
      defeitosSelecionados.includes(
        defeitoId
      )


    onChange({
      ...valor,

      defeito_ids:
        existe
          ? defeitosSelecionados.filter(
              (
                id
              ) =>
                id !==
                defeitoId
            )
          : [
              ...defeitosSelecionados,
              defeitoId,
            ],

      defeitos_obrigatorios:
        defeitosPossiveis.length >
        0,
    })
  }


  function atualizarPneus(
    pneus:
      PneuProblemaEdicao[]
  ) {

    const completos =
      pneus.length >
        0 &&
      pneus.every(
        pneuProblemaCompleto
      )


    const ids =
      [
        ...new Set(
          pneus.flatMap(
            (
              pneu
            ) =>
              pneu.defeito_ids
          )
        ),
      ]


    onChange({
      ...valor,

      pneus,

      defeito_ids:
        ids,

      defeitos_obrigatorios:
        true,

      detalhamento_incompleto:
        !completos,
    })
  }


  /*
    ==========================================================
    ESTADO RECOLHIDO

    Conforme / N-A respondido vira uma unica linha.
    ==========================================================
  */

  if (
    recolhido
  ) {

    return (

      <button
        type="button"

        onClick={() =>
          setEditando(
            true
          )
        }

        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-left shadow-sm transition active:scale-[0.99]"
      >

        <div className="min-w-0">

          <p className="truncate text-sm font-semibold text-slate-800">
            {item.nome}
          </p>


          {fotoObrigatoriaNatureza &&
            temFoto && (

            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600">

              <Camera className="h-3 w-3" />

              Evidência anexada

            </p>
          )}

        </div>


        <div className="flex shrink-0 items-center gap-2">

          <span
            className={
              valor.resposta ===
                'ok'
                ? 'inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700'
                : 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600'
            }
          >

            {valor.resposta ===
              'ok' && (

              <CheckCircle2 className="h-3.5 w-3.5" />
            )}

            {
              labelResposta(
                valor.resposta
              )
            }

          </span>


          <Pencil className="h-3.5 w-3.5 text-slate-300" />

        </div>

      </button>
    )
  }


  return (

    <article
      className={
        valor.resposta ===
          'nao_ok'
          ? 'rounded-2xl border border-red-200 bg-white p-3 shadow-sm'
          : 'rounded-2xl border border-slate-200 bg-white p-3 shadow-sm'
      }
    >

      {/* CABECALHO */}

      <div className="mb-3 flex items-start justify-between gap-3">

        <div className="min-w-0">

          <div className="flex items-center gap-2">

            <h3 className="text-[15px] font-bold leading-tight text-slate-950">
              {item.nome}
            </h3>


            {item.item_critico && (

              <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
            )}

          </div>


          {item.descricao && (

            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
              {item.descricao}
            </p>
          )}

        </div>


        <span className="shrink-0 text-[10px] font-semibold text-slate-300">
          {numero}/{total}
        </span>

      </div>


      {/* ====================================================
          P5.6-B
          PENDENCIA JA REGISTRADA
      ===================================================== */}

      {
        pendenciasAtivas.length >
          0 &&
        (
          <div
            className="
              mb-3
              space-y-2
              rounded-xl
              border border-amber-200
              bg-amber-50
              p-3
            "
          >

            <div>

              <p
                className="
                  text-[10px]
                  font-bold
                  uppercase
                  tracking-[0.08em]
                  text-amber-700
                "
              >
                Pendência já registrada
              </p>


              <p
                className="
                  mt-1
                  text-xs
                  leading-relaxed
                  text-amber-900/75
                "
              >
                Esta pendência já possui tratativa.
                Continue inspecionando o item normalmente.
              </p>

            </div>


            {
              pendenciasAtivas.map(
                (
                  pendencia
                ) => (

                  <div
                    key={
                      [
                        pendencia.ordem_id,
                        pendencia.defeito_id,

                        JSON.stringify(
                          pendencia
                            .contexto_chave ??
                          {}
                        ),
                      ].join('-')
                    }
                    className="
                      rounded-lg
                      border border-amber-200
                      bg-white
                      p-3
                    "
                  >

                    <div
                      className="
                        flex
                        items-start
                        justify-between
                        gap-3
                      "
                    >

                      <div
                        className="
                          min-w-0
                          flex-1
                        "
                      >

                        <p
                          className="
                            text-sm
                            font-bold
                            text-slate-900
                          "
                        >
                          {
                            pendencia
                              .defeito_nome
                          }
                        </p>


                        <p
                          className="
                            mt-0.5
                            text-[11px]
                            font-medium
                            text-slate-500
                          "
                        >
                          OS #{
                            pendencia
                              .ordem_numero
                          }

                          {
                            pendencia
                              .modulo_nome
                              ? ` · ${pendencia.modulo_nome}`
                              : ''
                          }
                        </p>

                      </div>


                      <span
                        className="
                          shrink-0
                          rounded-full
                          bg-amber-100
                          px-2 py-1
                          text-[10px]
                          font-bold
                          text-amber-800
                        "
                      >
                        {
                          labelStatusPendencia(
                            pendencia
                              .status_ordem
                          )
                        }
                      </span>

                    </div>


                    <div
                      className="
                        mt-3
                        grid
                        grid-cols-2
                        gap-2
                      "
                    >

                      <a
                        href={
                          `/os/${pendencia.ordem_id}`
                        }
                        className="
                          flex min-h-10
                          items-center
                          justify-center
                          rounded-lg
                          border border-slate-200
                          bg-white
                          px-2
                          text-xs
                          font-semibold
                          text-slate-700
                        "
                      >
                        Ver OS
                      </a>


                      <button
                        type="button"
                        onClick={() =>
                          onAlternarValidacao?.(
                            pendencia
                          )
                        }
                        className={
                          pendencia
                            .validacaoSelecionada

                            ? `
                                flex min-h-10
                                items-center
                                justify-center
                                rounded-lg
                                border border-emerald-300
                                bg-emerald-50
                                px-2
                                text-xs
                                font-semibold
                                text-emerald-700
                              `

                            : `
                                flex min-h-10
                                items-center
                                justify-center
                                rounded-lg
                                border border-amber-300
                                bg-amber-100
                                px-2
                                text-xs
                                font-semibold
                                text-amber-900
                              `
                        }
                      >

                        {
                          pendencia
                            .validacaoSelecionada
                            ? 'Validação será solicitada'
                            : 'Aparenta corrigida'
                        }

                      </button>

                    </div>


                    <button
                      type="button"
                      onClick={() =>
                        setEditando(
                          true
                        )
                      }
                      className="
                        mt-2
                        flex min-h-9
                        w-full
                        items-center
                        justify-center
                        rounded-lg
                        text-xs
                        font-semibold
                        text-slate-600
                      "
                    >
                      Registrar outro problema
                    </button>

                  </div>
                )
              )
            }

          </div>
        )
      }

      {/* RESPOSTA */}

      <MobileStatusButtons
        value={
          valor.resposta
        }

        onChange={
          alterarStatus
        }
      />


      {valor.resposta && (

        <div className="mt-3 space-y-3">


          {/* ================================================
              PNEUS
          ================================================= */}

          {valor.resposta ===
            'nao_ok' &&
            tipoDetalhamento ===
              'pneu' && (

            <div className="rounded-2xl border border-red-100 bg-red-50 p-3">

              <PneuDetalhamento
                defeitos={
                  defeitosPossiveis
                }

                pneus={
                  valor.pneus ??
                  []
                }

                onChange={
                  atualizarPneus
                }

                mobile
              />

            </div>
          )}


          {/* ================================================
              DEFEITO UNICO
          ================================================= */}

          {valor.resposta ===
            'nao_ok' &&
            tipoDetalhamento !==
              'pneu' &&
            defeitosPossiveis.length ===
              1 && (

            <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5">

              <p className="text-[11px] font-semibold uppercase tracking-wide text-red-500">
                Problema identificado
              </p>


              <p className="mt-1 text-sm font-bold text-slate-900">
                {
                  defeitosPossiveis[0]
                    .nome
                }
              </p>


              <p className="mt-0.5 text-[10px] font-bold uppercase text-slate-400">
                {
                  defeitosPossiveis[0]
                    .grupo_nome
                }
              </p>

            </div>
          )}


          {/* ================================================
              MULTIPLOS DEFEITOS
          ================================================= */}

          {valor.resposta ===
            'nao_ok' &&
            tipoDetalhamento !==
              'pneu' &&
            defeitosPossiveis.length >
              1 && (

            <div className="rounded-2xl border border-red-100 bg-red-50 p-3">

              <p className="text-sm font-bold text-red-950">
                O que foi identificado? *
              </p>


              <div className="mt-2 space-y-1.5">

                {defeitosPossiveis.map(
                  (
                    defeito
                  ) => {

                    const selecionado =
                      defeitosSelecionados.includes(
                        defeito.id
                      )


                    return (

                      <label
                        key={
                          defeito.id
                        }
                        className={
                          selecionado
                            ? 'flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-300 bg-white px-3 py-2.5'
                            : 'flex cursor-pointer items-start gap-2.5 rounded-xl border border-red-100 bg-white px-3 py-2.5'
                        }
                      >

                        <input
                          type="checkbox"

                          checked={
                            selecionado
                          }

                          onChange={() =>
                            alternarDefeito(
                              defeito.id
                            )
                          }

                          className="mt-0.5 h-4 w-4 shrink-0"
                        />


                        <div className="min-w-0">

                          <p className="text-xs font-semibold leading-snug text-slate-800">
                            {
                              defeito.nome
                            }
                          </p>


                          <p className="mt-0.5 text-[9px] font-bold uppercase text-slate-400">
                            {
                              defeito.grupo_nome
                            }
                          </p>

                        </div>

                      </label>
                    )
                  }
                )}

              </div>

            </div>
          )}


          {/* ================================================
              FOTO COMPACTA

              Foto aparece:
              - quando obrigatoria
              - ou quando for nao conforme

              Mas o uploader so abre quando solicitado.
          ================================================= */}

          {(
            fotoObrigatoriaNatureza ||
            valor.resposta ===
              'nao_ok'
          ) && (

            <div className="rounded-xl border border-slate-200 bg-slate-50">

              <div className="flex items-center justify-between gap-3 px-3 py-2.5">

                <div className="flex min-w-0 items-center gap-2">

                  <Camera
                    className={
                      temFoto
                        ? 'h-4 w-4 shrink-0 text-emerald-600'
                        : 'h-4 w-4 shrink-0 text-slate-400'
                    }
                  />


                  <div className="min-w-0">

                    <p className="text-xs font-bold text-slate-700">

                      {temFoto
                        ? `${valor.fotos.length} foto${valor.fotos.length > 1 ? 's' : ''} adicionada${valor.fotos.length > 1 ? 's' : ''}`
                        : 'Evidência fotográfica'}

                    </p>


                    <p
                      className={
                        fotoObrigatoria
                          ? 'mt-0.5 text-[10px] font-semibold text-red-500'
                          : 'mt-0.5 text-[10px] text-slate-400'
                      }
                    >
                      {fotoObrigatoria
                        ? 'Obrigatória'
                        : 'Opcional'}
                    </p>

                  </div>

                </div>


                <button
                  type="button"

                  onClick={() =>
                    setMostrarFotos(
                      (
                        atual
                      ) =>
                        !atual
                    )
                  }

                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-700"
                >
                  {mostrarFotos
                    ? 'Fechar'
                    : temFoto
                      ? 'Alterar'
                      : 'Adicionar'}
                </button>

              </div>


              {mostrarFotos && (

                <div className="border-t border-slate-200 p-3">

                  <FotoUpload
                    draftSlot={{ kind: 'answer', id: item.id, label: item.nome }}
                    bucket="checklist-fotos"

                    pasta={
                      pastaStorage
                    }

                    fotos={
                      valor.fotos
                    }

                    onChange={(
                      fotos
                    ) => {

                      onChange({
                        ...valor,
                        fotos,
                      })


                      if (
                        fotos.length >
                          0 &&
                        valor.resposta !==
                          'nao_ok'
                      ) {

                        setMostrarFotos(
                          false
                        )

                        setEditando(
                          false
                        )
                      }
                    }}

                    obrigatorio={
                      fotoObrigatoria
                    }

                    maxFotos={
                      4
                    }
                  />

                </div>
              )}

            </div>
          )}


          {/* ================================================
              OBSERVACAO

              Todo nao conforme possui observacao obrigatoria.
          ================================================= */}

          {valor.resposta ===
            'nao_ok' && (

            <div>

              <label className="mb-1.5 block text-xs font-bold text-slate-700">

                Observação

                <span className="ml-1 text-red-500">
                  *
                </span>

              </label>


              <textarea
                value={
                  valor.observacao
                }

                onChange={(
                  event
                ) =>
                  onChange({
                    ...valor,

                    observacao:
                      event.target.value,
                  })
                }

                placeholder="Descreva o problema encontrado..."

                rows={
                  2
                }

                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

            </div>
          )}


          {/* ================================================
              PENDENCIAS
          ================================================= */}

          {(
            faltaFoto ||
            faltaObs ||
            faltaDefeito ||
            valor.detalhamento_incompleto
          ) && (

            <div className="rounded-xl bg-orange-50 px-3 py-2 text-xs font-medium leading-relaxed text-orange-700">

              {faltaDefeito &&
                'Selecione o problema encontrado. '}

              {valor.detalhamento_incompleto &&
                'Complete a identificação do pneu. '}

              {faltaFoto &&
                'Adicione a foto obrigatória. '}

              {faltaObs &&
                'Preencha a observação.'}

            </div>
          )}


          {/* ================================================
              RECOLHER MANUALMENTE
          ================================================= */}

          {valor.resposta !==
            'nao_ok' &&
            !faltaFoto &&
            editando && (

            <button
              type="button"

              onClick={() =>
                setEditando(
                  false
                )
              }

              className="flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold text-slate-400"
            >

              <ChevronDown className="h-3.5 w-3.5" />

              Recolher item

            </button>
          )}

        </div>
      )}

    </article>
  )
}
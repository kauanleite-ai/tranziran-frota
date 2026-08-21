'use client'

import {
  AlertTriangle,
  Camera,
} from 'lucide-react'

import {
  StatusSelector,
  type StatusResposta,
} from './StatusSelector'

import {
  FotoUpload,
} from './FotoUpload'

import {
  PneuDetalhamento,
} from './PneuDetalhamento'

import type {
  FotoUploadResult,
} from '@/lib/storage'

import type {
  DefeitoChecklistPossivel,
  PneuProblemaEdicao,
} from '@/types/checklist-defeitos'

import {
  novoPneuProblema,
  pneuProblemaCompleto,
} from '@/types/checklist-defeitos'


export type RespostaEmEdicao = {
  resposta:
    StatusResposta | null

  observacao:
    string

  fotos:
    FotoUploadResult[]

  defeito_ids?:
    string[]

  defeitos_obrigatorios?:
    boolean

  pneus?:
    PneuProblemaEdicao[]

  detalhamento_incompleto?:
    boolean
}


interface ItemLinhaProps {

  item: {
    id: string

    nome: string

    descricao:
      string | null

    exige_foto:
      boolean

    exige_obs_se_nao_ok:
      boolean

    item_critico:
      boolean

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
}


export function ItemLinha({
  item,
  valor,
  onChange,
  pastaStorage,
}: ItemLinhaProps) {

  const tipoDetalhamento =
    item.tipo_detalhamento ??
    'padrao'


  /*
    Evidencia fotografica pura.

    Nao ha OK / N / A / N-A.
    Ao adicionar a foto a resposta fica automaticamente OK,
    apenas para permitir que o motor existente considere
    o campo concluido.
  */

  if (
    tipoDetalhamento ===
    'foto_evidencia'
  ) {

    return (

      <div className="space-y-3 p-4">

        <div>

          <div className="flex items-center gap-2">

            <Camera className="h-4 w-4 text-blue-600" />

            <p className="text-sm font-semibold text-slate-800">
              {item.nome}
            </p>

          </div>


          {item.descricao && (

            <p className="mt-1 text-xs text-slate-500">
              {item.descricao}
            </p>
          )}

        </div>


        <FotoUpload
          bucket="checklist-fotos"

          pasta={
            `${pastaStorage}/${item.id}`
          }

          fotos={
            valor.fotos
          }

          onChange={(
            fotos
          ) =>
            onChange({
              ...valor,

              fotos,

              resposta:
                fotos.length >
                0
                  ? 'ok'
                  : null,
            })
          }

          obrigatorio

          maxFotos={
            1
          }
        />

      </div>
    )
  }


  const defeitosPossiveis =
    item.defeitos_possiveis ??
    []


  const defeitosSelecionados =
    valor.defeito_ids ??
    []


  const precisaObs =
    item.exige_obs_se_nao_ok &&
    valor.resposta ===
      'nao_ok'


  const obsFaltando =
    precisaObs &&
    !valor.observacao.trim()


  const fotoFaltando =
    item.exige_foto &&
    valor.fotos.length ===
      0 &&
    valor.resposta !==
      null


  const defeitoFaltando =
    valor.resposta ===
      'nao_ok' &&
    Boolean(
      valor.defeitos_obrigatorios
    ) &&
    defeitosSelecionados.length ===
      0


  function alterarStatus(
    resposta:
      StatusResposta
  ) {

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

      return
    }


    if (
      tipoDetalhamento ===
      'pneu'
    ) {

      const pneus =
        valor.pneus?.length
          ? valor.pneus
          : [
              novoPneuProblema(),
            ]


      onChange({
        ...valor,

        resposta,

        defeito_ids:
          [],

        defeitos_obrigatorios:
          true,

        pneus,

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
            (pneu) =>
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


  return (

    <div className="space-y-3 p-4">

      <div className="flex flex-wrap items-start justify-between gap-3">

        <div className="min-w-0 flex-1">

          <div className="flex flex-wrap items-center gap-2">

            <p className="text-sm font-medium text-slate-800">
              {item.nome}
            </p>


            {item.item_critico && (

              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
            )}

          </div>


          {item.descricao && (

            <p className="mt-0.5 text-xs text-slate-400">
              {item.descricao}
            </p>
          )}

        </div>


        <StatusSelector
          value={
            valor.resposta
          }

          onChange={
            alterarStatus
          }
        />

      </div>


      {valor.resposta && (

        <div className="space-y-3 pt-1">


          {/* PNEUS */}

          {valor.resposta ===
            'nao_ok' &&
            tipoDetalhamento ===
              'pneu' && (

            <div className="rounded-xl border border-red-100 bg-red-50/50 p-3">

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
              />

            </div>
          )}


          {/* DEFEITOS PADRAO */}

          {valor.resposta ===
            'nao_ok' &&
            tipoDetalhamento !==
              'pneu' &&
            defeitosPossiveis.length >
              0 && (

            <div className="rounded-xl border border-red-100 bg-red-50/50 p-3">

              <p className="mb-1 text-sm font-semibold text-slate-800">
                O que foi identificado? *
              </p>

              <p className="mb-3 text-xs text-slate-500">
                Selecione todos os problemas encontrados.
              </p>


              <div className="grid gap-2 sm:grid-cols-2">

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
                            ? 'cursor-pointer rounded-lg border border-red-300 bg-white p-3'
                            : 'cursor-pointer rounded-lg border border-slate-200 bg-white p-3'
                        }
                      >

                        <div className="flex items-start gap-2">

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
                            className="mt-0.5 h-4 w-4"
                          />


                          <div>

                            <p className="text-sm font-medium text-slate-800">
                              {
                                defeito.nome
                              }
                            </p>

                            <p className="mt-1 text-[10px] font-semibold text-slate-400">
                              {
                                defeito.grupo_nome
                              }
                            </p>

                          </div>

                        </div>

                      </label>
                    )
                  }
                )}

              </div>

            </div>
          )}


          {/* FOTO
              Nao conforme pode receber foto,
              mas so e obrigatoria quando exige_foto=true.
          */}

          {(
            item.exige_foto ||
            valor.resposta ===
              'nao_ok'
          ) && (

            <FotoUpload
              bucket="checklist-fotos"

              pasta={
                pastaStorage
              }

              fotos={
                valor.fotos
              }

              onChange={(
                fotos
              ) =>
                onChange({
                  ...valor,
                  fotos,
                })
              }

              obrigatorio={
                item.exige_foto
              }
            />
          )}


          {/* OBSERVACAO */}

          {(
            precisaObs ||
            valor.resposta ===
              'nao_ok'
          ) && (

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

              placeholder="Descreva detalhes do que foi encontrado..."

              rows={
                2
              }

              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 ${
                obsFaltando
                  ? 'border-orange-300 bg-orange-50'
                  : 'border-slate-200'
              }`}
            />
          )}


          {(
            obsFaltando ||
            fotoFaltando ||
            defeitoFaltando ||
            valor.detalhamento_incompleto
          ) && (

            <p className="text-xs font-medium text-orange-600">

              {defeitoFaltando &&
                'Selecione o problema identificado. '}

              {valor.detalhamento_incompleto &&
                'Complete a identificação do pneu. '}

              {obsFaltando &&
                'Observação obrigatória. '}

              {fotoFaltando &&
                'Foto obrigatória.'}

            </p>
          )}

        </div>
      )}

    </div>
  )
}
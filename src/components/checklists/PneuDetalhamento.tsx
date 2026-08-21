'use client'

import {
  Plus,
  Trash2,
} from 'lucide-react'

import type {
  DefeitoChecklistPossivel,
  PneuProblemaEdicao,
} from '@/types/checklist-defeitos'

import {
  novoPneuProblema,
  pneuProblemaCompleto,
} from '@/types/checklist-defeitos'


interface Props {
  defeitos:
    DefeitoChecklistPossivel[]

  pneus:
    PneuProblemaEdicao[]

  onChange:
    (
      pneus:
        PneuProblemaEdicao[]
    ) => void

  mobile?:
    boolean
}


export function PneuDetalhamento({
  defeitos,
  pneus,
  onChange,
  mobile = false,
}: Props) {

  const lista =
    pneus.length > 0
      ? pneus
      : [
          novoPneuProblema(),
        ]


  function atualizar(
    localId: string,
    alteracao:
      Partial<PneuProblemaEdicao>
  ) {

    onChange(
      lista.map(
        (pneu) =>
          pneu.localId ===
            localId
            ? {
                ...pneu,
                ...alteracao,
              }
            : pneu
      )
    )
  }


  function alterarLado(
    pneu:
      PneuProblemaEdicao,

    lado:
      PneuProblemaEdicao['lado']
  ) {

    if (
      lado ===
      'estepe'
    ) {

      atualizar(
        pneu.localId,
        {
          lado:
            'estepe',

          eixo:
            '',

          posicao:
            'estepe',
        }
      )

      return
    }


    atualizar(
      pneu.localId,
      {
        lado,

        posicao:
          pneu.posicao ===
            'estepe'
            ? ''
            : pneu.posicao,
      }
    )
  }


  function alternarDefeito(
    pneu:
      PneuProblemaEdicao,

    defeitoId:
      string
  ) {

    const existe =
      pneu.defeito_ids.includes(
        defeitoId
      )


    atualizar(
      pneu.localId,
      {
        defeito_ids:
          existe
            ? pneu.defeito_ids.filter(
                (id) =>
                  id !==
                  defeitoId
              )
            : [
                ...pneu.defeito_ids,
                defeitoId,
              ],
      }
    )
  }


  function adicionar() {

    const ultimo =
      lista[
        lista.length - 1
      ]


    if (
      ultimo &&
      !pneuProblemaCompleto(
        ultimo
      )
    ) {
      return
    }


    onChange([
      ...lista,
      novoPneuProblema(),
    ])
  }


  function remover(
    localId:
      string
  ) {

    if (
      lista.length <=
      1
    ) {
      return
    }


    onChange(
      lista.filter(
        (pneu) =>
          pneu.localId !==
          localId
      )
    )
  }


  return (

    <div className="space-y-3">

      <div>

        <p
          className={
            mobile
              ? 'text-sm font-bold text-red-950'
              : 'text-sm font-semibold text-slate-800'
          }
        >
          Qual pneu apresenta problema?
        </p>

        <p className="mt-1 text-xs text-slate-500">
          Informe lado, eixo, posição e defeito. Você pode adicionar mais de um pneu.
        </p>

      </div>


      {lista.map(
        (
          pneu,
          indice
        ) => (

          <div
            key={
              pneu.localId
            }
            className={
              mobile
                ? 'rounded-2xl border border-red-200 bg-white p-3'
                : 'rounded-xl border border-slate-200 bg-white p-4'
            }
          >

            <div className="mb-3 flex items-center justify-between">

              <p className="text-sm font-bold text-slate-800">
                Pneu {indice + 1}
              </p>


              {lista.length >
                1 && (

                <button
                  type="button"
                  onClick={() =>
                    remover(
                      pneu.localId
                    )
                  }
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}

            </div>


            {/* LADO */}

            <div className="mb-3">

              <p className="mb-1.5 text-xs font-semibold text-slate-600">
                Lado
              </p>

              <div className="grid grid-cols-3 gap-2">

                {[
                  [
                    'E',
                    'Esquerdo',
                  ],

                  [
                    'D',
                    'Direito',
                  ],

                  [
                    'estepe',
                    'Estepe',
                  ],
                ].map(
                  (
                    opcao
                  ) => {

                    const value =
                      opcao[0] as
                        PneuProblemaEdicao['lado']


                    return (

                      <button
                        key={
                          value
                        }
                        type="button"
                        onClick={() =>
                          alterarLado(
                            pneu,
                            value
                          )
                        }
                        className={
                          pneu.lado ===
                          value
                            ? 'rounded-lg border-2 border-blue-600 bg-blue-50 px-2 py-2 text-xs font-bold text-blue-800'
                            : 'rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-semibold text-slate-600'
                        }
                      >
                        {
                          opcao[1]
                        }
                      </button>
                    )
                  }
                )}

              </div>

            </div>


            {pneu.lado !==
              'estepe' && (

              <>
                {/* EIXO */}

                <div className="mb-3">

                  <p className="mb-1.5 text-xs font-semibold text-slate-600">
                    Eixo
                  </p>

                  <div className="grid grid-cols-2 gap-2">

                    {[
                      '1',
                      '2',
                    ].map(
                      (
                        eixo
                      ) => (

                        <button
                          key={
                            eixo
                          }
                          type="button"
                          onClick={() =>
                            atualizar(
                              pneu.localId,
                              {
                                eixo:
                                  eixo as
                                    '1' |
                                    '2',
                              }
                            )
                          }
                          className={
                            pneu.eixo ===
                            eixo
                              ? 'rounded-lg border-2 border-blue-600 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800'
                              : 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600'
                          }
                        >
                          {eixo}º eixo
                        </button>
                      )
                    )}

                  </div>

                </div>


                {/* POSICAO */}

                <div className="mb-3">

                  <p className="mb-1.5 text-xs font-semibold text-slate-600">
                    Posição
                  </p>

                  <div className="grid grid-cols-2 gap-2">

                    {[
                      [
                        'interno',
                        'Interno',
                      ],

                      [
                        'externo',
                        'Externo',
                      ],
                    ].map(
                      (
                        opcao
                      ) => (

                        <button
                          key={
                            opcao[0]
                          }
                          type="button"
                          onClick={() =>
                            atualizar(
                              pneu.localId,
                              {
                                posicao:
                                  opcao[0] as
                                    'interno' |
                                    'externo',
                              }
                            )
                          }
                          className={
                            pneu.posicao ===
                            opcao[0]
                              ? 'rounded-lg border-2 border-blue-600 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800'
                              : 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600'
                          }
                        >
                          {
                            opcao[1]
                          }
                        </button>
                      )
                    )}

                  </div>

                </div>
              </>
            )}


            {/* DEFEITOS */}

            <div>

              <p className="mb-1.5 text-xs font-semibold text-slate-600">
                Problema encontrado
              </p>

              <div className="space-y-1.5">

                {defeitos.map(
                  (
                    defeito
                  ) => {

                    const selecionado =
                      pneu.defeito_ids.includes(
                        defeito.id
                      )


                    return (

                      <label
                        key={
                          defeito.id
                        }
                        className={
                          selecionado
                            ? 'flex cursor-pointer items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-2.5'
                            : 'flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 bg-white p-2.5'
                        }
                      >

                        <input
                          type="checkbox"
                          checked={
                            selecionado
                          }
                          onChange={() =>
                            alternarDefeito(
                              pneu,
                              defeito.id
                            )
                          }
                          className="mt-0.5 h-4 w-4 shrink-0"
                        />


                        <span className="text-xs font-medium text-slate-700">
                          {
                            defeito.nome
                          }
                        </span>

                      </label>
                    )
                  }
                )}

              </div>

            </div>


            {!pneuProblemaCompleto(
              pneu
            ) && (

              <p className="mt-3 text-xs font-medium text-orange-600">
                Complete lado, eixo, posição e problema deste pneu.
              </p>
            )}

          </div>
        )
      )}


      <button
        type="button"
        onClick={
          adicionar
        }
        className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
      >
        <Plus className="h-4 w-4" />

        Adicionar outro pneu
      </button>

    </div>
  )
}
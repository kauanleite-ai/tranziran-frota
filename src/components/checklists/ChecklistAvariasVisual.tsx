'use client'

import {
  CarFront,
  CheckCircle2,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react'

import {
  FotoUpload,
} from '@/components/checklists/FotoUpload'

import {
  TIPOS_AVARIA_VISUAL,
  ZONAS_AVARIA_VISUAL,
  type AvariasVisuaisEstado,
  type AvariaVisualEdicao,
} from '@/lib/checklist-avarias'


function criarIdLocal() {
  if (
    typeof crypto !==
      'undefined' &&
    'randomUUID' in crypto
  ) {
    return crypto.randomUUID()
  }


  return (
    Date.now()
      .toString(36) +
    Math.random()
      .toString(36)
      .slice(2)
  )
}


export function ChecklistAvariasVisual({
  value,
  onChange,
  pastaStorage,
}: {
  value:
    AvariasVisuaisEstado

  onChange:
    (
      value:
        AvariasVisuaisEstado
    ) => void

  pastaStorage: string
}) {
  function marcarSemAvarias() {
    onChange({
      modo:
        'sem_avarias',

      avarias:
        [],
    })
  }


  function marcarComAvarias() {
    onChange({
      ...value,

      modo:
        'com_avarias',
    })
  }


  function adicionarZona(
    zona:
      typeof ZONAS_AVARIA_VISUAL[number]
  ) {
    const nova:
      AvariaVisualEdicao = {
        local_id:
          criarIdLocal(),

        zona_codigo:
          zona.codigo,

        zona_nome:
          zona.nome,

        tipo_avaria:
          '',

        descricao:
          '',

        fotos:
          [],
      }


    onChange({
      modo:
        'com_avarias',

      avarias: [
        ...value.avarias,
        nova,
      ],
    })
  }


  function atualizarAvaria(
    localId: string,
    patch:
      Partial<AvariaVisualEdicao>
  ) {
    onChange({
      ...value,

      avarias:
        value.avarias.map(
          (avaria) =>
            avaria.local_id ===
            localId
              ? {
                  ...avaria,
                  ...patch,
                }
              : avaria
        ),
    })
  }


  function removerAvaria(
    localId: string
  ) {
    onChange({
      modo:
        'com_avarias',

      avarias:
        value.avarias.filter(
          (avaria) =>
            avaria.local_id !==
            localId
        ),
    })
  }


  const contagemPorZona =
    new Map<
      string,
      number
    >()


  for (
    const avaria of
    value.avarias
  ) {
    contagemPorZona.set(
      avaria.zona_codigo,
      (
        contagemPorZona.get(
          avaria.zona_codigo
        ) ??
        0
      ) +
        1
    )
  }


  return (
    <section className="overflow-hidden rounded-[10px] border border-line bg-white">

      <header className="border-b border-line px-4 py-4">

        <div className="flex items-start gap-3">

          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-blue-50 text-blue-700">
            <CarFront className="h-5 w-5" />
          </div>


          <div>

            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-blue-700">
              REG.002 / REG.003
            </p>

            <h2 className="mt-0.5 text-sm font-semibold text-ink">
              Mapa visual de avarias
            </h2>

            <p className="mt-1 text-[11px] leading-4 text-ink-muted">
              Registre o estado visual da carroceria. Este bloco não é uma pergunta OK/NOK e não cria OS automaticamente.
            </p>

          </div>

        </div>

      </header>


      <div className="space-y-4 p-4">

        <div className="grid gap-2 md:grid-cols-2">

          <button
            type="button"
            onClick={
              marcarSemAvarias
            }
            className={
              value.modo ===
                'sem_avarias'
                ? 'min-h-14 rounded-[8px] border border-emerald-500 bg-emerald-50 px-4 py-3 text-left'
                : 'min-h-14 rounded-[8px] border border-line bg-white px-4 py-3 text-left'
            }
          >

            <div className="flex items-center gap-2">

              <CheckCircle2 className="h-4 w-4 text-emerald-600" />

              <p className="text-sm font-semibold text-ink">
                SEM AVARIAS VISUAIS
              </p>

            </div>

            <p className="mt-1 text-[10px] leading-4 text-ink-muted">
              Confirmo que não identifiquei avarias adicionais no mapa visual.
            </p>

          </button>


          <button
            type="button"
            onClick={
              marcarComAvarias
            }
            className={
              value.modo ===
                'com_avarias'
                ? 'min-h-14 rounded-[8px] border border-amber-500 bg-amber-50 px-4 py-3 text-left'
                : 'min-h-14 rounded-[8px] border border-line bg-white px-4 py-3 text-left'
            }
          >

            <div className="flex items-center gap-2">

              <MapPin className="h-4 w-4 text-amber-700" />

              <p className="text-sm font-semibold text-ink">
                REGISTRAR AVARIAS
              </p>

            </div>

            <p className="mt-1 text-[10px] leading-4 text-ink-muted">
              Selecione a região, descreva e fotografe cada avaria encontrada.
            </p>

          </button>

        </div>


        {
          value.modo ===
            'com_avarias' && (
            <>

              <div className="rounded-[12px] border border-slate-200 bg-slate-50 p-4">

                <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  Frente do veículo
                </p>


                <div className="mx-auto grid max-w-sm grid-cols-2 gap-2">

                  {
                    ZONAS_AVARIA_VISUAL.map(
                      (zona) => {

                        const ampla =
                          zona.codigo ===
                            'dianteira' ||
                          zona.codigo ===
                            'traseira'


                        return (
                          <button
                            key={
                              zona.codigo
                            }
                            type="button"
                            onClick={() =>
                              adicionarZona(
                                zona
                              )
                            }
                            className={
                              `relative min-h-14 rounded-[10px] border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 active:bg-blue-50 ${
                                ampla
                                  ? 'col-span-2'
                                  : ''
                              }`
                            }
                          >

                            <span>
                              {zona.nome}
                            </span>


                            {
                              (
                                contagemPorZona.get(
                                  zona.codigo
                                ) ??
                                0
                              ) >
                                0 && (
                                <span className="absolute right-1.5 top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-amber-600 px-1 text-[9px] font-bold text-white">
                                  {
                                    contagemPorZona.get(
                                      zona.codigo
                                    )
                                  }
                                </span>
                              )
                            }


                            <Plus className="mx-auto mt-1 h-3.5 w-3.5 text-slate-400" />

                          </button>
                        )
                      }
                    )
                  }

                </div>


                <p className="mt-3 text-center text-[10px] text-slate-500">
                  Toque na região para adicionar uma avaria.
                </p>

              </div>


              {
                value.avarias.length ===
                  0
                  ? (
                      <div className="rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-3 text-center">

                        <p className="text-xs text-amber-800">
                          Nenhuma região selecionada ainda.
                        </p>

                      </div>
                    )
                  : (
                      <div className="space-y-3">

                        {
                          value.avarias.map(
                            (
                              avaria,
                              index
                            ) => (
                              <article
                                key={
                                  avaria.local_id
                                }
                                className="rounded-[10px] border border-amber-200 bg-white p-4"
                              >

                                <div className="flex items-start justify-between gap-3">

                                  <div>

                                    <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-amber-700">
                                      Avaria {index + 1}
                                    </p>

                                    <p className="mt-0.5 text-sm font-semibold text-ink">
                                      {avaria.zona_nome}
                                    </p>

                                  </div>


                                  <button
                                    type="button"
                                    onClick={() =>
                                      removerAvaria(
                                        avaria.local_id
                                      )
                                    }
                                    className="grid h-9 w-9 place-items-center rounded-[8px] border border-red-200 bg-red-50 text-red-600"
                                    aria-label="Remover avaria"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>

                                </div>


                                <div className="mt-4 space-y-3">

                                  <div>

                                    <label className="text-xs font-semibold text-ink">
                                      Tipo de avaria *
                                    </label>

                                    <select
                                      value={
                                        avaria.tipo_avaria
                                      }
                                      onChange={
                                        (
                                          event
                                        ) =>
                                          atualizarAvaria(
                                            avaria.local_id,
                                            {
                                              tipo_avaria:
                                                event
                                                  .target
                                                  .value as
                                                  AvariaVisualEdicao['tipo_avaria'],
                                            }
                                          )
                                      }
                                      className="mt-1.5 h-11 w-full rounded-[8px] border border-line bg-white px-3 text-sm"
                                    >

                                      <option value="">
                                        Selecione
                                      </option>

                                      {
                                        TIPOS_AVARIA_VISUAL.map(
                                          (
                                            tipo
                                          ) => (
                                            <option
                                              key={
                                                tipo.codigo
                                              }
                                              value={
                                                tipo.codigo
                                              }
                                            >
                                              {tipo.nome}
                                            </option>
                                          )
                                        )
                                      }

                                    </select>

                                  </div>


                                  <div>

                                    <label className="text-xs font-semibold text-ink">
                                      Descrição *
                                    </label>

                                    <textarea
                                      rows={2}
                                      value={
                                        avaria.descricao
                                      }
                                      onChange={
                                        (
                                          event
                                        ) =>
                                          atualizarAvaria(
                                            avaria.local_id,
                                            {
                                              descricao:
                                                event
                                                  .target
                                                  .value,
                                            }
                                          )
                                      }
                                      placeholder="Ex.: risco de aproximadamente 20 cm próximo à maçaneta."
                                      className="mt-1.5 w-full resize-none rounded-[8px] border border-line p-3 text-sm"
                                    />

                                  </div>


                                  <div>

                                    <label className="text-xs font-semibold text-ink">
                                      Evidência fotográfica *
                                    </label>

                                    <div className="mt-2">

                                      <FotoUpload
                                        draftSlot={{ kind: 'damage', id: avaria.local_id, label: avaria.zona_nome || 'Avaria' }}
                                        bucket="checklist-fotos"
                                        pasta={
                                          `${pastaStorage}/${avaria.local_id}`
                                        }
                                        fotos={
                                          avaria.fotos
                                        }
                                        onChange={
                                          (
                                            fotos
                                          ) =>
                                            atualizarAvaria(
                                              avaria.local_id,
                                              {
                                                fotos,
                                              }
                                            )
                                        }
                                        obrigatorio
                                        maxFotos={
                                          3
                                        }
                                      />

                                    </div>

                                  </div>

                                </div>

                              </article>
                            )
                          )
                        }

                      </div>
                    )
              }

            </>
          )
        }


        {
          value.modo ===
            'sem_avarias' && (
            <div className="flex gap-3 rounded-[8px] border border-emerald-200 bg-emerald-50 px-3 py-3">

              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />

              <p className="text-[11px] leading-4 text-emerald-900">
                A confirmação “sem avarias visuais” será gravada no histórico deste checklist.
              </p>

            </div>
          )
        }

      </div>

    </section>
  )
}
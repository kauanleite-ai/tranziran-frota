'use client'

import {
  useMemo,
  useState,
  useTransition,
} from 'react'

import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Settings2,
  Truck,
  X,
} from 'lucide-react'

import {
  useRouter,
} from 'next/navigation'

import {
  configurarPlanoRevisaoCavalo,
} from '@/lib/actions/revisoes'

import {
  useToast,
} from '@/components/ui/Toast'


type Plano = {

  id:
    string

  codigo:
    string

  nome:
    string

  fabricante_referencia:
    string |
    null

  intervalo_km:
    number

  observacao:
    string |
    null

  ativo:
    boolean
}


type Revisao = {

  veiculo_id:
    string

  placa:
    string

  codigo_frota:
    string |
    null

  fabricante:
    string |
    null

  modelo:
    string |
    null

  ano:
    number |
    null

  km_atual:
    number |
    null

  plano_id:
    string |
    null

  plano_codigo:
    string |
    null

  plano_nome:
    string |
    null

  intervalo_km:
    number |
    null

  km_ultima_revisao:
    number |
    null

  rotina_veiculo_id:
    string |
    null

  base_calculo_km:
    number |
    null

  ultima_execucao_km:
    number |
    null

  proxima_execucao_km:
    number |
    null

  status_revisao:
    'sem_plano' |
    'sem_base' |
    'vencida' |
    'proxima' |
    'em_dia'

  km_restantes:
    number |
    null
}


interface Props {

  planos:
    Plano[]

  revisoes:
    Revisao[]

  indisponivel?:
    string |
    null
}


function numero(
  value:
    number |
    null
) {

  if (
    value ===
      null
  ) {

    return '—'
  }


  return new Intl.NumberFormat(
    'pt-BR'
  )
    .format(
      value
    )
}


function statusLabel(
  status:
    Revisao[
      'status_revisao'
    ]
) {

  if (
    status ===
      'vencida'
  ) {
    return 'Vencida'
  }


  if (
    status ===
      'proxima'
  ) {
    return 'Próxima'
  }


  if (
    status ===
      'em_dia'
  ) {
    return 'Em dia'
  }


  if (
    status ===
      'sem_base'
  ) {
    return 'Sem base'
  }


  return 'Sem plano'
}


function statusClasses(
  status:
    Revisao[
      'status_revisao'
    ]
) {

  if (
    status ===
      'vencida'
  ) {

    return `
      border-red-200
      bg-red-50
      text-red-700
    `
  }


  if (
    status ===
      'proxima'
  ) {

    return `
      border-amber-200
      bg-amber-50
      text-amber-700
    `
  }


  if (
    status ===
      'em_dia'
  ) {

    return `
      border-emerald-200
      bg-emerald-50
      text-emerald-700
    `
  }


  return `
    border-slate-200
    bg-slate-100
    text-slate-600
  `
}


export function RevisaoCavalosClient({

  planos,
  revisoes,
  indisponivel,

}: Props) {

  const router =
    useRouter()


  const {
    success,
    error:
      toastError,
  } =
    useToast()


  const [
    editando,
    setEditando,
  ] =
    useState<
      Revisao |
      null
    >(
      null
    )


  const [
    planoId,
    setPlanoId,
  ] =
    useState('')


  const [
    kmUltima,
    setKmUltima,
  ] =
    useState('')


  const [
    isPending,
    startTransition,
  ] =
    useTransition()


  const resumo =
    useMemo(
      () => {

        return {

          semPlano:
            revisoes.filter(
              (
                item
              ) =>
                item
                  .status_revisao ===
                'sem_plano'
            ).length,

          vencidas:
            revisoes.filter(
              (
                item
              ) =>
                item
                  .status_revisao ===
                'vencida'
            ).length,

          proximas:
            revisoes.filter(
              (
                item
              ) =>
                item
                  .status_revisao ===
                'proxima'
            ).length,
        }
      },
      [
        revisoes,
      ]
    )


  function abrir(
    revisao:
      Revisao
  ) {

    setEditando(
      revisao
    )


    setPlanoId(
      revisao
        .plano_id ??
      ''
    )


    setKmUltima(
      revisao
        .km_ultima_revisao !==
        null
        ? String(
            revisao
              .km_ultima_revisao
          )
        : ''
    )
  }


  function fechar() {

    if (isPending) {
      return
    }


    setEditando(
      null
    )

    setPlanoId('')
    setKmUltima('')
  }


  function salvar() {

    if (!editando) {
      return
    }


    if (!planoId) {

      toastError(
        'Selecione o plano de revisão.'
      )

      return
    }


    const kmNumero =
      kmUltima.trim()
        ? Number(
            kmUltima
          )
        : null


    if (
      kmNumero !==
        null &&
      (
        !Number.isFinite(
          kmNumero
        ) ||
        kmNumero <
          0
      )
    ) {

      toastError(
        'KM da última revisão inválido.'
      )

      return
    }


    startTransition(
      async () => {

        try {

          await configurarPlanoRevisaoCavalo(
            {

              veiculoId:
                editando
                  .veiculo_id,

              planoId,

              kmUltimaRevisao:
                kmNumero,
            }
          )


          success(
            `Plano de revisão de ${editando.placa} atualizado.`
          )


          setEditando(
            null
          )

          setPlanoId('')
          setKmUltima('')


          router.refresh()
        }
        catch (
          error
        ) {

          toastError(
            error instanceof Error
              ? error.message
              : 'Não foi possível configurar a revisão.'
          )
        }
      }
    )
  }


  return (

    <section
      className="
        overflow-hidden
        rounded-xl
        border border-slate-200
        bg-white
      "
    >

      <header
        className="
          border-b
          border-slate-200
          px-4 py-4
          md:px-5
        "
      >

        <div
          className="
            flex
            flex-col
            gap-3
            lg:flex-row
            lg:items-center
            lg:justify-between
          "
        >

          <div>

            <div
              className="
                flex
                items-center
                gap-2
              "
            >

              <Gauge
                className="
                  h-5 w-5
                  text-blue-600
                "
              />


              <h2
                className="
                  text-base
                  font-bold
                  text-slate-900
                "
              >
                Revisões preventivas por KM
              </h2>

            </div>


            <p
              className="
                mt-1
                max-w-3xl
                text-xs
                leading-relaxed
                text-slate-500
              "
            >
              O KM gera alertas para programação da revisão.
              O vencimento não bloqueia automaticamente o cavalo.
            </p>

          </div>


          {
            !indisponivel &&
            (
              <div
                className="
                  flex
                  flex-wrap
                  gap-2
                  text-xs
                "
              >

                <span
                  className="
                    rounded-full
                    bg-slate-100
                    px-3 py-1.5
                    font-semibold
                    text-slate-600
                  "
                >
                  Sem plano: {
                    resumo.semPlano
                  }
                </span>


                <span
                  className="
                    rounded-full
                    bg-red-50
                    px-3 py-1.5
                    font-semibold
                    text-red-700
                  "
                >
                  Vencidas: {
                    resumo.vencidas
                  }
                </span>


                <span
                  className="
                    rounded-full
                    bg-amber-50
                    px-3 py-1.5
                    font-semibold
                    text-amber-700
                  "
                >
                  Próximas: {
                    resumo.proximas
                  }
                </span>

              </div>
            )
          }

        </div>

      </header>


      {
        indisponivel
          ? (

            <div
              className="
                flex
                items-start
                gap-3
                bg-amber-50
                p-5
              "
            >

              <AlertTriangle
                className="
                  mt-0.5
                  h-5 w-5
                  shrink-0
                  text-amber-600
                "
              />


              <div>

                <p
                  className="
                    text-sm
                    font-semibold
                    text-amber-900
                  "
                >
                  Configuração de revisões ainda indisponível
                </p>


                <p
                  className="
                    mt-1
                    text-xs
                    leading-relaxed
                    text-amber-800
                  "
                >
                  A interface está pronta, mas a migration 033
                  ainda não foi aplicada ao banco.
                </p>

              </div>

            </div>
          )
          : revisoes.length ===
              0
            ? (

              <div
                className="
                  p-8
                  text-center
                "
              >

                <Truck
                  className="
                    mx-auto
                    h-8 w-8
                    text-slate-300
                  "
                />


                <p
                  className="
                    mt-2
                    text-sm
                    font-semibold
                    text-slate-700
                  "
                >
                  Nenhum cavalo com perfil configurado
                </p>


                <p
                  className="
                    mt-1
                    text-xs
                    text-slate-500
                  "
                >
                  Os cavalos aparecerão aqui após o vínculo
                  explícito com o perfil Cavalo.
                </p>

              </div>
            )
            : (

              <div
                className="
                  divide-y
                  divide-slate-100
                "
              >

                {
                  revisoes.map(
                    (
                      revisao
                    ) => (

                      <article
                        key={
                          revisao
                            .veiculo_id
                        }
                        className="
                          p-4
                          md:p-5
                        "
                      >

                        <div
                          className="
                            flex
                            flex-col
                            gap-4
                            xl:flex-row
                            xl:items-center
                          "
                        >

                          <div
                            className="
                              min-w-0
                              xl:w-[250px]
                            "
                          >

                            <div
                              className="
                                flex
                                flex-wrap
                                items-center
                                gap-2
                              "
                            >

                              <span
                                className="
                                  text-base
                                  font-bold
                                  tracking-wide
                                  text-slate-900
                                "
                              >
                                {
                                  revisao
                                    .placa
                                }
                              </span>


                              {
                                revisao
                                  .codigo_frota &&
                                (
                                  <span
                                    className="
                                      rounded-full
                                      bg-slate-100
                                      px-2
                                      py-0.5
                                      text-[10px]
                                      font-semibold
                                      text-slate-500
                                    "
                                  >
                                    Frota {
                                      revisao
                                        .codigo_frota
                                    }
                                  </span>
                                )
                              }

                            </div>


                            <p
                              className="
                                mt-1
                                text-xs
                                text-slate-500
                              "
                            >
                              {
                                [
                                  revisao.fabricante,
                                  revisao.modelo,
                                ]
                                  .filter(
                                    Boolean
                                  )
                                  .join(' ') ||
                                'Cavalo'
                              }
                            </p>

                          </div>


                          <div
                            className="
                              grid
                              flex-1
                              grid-cols-2
                              gap-3
                              sm:grid-cols-3
                              xl:grid-cols-5
                            "
                          >

                            <Info
                              titulo="KM atual"
                              valor={
                                `${numero(
                                  revisao
                                    .km_atual
                                )} km`
                              }
                            />


                            <Info
                              titulo="Plano"
                              valor={
                                revisao
                                  .plano_nome ??
                                'Não configurado'
                              }
                            />


                            <Info
                              titulo="Última revisão"
                              valor={
                                revisao
                                  .km_ultima_revisao !==
                                  null
                                  ? `${numero(
                                      revisao
                                        .km_ultima_revisao
                                    )} km`
                                  : '—'
                              }
                            />


                            <Info
                              titulo="Próxima"
                              valor={
                                revisao
                                  .proxima_execucao_km !==
                                  null
                                  ? `${numero(
                                      revisao
                                        .proxima_execucao_km
                                    )} km`
                                  : '—'
                              }
                            />


                            <Info
                              titulo="Restante"
                              valor={
                                revisao
                                  .km_restantes !==
                                  null
                                  ? `${numero(
                                      revisao
                                        .km_restantes
                                    )} km`
                                  : '—'
                              }
                            />

                          </div>


                          <div
                            className="
                              flex
                              items-center
                              gap-2
                              xl:w-[220px]
                              xl:justify-end
                            "
                          >

                            <span
                              className={
                                `
                                rounded-full
                                border
                                px-2.5 py-1
                                text-[10px]
                                font-bold
                                uppercase
                                tracking-wide
                                ${statusClasses(
                                  revisao
                                    .status_revisao
                                )}
                                `
                              }
                            >
                              {
                                statusLabel(
                                  revisao
                                    .status_revisao
                                )
                              }
                            </span>


                            <button
                              type="button"
                              onClick={() =>
                                abrir(
                                  revisao
                                )
                              }
                              className="
                                inline-flex
                                h-9
                                items-center
                                gap-2
                                rounded-lg
                                border
                                border-slate-200
                                bg-white
                                px-3
                                text-xs
                                font-semibold
                                text-slate-700
                                transition
                                hover:bg-slate-50
                              "
                            >

                              <Settings2
                                className="
                                  h-4 w-4
                                "
                              />

                              Configurar

                            </button>

                          </div>

                        </div>

                      </article>
                    )
                  )
                }

              </div>
            )
      }


      {
        editando &&
        (
          <div
            className="
              fixed
              inset-0
              z-[110]
              flex
              items-center
              justify-center
              bg-black/45
              p-4
            "
          >

            <div
              className="
                w-full
                max-w-lg
                overflow-hidden
                rounded-2xl
                bg-white
                shadow-2xl
              "
            >

              <header
                className="
                  flex
                  items-start
                  justify-between
                  border-b
                  border-slate-200
                  px-5 py-4
                "
              >

                <div>

                  <p
                    className="
                      text-[10px]
                      font-bold
                      uppercase
                      tracking-[0.08em]
                      text-blue-600
                    "
                  >
                    Plano de revisão
                  </p>


                  <h3
                    className="
                      mt-1
                      text-lg
                      font-bold
                      text-slate-900
                    "
                  >
                    {
                      editando
                        .placa
                    }
                  </h3>


                  <p
                    className="
                      mt-0.5
                      text-xs
                      text-slate-500
                    "
                  >
                    KM atual: {
                      numero(
                        editando
                          .km_atual
                      )
                    }
                  </p>

                </div>


                <button
                  type="button"
                  onClick={
                    fechar
                  }
                  disabled={
                    isPending
                  }
                  className="
                    grid
                    h-9 w-9
                    place-items-center
                    rounded-lg
                    text-slate-400
                    hover:bg-slate-100
                  "
                >

                  <X
                    className="
                      h-5 w-5
                    "
                  />

                </button>

              </header>


              <div
                className="
                  space-y-4
                  px-5 py-5
                "
              >

                <div>

                  <label
                    className="
                      mb-1.5
                      block
                      text-xs
                      font-semibold
                      text-slate-700
                    "
                  >
                    Plano
                  </label>


                  <select
                    value={
                      planoId
                    }
                    onChange={
                      (
                        event
                      ) =>
                        setPlanoId(
                          event
                            .target
                            .value
                        )
                    }
                    className="
                      h-11
                      w-full
                      rounded-lg
                      border border-slate-200
                      bg-white
                      px-3
                      text-sm
                      outline-none
                      focus:border-blue-400
                    "
                  >

                    <option value="">
                      Selecione...
                    </option>


                    {
                      planos.map(
                        (
                          plano
                        ) => (

                          <option
                            key={
                              plano.id
                            }
                            value={
                              plano.id
                            }
                          >
                            {
                              plano.nome
                            }
                          </option>
                        )
                      )
                    }

                  </select>

                </div>


                <div>

                  <label
                    className="
                      mb-1.5
                      block
                      text-xs
                      font-semibold
                      text-slate-700
                    "
                  >
                    KM da última revisão
                  </label>


                  <input
                    type="number"
                    min="0"
                    value={
                      kmUltima
                    }
                    onChange={
                      (
                        event
                      ) =>
                        setKmUltima(
                          event
                            .target
                            .value
                        )
                    }
                    placeholder="Se conhecido"
                    className="
                      h-11
                      w-full
                      rounded-lg
                      border border-slate-200
                      px-3
                      text-sm
                      outline-none
                      focus:border-blue-400
                    "
                  />


                  <p
                    className="
                      mt-1.5
                      text-[11px]
                      leading-relaxed
                      text-slate-500
                    "
                  >
                    Se informado, este KM será a referência real
                    para a próxima revisão. Caso contrário, o
                    sistema utilizará o marco disponível do
                    checklist-base.
                  </p>

                </div>


                {
                  planoId &&
                  (
                    <div
                      className="
                        rounded-lg
                        border border-blue-100
                        bg-blue-50
                        p-3
                      "
                    >

                      <p
                        className="
                          text-xs
                          font-semibold
                          text-blue-900
                        "
                      >
                        {
                          planos.find(
                            (
                              item
                            ) =>
                              item.id ===
                              planoId
                          )
                            ?.nome
                        }
                      </p>


                      <p
                        className="
                          mt-1
                          text-[11px]
                          leading-relaxed
                          text-blue-700
                        "
                      >
                        Próxima revisão será recalculada
                        automaticamente a partir do marco informado.
                      </p>

                    </div>
                  )
                }

              </div>


              <footer
                className="
                  flex
                  justify-end
                  gap-2
                  border-t
                  border-slate-200
                  bg-slate-50
                  px-5 py-4
                "
              >

                <button
                  type="button"
                  onClick={
                    fechar
                  }
                  disabled={
                    isPending
                  }
                  className="
                    h-10
                    rounded-lg
                    border border-slate-200
                    bg-white
                    px-4
                    text-sm
                    font-semibold
                    text-slate-600
                  "
                >
                  Cancelar
                </button>


                <button
                  type="button"
                  onClick={
                    salvar
                  }
                  disabled={
                    isPending
                  }
                  className="
                    inline-flex
                    h-10
                    items-center
                    gap-2
                    rounded-lg
                    bg-blue-600
                    px-4
                    text-sm
                    font-semibold
                    text-white
                    transition
                    hover:bg-blue-700
                    disabled:opacity-50
                  "
                >

                  <CheckCircle2
                    className="
                      h-4 w-4
                    "
                  />

                  {
                    isPending
                      ? 'Salvando...'
                      : 'Salvar plano'
                  }

                </button>

              </footer>

            </div>

          </div>
        )
      }

    </section>
  )
}


function Info({

  titulo,
  valor,

}: {

  titulo:
    string

  valor:
    string
}) {

  return (

    <div
      className="
        min-w-0
      "
    >

      <p
        className="
          text-[9px]
          font-bold
          uppercase
          tracking-[0.07em]
          text-slate-400
        "
      >
        {titulo}
      </p>


      <p
        className="
          mt-1
          truncate
          text-xs
          font-semibold
          text-slate-700
        "
        title={
          valor
        }
      >
        {valor}
      </p>

    </div>
  )
}
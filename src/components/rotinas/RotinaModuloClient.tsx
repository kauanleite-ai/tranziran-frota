'use client'

import {
  useMemo,
  useState,
  useTransition,
} from 'react'

import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CircleGauge,
  Gauge,
  Search,
  Wrench,
  X,
} from 'lucide-react'

import {
  useRouter,
} from 'next/navigation'

import {
  registrarExecucaoRotina,
} from '@/lib/actions/rotinas'

import {
  useToast,
} from '@/components/ui/Toast'


type StatusRotina =
  | 'inativa'
  | 'sem_base'
  | 'vencida'
  | 'proxima'
  | 'em_dia'


type RotinaModuloRow = {

  rotina_veiculo_id:
    string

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

  km_atual:
    number |
    null

  rotina_id:
    string

  rotina_codigo:
    string

  rotina_nome:
    string

  periodicidade_tipo:
    'dias' |
    'km'

  modulo_gestor_nome:
    string

  modulo_executor_nome:
    string |
    null

  intervalo_dias:
    number |
    null

  intervalo_km:
    number |
    null

  ultima_execucao_em:
    string |
    null

  ultima_execucao_km:
    number |
    null

  proxima_execucao_em:
    string |
    null

  proxima_execucao_km:
    number |
    null

  status_calculado:
    StatusRotina

  km_restantes:
    number |
    null

  dias_restantes:
    number |
    null
}


interface Props {

  codigoModulo:
    string

  rotinas:
    RotinaModuloRow[]

  indisponivel?:
    string |
    null
}


const statusOrdem:
Record<
  StatusRotina,
  number
> = {

  vencida:
    0,

  proxima:
    1,

  sem_base:
    2,

  em_dia:
    3,

  inativa:
    4,
}


const statusLabel:
Record<
  StatusRotina,
  string
> = {

  vencida:
    'Vencida',

  proxima:
    'Próxima',

  sem_base:
    'Sem base',

  em_dia:
    'Em dia',

  inativa:
    'Inativa',
}


function formatarData(
  value:
    string |
    null
) {

  if (!value) {
    return '—'
  }


  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      day:
        '2-digit',

      month:
        '2-digit',

      year:
        'numeric',
    }
  )
    .format(
      new Date(
        value
      )
    )
}


function formatarNumero(
  numero:
    number |
    null
) {

  if (
    numero ===
      null
  ) {
    return '—'
  }


  return new Intl.NumberFormat(
    'pt-BR'
  )
    .format(
      numero
    )
}


function statusClasses(
  status:
    StatusRotina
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


  if (
    status ===
      'sem_base'
  ) {

    return `
      border-slate-200
      bg-slate-100
      text-slate-600
    `
  }


  return `
    border-slate-200
    bg-slate-50
    text-slate-400
  `
}


export function RotinaModuloClient({

  codigoModulo,
  rotinas,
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
    busca,
    setBusca,
  ] =
    useState('')


  const [
    filtroStatus,
    setFiltroStatus,
  ] =
    useState<
      '' |
      StatusRotina
    >(
      ''
    )


  const [
    executando,
    setExecutando,
  ] =
    useState<
      RotinaModuloRow |
      null
    >(
      null
    )


  const [
    km,
    setKm,
  ] =
    useState('')


  const [
    observacao,
    setObservacao,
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

        const base = {
          vencida:
            0,

          proxima:
            0,

          sem_base:
            0,

          em_dia:
            0,
        }


        for (
          const rotina
          of rotinas
        ) {

          if (
            rotina.status_calculado ===
              'vencida'
          ) {
            base.vencida +=
              1
          }


          if (
            rotina.status_calculado ===
              'proxima'
          ) {
            base.proxima +=
              1
          }


          if (
            rotina.status_calculado ===
              'sem_base'
          ) {
            base.sem_base +=
              1
          }


          if (
            rotina.status_calculado ===
              'em_dia'
          ) {
            base.em_dia +=
              1
          }
        }


        return base
      },
      [
        rotinas,
      ]
    )


  const filtradas =
    useMemo(
      () => {

        const termo =
          busca
            .trim()
            .toLocaleLowerCase(
              'pt-BR'
            )


        return [
          ...rotinas,
        ]

          .filter(
            (
              rotina
            ) => {

              if (
                filtroStatus &&
                rotina
                  .status_calculado !==
                  filtroStatus
              ) {

                return false
              }


              if (!termo) {

                return true
              }


              const texto =
                [
                  rotina.placa,
                  rotina.codigo_frota,
                  rotina.fabricante,
                  rotina.modelo,
                  rotina.rotina_nome,
                  rotina.modulo_executor_nome,
                ]
                  .filter(
                    Boolean
                  )
                  .join(' ')
                  .toLocaleLowerCase(
                    'pt-BR'
                  )


              return texto.includes(
                termo
              )
            }
          )

          .sort(
            (
              a,
              b
            ) => {

              const prioridade =
                statusOrdem[
                  a.status_calculado
                ] -
                statusOrdem[
                  b.status_calculado
                ]


              if (
                prioridade !==
                  0
              ) {

                return prioridade
              }


              return a.placa.localeCompare(
                b.placa,
                'pt-BR',
                {
                  numeric:
                    true,
                }
              )
            }
          )
      },
      [
        busca,
        filtroStatus,
        rotinas,
      ]
    )


  function abrirExecucao(
    rotina:
      RotinaModuloRow
  ) {

    setExecutando(
      rotina
    )


    setKm(
      rotina.km_atual !==
        null
        ? String(
            rotina.km_atual
          )
        : ''
    )


    setObservacao('')
  }


  function fecharExecucao() {

    if (isPending) {
      return
    }


    setExecutando(
      null
    )

    setKm('')
    setObservacao('')
  }


  function salvarExecucao() {

    if (!executando) {
      return
    }


    const kmNumero =
      km.trim()
        ? Number(
            km
          )
        : undefined


    if (
      kmNumero !==
        undefined &&
      (
        !Number.isFinite(
          kmNumero
        ) ||
        kmNumero <
          0
      )
    ) {

      toastError(
        'Informe um KM válido.'
      )

      return
    }


    startTransition(
      async () => {

        try {

          await registrarExecucaoRotina(
            {

              rotinaVeiculoId:
                executando
                  .rotina_veiculo_id,

              codigoModulo,

              km:
                kmNumero,

              observacao:
                observacao
                  .trim() ||
                undefined,
            }
          )


          success(
            `${executando.rotina_nome} registrada com sucesso.`
          )


          setExecutando(
            null
          )

          setKm('')
          setObservacao('')


          router.refresh()
        }
        catch (
          error
        ) {

          toastError(
            error instanceof Error
              ? error.message
              : 'Não foi possível registrar a rotina.'
          )
        }
      }
    )
  }


  if (
    indisponivel
  ) {

    return (

      <div
        className="
          rounded-xl
          border border-amber-200
          bg-amber-50
          p-5
        "
      >

        <div
          className="
            flex
            items-start
            gap-3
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

            <h2
              className="
                text-sm
                font-semibold
                text-amber-900
              "
            >
              Estrutura de rotina ainda não disponível no banco
            </h2>


            <p
              className="
                mt-1
                text-sm
                leading-relaxed
                text-amber-800
              "
            >
              A interface já está preparada, mas as migrations
              031 e 032 ainda não foram aplicadas ao ambiente.
            </p>

          </div>

        </div>

      </div>
    )
  }


  return (

    <div
      className="
        space-y-5
      "
    >

      {/* ====================================================
          RESUMO
      ===================================================== */}

      <section
        className="
          grid
          grid-cols-2
          gap-3
          xl:grid-cols-4
        "
      >

        <ResumoCard
          titulo="Vencidas"
          valor={
            resumo.vencida
          }
          descricao="Precisam de programação"
          tipo="danger"
        />


        <ResumoCard
          titulo="Próximas"
          valor={
            resumo.proxima
          }
          descricao="Entraram na janela de alerta"
          tipo="warning"
        />


        <ResumoCard
          titulo="Sem base"
          valor={
            resumo.sem_base
          }
          descricao="Precisam de marco inicial"
          tipo="neutral"
        />


        <ResumoCard
          titulo="Em dia"
          valor={
            resumo.em_dia
          }
          descricao="Dentro da programação"
          tipo="success"
        />

      </section>


      {/* ====================================================
          FILTROS
      ===================================================== */}

      <section
        className="
          rounded-xl
          border border-slate-200
          bg-white
          p-4
        "
      >

        <div
          className="
            flex
            flex-col
            gap-3
            lg:flex-row
            lg:items-center
          "
        >

          <div
            className="
              relative
              flex-1
            "
          >

            <Search
              className="
                absolute
                left-3
                top-1/2
                h-4 w-4
                -translate-y-1/2
                text-slate-400
              "
            />


            <input
              value={
                busca
              }
              onChange={
                (
                  event
                ) =>
                  setBusca(
                    event
                      .target
                      .value
                  )
              }
              placeholder="Buscar placa, frota, modelo ou rotina..."
              className="
                h-10
                w-full
                rounded-lg
                border border-slate-200
                bg-white
                pl-9 pr-3
                text-sm
                outline-none
                transition
                focus:border-blue-400
              "
            />

          </div>


          <select
            value={
              filtroStatus
            }
            onChange={
              (
                event
              ) =>
                setFiltroStatus(
                  event
                    .target
                    .value as
                      '' |
                      StatusRotina
                )
            }
            className="
              h-10
              rounded-lg
              border border-slate-200
              bg-white
              px-3
              text-sm
              text-slate-700
              outline-none
              focus:border-blue-400
            "
          >

            <option value="">
              Todos os status
            </option>

            <option value="vencida">
              Vencidas
            </option>

            <option value="proxima">
              Próximas
            </option>

            <option value="sem_base">
              Sem base
            </option>

            <option value="em_dia">
              Em dia
            </option>

          </select>

        </div>

      </section>


      {/* ====================================================
          LISTAGEM
      ===================================================== */}

      <section
        className="
          overflow-hidden
          rounded-xl
          border border-slate-200
          bg-white
        "
      >

        <div
          className="
            border-b
            border-slate-200
            px-4 py-3
          "
        >

          <p
            className="
              text-xs
              font-semibold
              uppercase
              tracking-[0.08em]
              text-slate-500
            "
          >
            Programação operacional
          </p>


          <p
            className="
              mt-1
              text-sm
              text-slate-600
            "
          >
            {
              filtradas.length
            } rotina(s) encontrada(s)
          </p>

        </div>


        {
          filtradas.length ===
            0
            ? (

              <div
                className="
                  px-6 py-14
                  text-center
                "
              >

                <CalendarClock
                  className="
                    mx-auto
                    h-9 w-9
                    text-slate-300
                  "
                />


                <p
                  className="
                    mt-3
                    text-sm
                    font-semibold
                    text-slate-700
                  "
                >
                  Nenhuma rotina encontrada
                </p>


                <p
                  className="
                    mt-1
                    text-xs
                    text-slate-500
                  "
                >
                  As rotinas serão criadas quando os equipamentos
                  forem vinculados aos respectivos perfis.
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
                  filtradas.map(
                    (
                      rotina
                    ) => (

                      <article
                        key={
                          rotina
                            .rotina_veiculo_id
                        }
                        className="
                          p-4
                          transition
                          hover:bg-slate-50/70
                        "
                      >

                        <div
                          className="
                            flex
                            flex-col
                            gap-4
                            xl:flex-row
                            xl:items-center
                            xl:justify-between
                          "
                        >

                          <div
                            className="
                              min-w-0
                              flex-1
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
                                  rotina.placa
                                }
                              </span>


                              {
                                rotina
                                  .codigo_frota &&
                                (
                                  <span
                                    className="
                                      rounded-full
                                      bg-slate-100
                                      px-2 py-0.5
                                      text-[10px]
                                      font-semibold
                                      text-slate-500
                                    "
                                  >
                                    Frota {
                                      rotina
                                        .codigo_frota
                                    }
                                  </span>
                                )
                              }


                              <span
                                className={
                                  `
                                  rounded-full
                                  border
                                  px-2 py-0.5
                                  text-[10px]
                                  font-bold
                                  uppercase
                                  tracking-wide
                                  ${statusClasses(
                                    rotina.status_calculado
                                  )}
                                  `
                                }
                              >
                                {
                                  statusLabel[
                                    rotina
                                      .status_calculado
                                  ]
                                }
                              </span>

                            </div>


                            <p
                              className="
                                mt-1
                                text-sm
                                font-semibold
                                text-slate-800
                              "
                            >
                              {
                                rotina
                                  .rotina_nome
                              }
                            </p>


                            <p
                              className="
                                mt-0.5
                                text-xs
                                text-slate-500
                              "
                            >
                              {
                                [
                                  rotina.fabricante,
                                  rotina.modelo,
                                ]
                                  .filter(
                                    Boolean
                                  )
                                  .join(' ') ||
                                'Equipamento'
                              }
                            </p>

                          </div>


                          <div
                            className="
                              grid
                              grid-cols-2
                              gap-3
                              sm:grid-cols-4
                              xl:min-w-[620px]
                            "
                          >

                            <Info
                              titulo="Periodicidade"
                              valor={
                                rotina
                                  .periodicidade_tipo ===
                                  'dias'
                                  ? rotina
                                      .intervalo_dias
                                    ? `${rotina.intervalo_dias} dias`
                                    : 'Configurar'

                                  : rotina
                                      .intervalo_km
                                    ? `${formatarNumero(
                                        rotina
                                          .intervalo_km
                                      )} km`
                                    : 'Configurar'
                              }
                            />


                            <Info
                              titulo="Próxima"
                              valor={
                                rotina
                                  .periodicidade_tipo ===
                                  'dias'
                                  ? formatarData(
                                      rotina
                                        .proxima_execucao_em
                                    )

                                  : rotina
                                      .proxima_execucao_km !==
                                      null
                                    ? `${formatarNumero(
                                        rotina
                                          .proxima_execucao_km
                                      )} km`
                                    : '—'
                              }
                            />


                            <Info
                              titulo={
                                rotina
                                  .periodicidade_tipo ===
                                  'km'
                                  ? 'KM restante'
                                  : 'Dias restantes'
                              }
                              valor={
                                rotina
                                  .periodicidade_tipo ===
                                  'km'
                                  ? rotina
                                      .km_restantes !==
                                      null
                                    ? `${formatarNumero(
                                        rotina
                                          .km_restantes
                                      )} km`
                                    : '—'

                                  : rotina
                                      .dias_restantes !==
                                      null
                                    ? `${rotina.dias_restantes} dia(s)`
                                    : '—'
                              }
                            />


                            <Info
                              titulo="Executor"
                              valor={
                                rotina
                                  .modulo_executor_nome ??
                                rotina
                                  .modulo_gestor_nome
                              }
                            />

                          </div>


                          <div
                            className="
                              flex
                              shrink-0
                              items-center
                              gap-2
                            "
                          >

                            <button
                              type="button"
                              onClick={() =>
                                abrirExecucao(
                                  rotina
                                )
                              }
                              disabled={
                                rotina
                                  .status_calculado ===
                                  'inativa'
                              }
                              className="
                                inline-flex
                                h-10
                                items-center
                                justify-center
                                gap-2
                                rounded-lg
                                bg-blue-600
                                px-4
                                text-xs
                                font-semibold
                                text-white
                                transition
                                hover:bg-blue-700
                                disabled:cursor-not-allowed
                                disabled:opacity-40
                              "
                            >

                              <Wrench
                                className="
                                  h-4 w-4
                                "
                              />

                              Registrar execução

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

      </section>


      {/* ====================================================
          MODAL EXECUCAO
      ===================================================== */}

      {
        executando &&
        (
          <div
            className="
              fixed
              inset-0
              z-[100]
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

              <div
                className="
                  flex
                  items-start
                  justify-between
                  gap-4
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
                    Registrar execução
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
                      executando
                        .rotina_nome
                    }
                  </h3>


                  <p
                    className="
                      mt-0.5
                      text-sm
                      text-slate-500
                    "
                  >
                    {
                      executando
                        .placa
                    }
                  </p>

                </div>


                <button
                  type="button"
                  onClick={
                    fecharExecucao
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

              </div>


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
                    KM atual
                  </label>


                  <div
                    className="
                      relative
                    "
                  >

                    <Gauge
                      className="
                        absolute
                        left-3
                        top-1/2
                        h-4 w-4
                        -translate-y-1/2
                        text-slate-400
                      "
                    />


                    <input
                      type="number"
                      min="0"
                      value={
                        km
                      }
                      onChange={
                        (
                          event
                        ) =>
                          setKm(
                            event
                              .target
                              .value
                          )
                      }
                      placeholder="Opcional"
                      className="
                        h-11
                        w-full
                        rounded-lg
                        border border-slate-200
                        pl-9 pr-3
                        text-sm
                        outline-none
                        focus:border-blue-400
                      "
                    />

                  </div>


                  <p
                    className="
                      mt-1
                      text-[11px]
                      text-slate-500
                    "
                  >
                    Quando informado, também atualiza o KM do veículo
                    e alimenta os alertas de revisão.
                  </p>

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
                    Observação
                  </label>


                  <textarea
                    value={
                      observacao
                    }
                    onChange={
                      (
                        event
                      ) =>
                        setObservacao(
                          event
                            .target
                            .value
                        )
                    }
                    rows={4}
                    placeholder="Observação da execução, se necessário..."
                    className="
                      w-full
                      resize-none
                      rounded-lg
                      border border-slate-200
                      p-3
                      text-sm
                      outline-none
                      focus:border-blue-400
                    "
                  />

                </div>


                <div
                  className="
                    rounded-lg
                    bg-slate-50
                    p-3
                  "
                >

                  <p
                    className="
                      text-xs
                      font-semibold
                      text-slate-700
                    "
                  >
                    Próxima execução
                  </p>


                  <p
                    className="
                      mt-1
                      text-[11px]
                      leading-relaxed
                      text-slate-500
                    "
                  >
                    Ao concluir, o sistema recalcula automaticamente
                    a próxima data ou quilometragem com base no plano
                    configurado para este equipamento.
                  </p>

                </div>

              </div>


              <div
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
                    fecharExecucao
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
                    salvarExecucao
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

                  {
                    isPending
                      ? (

                        <CircleGauge
                          className="
                            h-4 w-4
                            animate-spin
                          "
                        />
                      )
                      : (

                        <CheckCircle2
                          className="
                            h-4 w-4
                          "
                        />
                      )
                  }

                  Concluir rotina

                </button>

              </div>

            </div>

          </div>
        )
      }

    </div>
  )
}


function ResumoCard({

  titulo,
  valor,
  descricao,
  tipo,

}: {

  titulo:
    string

  valor:
    number

  descricao:
    string

  tipo:
    'danger' |
    'warning' |
    'neutral' |
    'success'
}) {

  const classes =
    tipo ===
      'danger'
      ? 'border-red-200 bg-red-50'

      : tipo ===
          'warning'
        ? 'border-amber-200 bg-amber-50'

        : tipo ===
            'success'
          ? 'border-emerald-200 bg-emerald-50'

          : 'border-slate-200 bg-slate-50'


  const valueClass =
    tipo ===
      'danger'
      ? 'text-red-700'

      : tipo ===
          'warning'
        ? 'text-amber-700'

        : tipo ===
            'success'
          ? 'text-emerald-700'

          : 'text-slate-700'


  return (

    <article
      className={
        `
        rounded-xl
        border
        p-4
        ${classes}
        `
      }
    >

      <p
        className="
          text-[10px]
          font-bold
          uppercase
          tracking-[0.08em]
          text-slate-500
        "
      >
        {titulo}
      </p>


      <p
        className={
          `
          mt-2
          text-3xl
          font-bold
          ${valueClass}
          `
        }
      >
        {valor}
      </p>


      <p
        className="
          mt-1
          text-xs
          text-slate-500
        "
      >
        {descricao}
      </p>

    </article>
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

    <div>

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
          text-xs
          font-semibold
          text-slate-700
        "
      >
        {valor}
      </p>

    </div>
  )
}
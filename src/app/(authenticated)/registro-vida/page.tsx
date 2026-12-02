import Link from 'next/link'

import {
  redirect,
} from 'next/navigation'

import {
  Activity,
  History,
} from 'lucide-react'

import {
  Header,
} from '@/components/layout/Header'

import {
  MetricStrip,
} from '@/components/system/ui/MetricStrip'

import {
  StatusDot,
  type StatusTone,
} from '@/components/system/ui/StatusDot'

import {
  carregarRegistroVida,
} from '@/lib/actions/registro-vida'

import {
  obterAcessoModulo,
} from '@/lib/auth/modulos'


function formatarData(
  valor: string
) {

  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle:
        'short',

      timeStyle:
        'short',

      timeZone:
        'America/Sao_Paulo',
    }
  ).format(
    new Date(valor)
  )
}


function formatarTipo(
  tipo: string
) {

  return tipo
    .replaceAll(
      '_',
      ' '
    )
    .replace(
      /\b\w/g,
      (
        letra
      ) =>
        letra.toUpperCase()
    )
}


function eventoTone(
  tipo: string
):
StatusTone {

  const texto =
    tipo.toLowerCase()


  if (
    texto.includes(
      'conclu'
    ) ||
    texto.includes(
      'liberad'
    )
  ) {

    return 'ok'
  }


  if (
    texto.includes(
      'bloque'
    ) ||
    texto.includes(
      'crit'
    )
  ) {

    return 'danger'
  }


  if (
    texto.includes(
      'aguard'
    ) ||
    texto.includes(
      'ocorrencia'
    )
  ) {

    return 'warn'
  }


  if (
    texto.includes(
      'ordem'
    ) ||
    texto.includes(
      'tratativa'
    )
  ) {

    return 'info'
  }


  return 'idle'
}


function hrefOrigem(
  origemTipo:
    string |
    null,
  origemId:
    string |
    null
) {

  if (
    !origemTipo ||
    !origemId
  ) {

    return null
  }


  const tipo =
    origemTipo
      .toLowerCase()


  if (
    tipo ===
      'ordem_servico' ||
    tipo ===
      'ordem_trabalho' ||
    tipo ===
      'os'
  ) {

    return `/os/${origemId}`
  }


  if (
    tipo.startsWith(
      'checklist'
    )
  ) {

    return `/checklists/${origemId}`
  }


  if (
    tipo.startsWith(
      'auditoria'
    )
  ) {

    return `/auditorias/${origemId}`
  }


  if (
    tipo.startsWith(
      'ocorrencia'
    )
  ) {

    return `/ocorrencias/${origemId}`
  }


  return null
}


export default async function
RegistroVidaPage({ searchParams }: { searchParams: Promise<{ placa?: string | string[] }> }) {

  const acesso =
    await obterAcessoModulo(
      'registro_vida',
      'visualizar'
    )


  if (!acesso) {
    redirect('/dashboard')
  }


  const { placa: filtro } = await searchParams
  const placa = typeof filtro === 'string' ? filtro.trim().toUpperCase().slice(0, 12) : ''
  const eventos = await carregarRegistroVida(200, placa)


  const veiculosUnicos =
    new Set(
      eventos.map(
        (
          evento
        ) =>
          evento.veiculo_id
      )
    ).size


  const eventosOs =
    eventos.filter(
      (
        evento
      ) => {

        const tipo =
          evento.tipo_evento
            .toLowerCase()


        return (
          tipo.includes(
            'ordem'
          ) ||
          tipo.includes(
            'tratativa'
          )
        )
      }
    ).length


  return (
    <div
      className="
        flex flex-1
        flex-col
      "
    >

      <Header
        eyebrow="Histórico / Frota"
        title="Registro de Vida"
        subtitle="Linha histórica consolidada dos veículos e carretas"
      />


      <div
        className="
          flex-1 space-y-4
          bg-surface-muted
          p-5
        "
      >

        <MetricStrip
          columns={3}
          metrics={[

            {
              label:
                'Eventos consolidados',

              value:
                eventos.length,

              description:
                'Últimos registros carregados',

              tone:
                'neutral',

              icon:
                <History className="h-4 w-4" />,
            },

            {
              label:
                'Ativos no histórico',

              value:
                veiculosUnicos,

              description:
                'Veículos e carretas',

              tone:
                'info',
            },

            {
              label:
                'Eventos de OS',

              value:
                eventosOs,

              description:
                'Aberturas, status e tratativas',

              tone:
                'neutral',

              icon:
                <Activity className="h-4 w-4" />,
            },
          ]}
        />


        <section
          className="
            overflow-hidden
            rounded-[8px]
            border border-line
            bg-white
          "
        >

          <div
            className="
              border-b border-line
              px-4 py-3
            "
          >

            <h2
              className="
                text-sm
                font-semibold
                text-ink
              "
            >
              {placa ? `Eventos de ${placa}` : 'Eventos recentes da frota'}
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-ink-muted
              "
            >
              Acontecimentos registrados automaticamente pelo sistema
            </p>
            <form className="mt-3 flex flex-wrap items-center gap-2" action="/registro-vida">
              <label htmlFor="registro-placa" className="text-xs font-semibold">Placa</label>
              <input id="registro-placa" name="placa" maxLength={12} defaultValue={placa} className="rounded border px-2 py-1" />
              <button className="rounded border px-3 py-1" type="submit">Filtrar</button>
              {placa && <Link href="/registro-vida" className="text-xs underline">Limpar filtro</Link>}
            </form>
          </div>


          {
            eventos.length ===
            0
              ? (
                  <div
                    className="
                      flex min-h-[220px]
                      flex-col
                      items-center
                      justify-center
                      px-6
                      text-center
                    "
                  >

                    <History
                      className="
                        h-8 w-8
                        text-ink-faint
                      "
                    />


                    <p
                      className="
                        mt-3
                        text-sm
                        font-semibold
                        text-ink-secondary
                      "
                    >
                      Nenhum evento registrado
                    </p>


                    <p
                      className="
                        mt-1
                        text-xs
                        text-ink-muted
                      "
                    >
                      Checklists, OS e demais acontecimentos aparecerão aqui.
                    </p>

                  </div>
                )
              : (
                  <div className="overflow-x-auto">

                    <table
                      className="
                        trz-r3-table
                        w-full
                        min-w-[1000px]
                      "
                    >

                      <thead>

                        <tr>

                          <th className="text-left">
                            Evento
                          </th>

                          <th className="text-left">
                            Veículo
                          </th>

                          <th className="text-left">
                            Origem
                          </th>

                          <th className="text-right">
                            KM
                          </th>

                          <th className="text-left">
                            Data
                          </th>

                        </tr>

                      </thead>


                      <tbody>

                        {
                          eventos.map(
                            (
                              evento
                            ) => {

                              const link =
                                hrefOrigem(
                                  evento.origem_tipo,
                                  evento.origem_id
                                )


                              return (
                                <tr
                                  key={
                                    evento.id
                                  }
                                >

                                  <td>

                                    <div
                                      className="
                                        max-w-[460px]
                                      "
                                    >

                                      <div
                                        className="
                                          flex items-center
                                          gap-2
                                        "
                                      >

                                        <StatusDot
                                          tone={
                                            eventoTone(
                                              evento.tipo_evento
                                            )
                                          }
                                        >
                                          {
                                            link
                                              ? (
                                                  <Link
                                                    href={
                                                      link
                                                    }
                                                    className="
                                                      font-semibold
                                                      text-ink
                                                      hover:text-navy-700
                                                      hover:underline
                                                    "
                                                  >
                                                    {
                                                      evento.titulo
                                                    }
                                                  </Link>
                                                )
                                              : evento.titulo
                                          }
                                        </StatusDot>

                                      </div>


                                      {
                                        evento.descricao &&
                                        (
                                          <p
                                            className="
                                              mt-0.5
                                              truncate
                                              text-[10px]
                                              text-ink-muted
                                            "
                                          >
                                            {
                                              evento.descricao
                                            }
                                          </p>
                                        )
                                      }

                                      {evento.autor && (
                                        <p className="mt-0.5 text-[10px] text-ink-muted">Autor: {evento.autor}</p>
                                      )}
                                      {evento.evidencias.map(evidencia => (
                                        <a key={evidencia.url} href={evidencia.url} target="_blank" rel="noreferrer"
                                          className="mt-0.5 block text-xs text-navy-700 underline">
                                          Abrir evidência <span className="sr-only">{evidencia.nome}</span>
                                        </a>
                                      ))}
                                    </div>

                                  </td>


                                  <td>

                                    {
                                      evento.veiculo
                                        ? (
                                            <Link
                                              href={
                                                `/veiculos/${evento.veiculo.id}`
                                              }
                                              className="
                                                tabular
                                                font-semibold
                                                text-navy-700
                                                hover:underline
                                              "
                                            >
                                              {
                                                evento
                                                  .veiculo
                                                  .placa
                                              }
                                            </Link>
                                          )
                                        : '—'
                                    }

                                  </td>


                                  <td
                                    className="
                                      text-ink-muted
                                    "
                                  >
                                    {
                                      evento.origem_tipo
                                        ? formatarTipo(
                                            evento.origem_tipo
                                          )
                                        : 'Sistema'
                                    }
                                  </td>


                                  <td
                                    className="
                                      tabular
                                      text-right
                                      text-ink-secondary
                                    "
                                  >
                                    {
                                      evento.km !==
                                      null
                                        ? evento.km
                                            .toLocaleString(
                                              'pt-BR'
                                            )
                                        : '—'
                                    }
                                  </td>


                                  <td
                                    className="
                                      tabular
                                      whitespace-nowrap
                                      text-ink-muted
                                    "
                                  >
                                    {
                                      formatarData(
                                        evento.data_evento
                                      )
                                    }
                                  </td>

                                </tr>
                              )
                            }
                          )
                        }

                      </tbody>

                    </table>

                  </div>
                )
          }

        </section>

      </div>

    </div>
  )
}

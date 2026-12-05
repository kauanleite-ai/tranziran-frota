import Link from 'next/link'

import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  Search,
  Wrench,
} from 'lucide-react'

import {
  MetricStrip,
} from '@/components/system/ui/MetricStrip'

import {
  StatusDot,
  type StatusTone,
} from '@/components/system/ui/StatusDot'

import type {
  DadosSetorOperacional,
  OrdemSetorOperacional,
  PrioridadeOSOperacional,
  StatusOSOperacional,
} from '@/lib/actions/setores-operacionais'


const STATUS_LABEL:
Record<
  StatusOSOperacional,
  string
> = {

  aberta:
    'Pendente',

  triagem:
    'Em análise',

  em_execucao:
    'Em tratamento',

  aguardando_peca:
    'Aguardando peça',

  aguardando_terceiro:
    'Aguardando terceiro',

  aguardando_validacao:
    'Aguardando validação',

  concluida:
    'Concluída',

  cancelada:
    'Cancelada',
}


const PRIORIDADE_LABEL:
Record<
  PrioridadeOSOperacional,
  string
> = {

  baixa:
    'Baixa',

  media:
    'Média',

  alta:
    'Alta',

  critica:
    'Crítica',
}


function formatarDataHora(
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


function statusTone(
  status:
    StatusOSOperacional
):
StatusTone {

  if (
    status ===
    'concluida'
  ) {

    return 'ok'
  }


  if (
    status ===
    'cancelada'
  ) {

    return 'idle'
  }


  if (
    status ===
    'em_execucao'
  ) {

    return 'info'
  }


  if (
    status ===
    'triagem'
  ) {

    return 'warn'
  }


  return 'warn'
}


function prioridadeTone(
  prioridade:
    PrioridadeOSOperacional
):
StatusTone {

  if (
    prioridade ===
    'critica'
  ) {

    return 'danger'
  }


  if (
    prioridade ===
    'alta'
  ) {

    return 'warn'
  }


  return 'idle'
}


export function TabelaOrdensSetor({
  ordens,
}: {
  ordens:
    OrdemSetorOperacional[]
}) {

  if (
    ordens.length ===
    0
  ) {

    return (
      <div
        className="
          flex min-h-[190px]
          flex-col
          items-center
          justify-center
          px-6
          text-center
        "
      >

        <ClipboardCheck
          className="
            h-7 w-7
            text-ink-faint
          "
          strokeWidth={1.5}
        />


        <p
          className="
            mt-3
            text-sm
            font-semibold
            text-ink-secondary
          "
        >
          Nenhuma pendência registrada
        </p>


        <p
          className="
            mt-1
            max-w-md
            text-xs
            text-ink-muted
          "
        >
          As Ordens de Serviço encaminhadas para este setor aparecerão aqui automaticamente.
        </p>

      </div>
    )
  }


  return (
    <div className="overflow-x-auto">

      <table
        className="
          trz-r3-table
          w-full min-w-[980px]
        "
      >

        <thead>

          <tr>

            <th className="text-left">
              OS
            </th>

            <th className="text-left">
              Veículo
            </th>

            <th className="text-left">
              Problema
            </th>

            <th className="text-left">
              Prioridade
            </th>

            <th className="text-left">
              Status
            </th>

            <th className="text-left">
              Origem
            </th>

            <th className="text-left">
              Abertura
            </th>

          </tr>

        </thead>


        <tbody>

          {
            ordens.map(
              (
                ordem
              ) => (

                <tr
                  key={
                    ordem.id
                  }
                >

                  <td>

                    <Link
                      href={
                        `/os/${ordem.id}`
                      }
                      className="
                        tabular
                        font-semibold
                        text-navy-700
                        hover:underline
                      "
                    >
                      OS #
                      {
                        String(
                          ordem.numero
                        ).padStart(
                          6,
                          '0'
                        )
                      }
                    </Link>

                  </td>


                  <td>

                    <p
                      className="
                        tabular
                        font-semibold
                        text-ink
                      "
                    >
                      {
                        ordem
                          .veiculo
                          ?.placa ??
                        '—'
                      }
                    </p>


                    {
                      ordem
                        .veiculo
                        ?.codigo_frota &&
                      (
                        <p
                          className="
                            tabular
                            text-[10px]
                            text-ink-faint
                          "
                        >
                          Frota{' '}
                          {
                            ordem
                              .veiculo
                              .codigo_frota
                          }
                        </p>
                      )
                    }

                  </td>


                  <td>

                    <div
                      className="
                        max-w-[360px]
                      "
                    >

                      <p
                        className="
                          truncate
                          font-medium
                          text-ink-secondary
                        "
                      >
                        {ordem.titulo}
                      </p>


                      {
                        ordem.descricao &&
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
                              ordem.descricao
                            }
                          </p>
                        )
                      }

                    </div>

                  </td>


                  <td>

                    <StatusDot
                      tone={
                        prioridadeTone(
                          ordem.prioridade
                        )
                      }
                    >
                      {
                        PRIORIDADE_LABEL[
                          ordem.prioridade
                        ]
                      }
                    </StatusDot>

                  </td>


                  <td>

                    <StatusDot
                      tone={
                        statusTone(
                          ordem.status
                        )
                      }
                    >
                      {
                        STATUS_LABEL[
                          ordem.status
                        ]
                      }
                    </StatusDot>

                  </td>


                  <td
                    className="
                      capitalize
                      text-ink-muted
                    "
                  >
                    {
                      ordem
                        .origem_tipo
                        .replaceAll(
                          '_',
                          ' '
                        )
                    }
                  </td>


                  <td
                    className="
                      tabular
                      text-ink-muted
                    "
                  >
                    {
                      formatarDataHora(
                        ordem
                          .criado_em
                      )
                    }
                  </td>

                </tr>
              )
            )
          }

        </tbody>

      </table>

    </div>
  )
}


export function PainelSetorOperacional({
  dados,
  rotaOrdens,
}: {
  dados:
    DadosSetorOperacional

  rotaOrdens:
    string
}) {

  return (
    <div className="space-y-4">

      <section
        className="trz-workflow-band"
        aria-label="Contexto operacional do setor"
      >
        <div>
          <span className="trz-workflow-label">Etapa atual</span>
          <strong className="trz-workflow-value">Triagem e execução</strong>
        </div>
        <div>
          <span className="trz-workflow-label">Responsável</span>
          <strong className="trz-workflow-value">Equipe do setor</strong>
        </div>
        <div>
          <span className="trz-workflow-label">Próxima ação</span>
          <strong className="trz-workflow-value">Tratar a OS mais crítica</strong>
        </div>
      </section>

      <MetricStrip
        columns={6}
        metrics={[

          {
            label:
              'Pendentes',

            value:
              dados.pendentes,

            description:
              'Demandas abertas',

            tone:
              dados.pendentes > 0
                ? 'warn'
                : 'ok',

            icon:
              <ClipboardCheck className="h-4 w-4" />,
          },

          {
            label:
              'Críticas',

            value:
              dados.criticas,

            description:
              'Atenção imediata',

            tone:
              dados.criticas > 0
                ? 'danger'
                : 'ok',

            icon:
              <AlertTriangle className="h-4 w-4" />,
          },

          {
            label:
              'Em análise',

            value:
              dados.emAnalise,

            description:
              'Aguardando avaliação',

            tone:
              dados.emAnalise > 0
                ? 'warn'
                : 'neutral',

            icon:
              <Search className="h-4 w-4" />,
          },

          {
            label:
              'Em tratamento',

            value:
              dados.emTratamento,

            description:
              'Execução em andamento',

            tone:
              dados.emTratamento > 0
                ? 'info'
                : 'neutral',

            icon:
              <Wrench className="h-4 w-4" />,
          },

          {
            label:
              'Aguardando',

            value:
              dados.aguardando,

            description:
              'Peça, terceiro ou validação',

            tone:
              dados.aguardando > 0
                ? 'warn'
                : 'neutral',

            icon:
              <Clock className="h-4 w-4" />,
          },

          {
            label:
              'Vencidas',

            value:
              dados.vencidas,

            description:
              'Prazo ultrapassado',

            tone:
              dados.vencidas > 0
                ? 'danger'
                : 'ok',

            icon:
              <AlertTriangle className="h-4 w-4" />,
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
            flex items-center
            justify-between
            gap-4
            border-b border-line
            px-4 py-3
          "
        >

          <div>

            <h2
              className="
                text-sm
                font-semibold
                text-ink
              "
            >
              Pendências recentes
            </h2>


            <p
              className="
                mt-0.5
                text-xs
                text-ink-muted
              "
            >
              Últimas Ordens de Serviço encaminhadas ao setor
            </p>

          </div>


          <Link
            href={
              rotaOrdens
            }
            className="
              text-xs
              font-semibold
              text-navy-700
              hover:underline
            "
          >
            Ver todas
          </Link>

        </div>


        <TabelaOrdensSetor
          ordens={
            dados.recentes
          }
        />

      </section>

    </div>
  )
}

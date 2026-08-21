import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  ShieldAlert,
  Truck,
  Wrench,
} from 'lucide-react'

import type {
  FilaOperacionalModulo,
} from '@/lib/actions/fila-operacional'


function formatarData(
  valor: string | null
) {
  if (!valor) {
    return '—'
  }

  return new Intl.DateTimeFormat(
    'pt-BR',
    {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'America/Sao_Paulo',
    }
  ).format(
    new Date(valor)
  )
}


function numero(
  valor: number | null
) {
  if (valor === null) {
    return '—'
  }

  return new Intl.NumberFormat(
    'pt-BR'
  ).format(
    valor
  )
}


function statusRotina(
  status:
    'vencida' |
    'proxima' |
    'sem_base'
) {
  if (status === 'vencida') {
    return {
      label: 'Vencida',
      classes:
        'border-red-200 bg-red-50 text-red-700',
    }
  }

  if (status === 'proxima') {
    return {
      label: 'Próxima',
      classes:
        'border-amber-200 bg-amber-50 text-amber-700',
    }
  }

  return {
    label: 'Sem base',
    classes:
      'border-slate-200 bg-slate-100 text-slate-600',
  }
}


function prioridadeOS(
  prioridade: string
) {
  if (prioridade === 'critica') {
    return 'text-red-700'
  }

  if (prioridade === 'alta') {
    return 'text-amber-700'
  }

  return 'text-ink-secondary'
}


function Metric({
  label,
  value,
  tone = 'neutral',
}: {
  label: string
  value: number
  tone?:
    | 'neutral'
    | 'danger'
    | 'warning'
    | 'success'
}) {
  const classes =
    tone === 'danger'
      ? 'border-red-200 bg-red-50'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50'
        : tone === 'success'
          ? 'border-emerald-200 bg-emerald-50'
          : 'border-line bg-white'

  const valueClass =
    tone === 'danger'
      ? 'text-red-700'
      : tone === 'warning'
        ? 'text-amber-700'
        : tone === 'success'
          ? 'text-emerald-700'
          : 'text-ink'

  return (
    <article
      className={`rounded-[10px] border p-3 ${classes}`}
    >
      <p className="text-[9px] font-bold uppercase tracking-[0.07em] text-ink-faint">
        {label}
      </p>

      <p
        className={`mt-1 text-2xl font-bold tabular ${valueClass}`}
      >
        {value}
      </p>
    </article>
  )
}


export function FilaOperacionalModulo({
  fila,
  indisponivel,
}: {
  fila: FilaOperacionalModulo | null
  indisponivel?: string | null
}) {
  if (indisponivel) {
    return (
      <section className="rounded-[10px] border border-amber-200 bg-amber-50 p-4">
        <div className="flex gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

          <div>
            <h2 className="text-sm font-semibold text-amber-950">
              Fila operacional indisponível
            </h2>

            <p className="mt-1 text-xs leading-5 text-amber-900">
              {indisponivel}
            </p>
          </div>
        </div>
      </section>
    )
  }


  if (!fila) {
    return null
  }


  const resumo =
    fila.resumo


  return (
    <section className="space-y-4">

      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-ink-faint">
          Visão operacional
        </p>

        <h2 className="mt-1 text-base font-semibold text-ink">
          Fila do módulo
        </h2>

        <p className="mt-1 text-xs text-ink-muted">
          Prioridades consolidadas sem alterar as fontes de verdade do sistema.
        </p>
      </div>


      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">

        <Metric
          label="Rotinas vencidas"
          value={
            resumo.rotinas_vencidas
          }
          tone="danger"
        />

        <Metric
          label="Próximas"
          value={
            resumo.rotinas_proximas
          }
          tone="warning"
        />

        <Metric
          label="Sem base"
          value={
            resumo.rotinas_sem_base
          }
        />

        <Metric
          label="OS abertas"
          value={
            resumo.os_abertas
          }
          tone={
            resumo.os_abertas > 0
              ? 'warning'
              : 'success'
          }
        />

        <Metric
          label="OS bloqueantes"
          value={
            resumo.os_bloqueantes
          }
          tone={
            resumo.os_bloqueantes > 0
              ? 'danger'
              : 'success'
          }
        />

        <Metric
          label="Custódias abertas"
          value={
            resumo.custodias_abertas
          }
        />

        <Metric
          label="Divergências"
          value={
            resumo.divergencias_abertas
          }
          tone={
            resumo.divergencias_abertas > 0
              ? 'warning'
              : 'success'
          }
        />

      </div>


      <div className="grid gap-4 xl:grid-cols-2">

        <QueuePanel
          icon={
            <CalendarClock className="h-4 w-4" />
          }
          title="Prioridade preventiva"
          subtitle="Somente vencidas, próximas e sem base."
          empty="Nenhuma rotina preventiva exigindo atenção."
        >
          {
            fila.rotinas_prioritarias.map(
              (rotina) => {
                const status =
                  statusRotina(
                    rotina.status
                  )

                return (
                  <div
                    key={
                      rotina.rotina_veiculo_id
                    }
                    className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3 last:border-b-0"
                  >
                    <div className="min-w-0 flex-1">

                      <div className="flex flex-wrap items-center gap-2">

                        <p className="font-semibold tabular text-ink">
                          {rotina.placa}
                        </p>

                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${status.classes}`}
                        >
                          {status.label}
                        </span>

                      </div>


                      <p className="mt-1 text-xs font-medium text-ink-secondary">
                        {rotina.rotina_nome}
                      </p>


                      <p className="mt-1 text-[10px] text-ink-faint">
                        {
                          rotina.periodicidade_tipo ===
                          'dias'
                            ? `Próxima referência: ${formatarData(rotina.proxima_execucao_em)}`
                            : `Próxima referência: ${numero(rotina.proxima_execucao_km)} km`
                        }
                      </p>


                      {
                        rotina.executor && (
                          <p className="mt-0.5 text-[10px] text-ink-faint">
                            Executor: {rotina.executor}
                          </p>
                        )
                      }

                    </div>
                  </div>
                )
              }
            )
          }
        </QueuePanel>


        <QueuePanel
          icon={
            <Wrench className="h-4 w-4" />
          }
          title="Ordens de Serviço abertas"
          subtitle="A OS continua sendo a fonte da tratativa técnica."
          empty="Nenhuma OS aberta neste módulo."
        >
          {
            fila.os_abertas.map(
              (ordem) => (
                <div
                  key={ordem.id}
                  className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3 last:border-b-0"
                >
                  <div className="min-w-0 flex-1">

                    <div className="flex flex-wrap items-center gap-2">

                      <p className="font-semibold tabular text-ink">
                        OS #{ordem.numero}
                      </p>

                      {
                        ordem.bloqueia_veiculo && (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                            Bloqueante
                          </span>
                        )
                      }

                    </div>


                    <p className="mt-1 text-xs font-medium text-ink-secondary">
                      {ordem.placa} · {ordem.titulo}
                    </p>


                    <p
                      className={`mt-1 text-[10px] font-semibold uppercase ${prioridadeOS(ordem.prioridade)}`}
                    >
                      {ordem.prioridade}
                      {' · '}
                      {ordem.status}
                    </p>


                    {
                      ordem.prazo_em && (
                        <p className="mt-0.5 text-[10px] text-ink-faint">
                          Prazo: {
                            formatarData(
                              ordem.prazo_em
                            )
                          }
                        </p>
                      )
                    }

                  </div>
                </div>
              )
            )
          }
        </QueuePanel>


        <QueuePanel
          icon={
            <Truck className="h-4 w-4" />
          }
          title="Custódias abertas"
          subtitle="Estado atual de posse do ativo."
          empty="Nenhuma custódia aberta neste módulo."
        >
          {
            fila.custodias_abertas.map(
              (custodia) => (
                <div
                  key={
                    custodia.ciclo_id
                  }
                  className="border-b border-line-soft px-4 py-3 last:border-b-0"
                >
                  <div className="flex items-center justify-between gap-3">

                    <p className="font-semibold tabular text-ink">
                      {custodia.placa}
                    </p>

                    <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                      Em custódia
                    </span>

                  </div>


                  <p className="mt-1 text-xs text-ink-secondary">
                    {
                      custodia.custodiante_nome ??
                      'Custodiante não informado'
                    }
                  </p>


                  <p className="mt-1 text-[10px] text-ink-faint">
                    Desde {
                      formatarData(
                        custodia.aberto_em
                      )
                    }

                    {
                      custodia.cavalo_placa
                        ? ` · Cavalo ${custodia.cavalo_placa}`
                        : ''
                    }
                  </p>

                </div>
              )
            )
          }
        </QueuePanel>


        <QueuePanel
          icon={
            <ShieldAlert className="h-4 w-4" />
          }
          title="Divergências de custódia"
          subtitle="A ocorrência vinculada continua responsável pela tratativa."
          empty="Nenhuma divergência de custódia aberta."
        >
          {
            fila.divergencias_abertas.map(
              (divergencia) => (
                <div
                  key={
                    divergencia.divergencia_id
                  }
                  className="border-b border-line-soft px-4 py-3 last:border-b-0"
                >

                  <div className="flex flex-wrap items-center justify-between gap-2">

                    <p className="font-semibold tabular text-ink">
                      {divergencia.placa}
                    </p>

                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                      Ocorrência #{divergencia.ocorrencia_numero}
                    </span>

                  </div>


                  <p className="mt-1 text-xs font-medium text-ink-secondary">
                    {
                      divergencia.item_nome ??
                      'Item não identificado'
                    }
                  </p>


                  <p className="mt-1 text-[11px] leading-4 text-ink-muted">
                    {divergencia.condicao_encontrada}
                  </p>


                  {
                    divergencia.custodiante_nome && (
                      <p className="mt-1 text-[10px] text-ink-faint">
                        Custodiante no período: {
                          divergencia.custodiante_nome
                        }
                      </p>
                    )
                  }


                  <p className="mt-0.5 text-[10px] text-ink-faint">
                    {
                      formatarData(
                        divergencia.registrado_em
                      )
                    }
                  </p>

                </div>
              )
            )
          }
        </QueuePanel>

      </div>

    </section>
  )
}


function QueuePanel({
  icon,
  title,
  subtitle,
  empty,
  children,
}: {
  icon: React.ReactNode
  title: string
  subtitle: string
  empty: string
  children: React.ReactNode
}) {
  const itens =
    Array.isArray(children)
      ? children
      : [children]

  const possuiConteudo =
    itens.some(
      Boolean
    )

  return (
    <article className="overflow-hidden rounded-[10px] border border-line bg-white">

      <header className="border-b border-line px-4 py-3">

        <div className="flex items-center gap-2 text-ink-secondary">
          {icon}

          <h3 className="text-sm font-semibold text-ink">
            {title}
          </h3>
        </div>

        <p className="mt-1 text-[11px] text-ink-muted">
          {subtitle}
        </p>

      </header>


      {
        possuiConteudo
          ? (
              <div>
                {children}
              </div>
            )
          : (
              <div className="px-4 py-8 text-center">
                <ClipboardList className="mx-auto h-5 w-5 text-ink-faint" />

                <p className="mt-2 text-xs text-ink-muted">
                  {empty}
                </p>
              </div>
            )
      }

    </article>
  )
}
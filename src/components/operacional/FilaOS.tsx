'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, ClipboardList, Search } from 'lucide-react'

import { FilaCarretas } from '@/components/operacional/FilaCarretas'
import type { OrdemOperacionalComProblema } from '@/lib/actions/setores-operacionais'
import { PRIORIDADES_CARRETAS } from '@/lib/carretas-impressao'
import { ETAPAS_OS, etapaOS, filtrarFilaOS, proximaAcaoOS } from '@/lib/fila-os'
import type { StatusOSDetalhe } from '@/types/os-operacional'

function priorityClass(priority: OrdemOperacionalComProblema['prioridade']) {
  if (priority === 'critica') return 'border-state-danger/25 bg-state-danger-bg text-state-danger'
  if (priority === 'alta') return 'border-state-warn/25 bg-state-warn-bg text-state-warn'
  return 'border-line bg-surface-subtle text-ink-secondary'
}

export function FilaOS({ ordens, rotaDetalhe, carretas = false, podeAprovar = false, solicitacoes = false }: {
  ordens: OrdemOperacionalComProblema[]
  rotaDetalhe: string
  carretas?: boolean
  podeAprovar?: boolean
  solicitacoes?: boolean
}) {
  const [placa, setPlaca] = useState('')
  const [status, setStatus] = useState(solicitacoes ? 'todas' : 'ativas')
  const resultado = filtrarFilaOS(ordens, placa, status)

  return (
    <div className="space-y-4">
      <section className="trz-workflow-band" aria-label="Contexto da fila">
        <div>
          <span className="trz-workflow-label">Etapa atual</span>
          <strong className="trz-workflow-value">Fila operacional</strong>
        </div>
        <div>
          <span className="trz-workflow-label">Responsável</span>
          <strong className="trz-workflow-value">Equipe autorizada</strong>
        </div>
        <div>
          <span className="trz-workflow-label">Próxima ação</span>
          <strong className="trz-workflow-value">Abrir a OS prioritária</strong>
        </div>
      </section>

      <section className="rounded-[9px] border border-line bg-white p-3" aria-label="Filtros da fila">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1.5 text-xs font-semibold text-ink-secondary">
            Buscar por placa
            <span className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              <input
                className="min-h-action w-full rounded-[8px] border border-line-strong bg-white pl-9 pr-3 text-base text-ink outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/10"
                value={placa}
                onChange={(event) => setPlaca(event.target.value)}
                autoCapitalize="characters"
                maxLength={12}
                placeholder="ABC1D23"
              />
            </span>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-ink-secondary">
            Status
            <select
              aria-label="Status"
              className="min-h-action rounded-[8px] border border-line-strong bg-white px-3 text-base text-ink outline-none focus:border-navy-700 focus:ring-2 focus:ring-navy-700/10"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="todas">Todas</option>
              <option value="ativas">Em aberto</option>
              {Object.entries(ETAPAS_OS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <p role="status" className="mt-3 text-xs text-ink-muted">
          {resultado.length} de {ordens.length} ordem(ns) exibida(s)
        </p>
      </section>

      {resultado.length === 0 ? (
        <div role="status" className="flex min-h-40 flex-col items-center justify-center rounded-[9px] border border-line bg-white px-5 text-center">
          <ClipboardList className="h-7 w-7 text-ink-faint" strokeWidth={1.5} aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink-secondary">
            {ordens.length ? 'Nenhuma OS corresponde aos filtros' : 'Nenhuma OS encontrada'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Ajuste a placa ou o status para consultar outra parte da fila.</p>
        </div>
      ) : carretas ? (
        <FilaCarretas ordens={resultado} podeGerir={podeAprovar} mobile />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {resultado.map((order) => {
            const currentStage = etapaOS(order) as StatusOSDetalhe
            const actionLabel = proximaAcaoOS(currentStage) ?? 'Consultar histórico'

            return (
              <li key={order.id} className="overflow-hidden rounded-[9px] border border-line bg-white shadow-[0_1px_2px_rgba(16,35,61,0.04)]">
                <article className="flex h-full flex-col">
                  <div className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">OS #{order.numero}</p>
                      <h2 className="mt-1 text-lg font-bold tracking-[0.03em] text-ink">{order.veiculo?.placa ?? 'Placa indisponível'}</h2>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${priorityClass(order.prioridade)}`}>
                      {PRIORIDADES_CARRETAS[order.prioridade]}
                    </span>
                  </div>

                  <div className="flex-1 space-y-3 px-4 py-3">
                    <p className="break-words text-sm leading-relaxed text-ink">{order.problema}</p>
                    {solicitacoes && <p className="text-xs text-ink-muted">Setor: <strong className="text-ink-secondary">{order.modulo?.nome ?? 'Indisponível'}</strong></p>}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-navy-50 px-2.5 py-1 font-semibold text-navy-700">{ETAPAS_OS[currentStage]}</span>
                      <span className="text-ink-muted">Etapa prevista: {actionLabel}</span>
                    </div>
                  </div>

                  <Link
                    className="flex min-h-action items-center justify-between border-t border-line bg-surface-subtle px-4 text-sm font-semibold text-navy-700 transition-colors hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-navy-700"
                    href={`${rotaDetalhe}/${order.id}`}
                  >
                    {solicitacoes || currentStage === 'concluida' ? 'Consultar OS' : 'Ver ordem de serviço'}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </article>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

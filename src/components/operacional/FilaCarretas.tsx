'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { ArrowRight, Printer } from 'lucide-react'

import { alterarPrioridadeCarretas } from '@/lib/actions/carretas'
import type { OrdemOperacionalComProblema } from '@/lib/actions/setores-operacionais'
import {
  abrirImpressaoCarretas,
  documentosCarretas,
  ordenarOrdensCarretas,
  ordemCarretasAberta,
  PRIORIDADES_CARRETAS,
} from '@/lib/carretas-impressao'
import { ETAPAS_OS, etapaOS, proximaAcaoOS } from '@/lib/fila-os'
import type { StatusOSDetalhe } from '@/types/os-operacional'

export function FilaCarretas({ ordens, podeGerir, mobile = false }: {
  ordens: OrdemOperacionalComProblema[]
  podeGerir: boolean
  mobile?: boolean
}) {
  const [selection, setSelection] = useState<Set<string>>(new Set())
  const [showDocuments, setShowDocuments] = useState(false)
  const [error, setError] = useState('')
  const [changing, startChange] = useTransition()
  const openOrders = ordens.filter(ordemCarretasAberta)
  const visibleOrders = mobile ? ordens : openOrders
  const plates = [...new Set(visibleOrders.map((order) => order.veiculo?.placa ?? ''))].sort()
  const documents = documentosCarretas(openOrders, selection)
  const selectedCount = openOrders.filter((order) => selection.has(order.id)).length

  function select(ids: string[], checked: boolean) {
    setSelection((previous) => {
      const next = new Set(previous)
      for (const id of ids) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
    setShowDocuments(false)
  }

  function print(document: (typeof documents)[number]) {
    setError(abrirImpressaoCarretas(document) ? '' : 'Permita pop-ups para abrir a impressão.')
  }

  function updatePriority(id: string, priority: string) {
    setError('')
    startChange(async () => {
      const result = await alterarPrioridadeCarretas(id, priority)
      if (result.erro) setError(result.erro)
    })
  }

  function detailHref(id: string) {
    return `${mobile ? '/mobile/carretas' : ''}/os/${id}`
  }

  return (
    <div className="space-y-4">
      {visibleOrders.length === 0 && (
        <p role="status" className="rounded-[9px] border border-line bg-white p-4 text-sm text-ink-secondary">
          {mobile ? 'Nenhuma OS encontrada.' : 'Nenhuma OS em aberto.'}
        </p>
      )}

      {error && <p role="alert" className="rounded-[8px] border border-state-danger/25 bg-state-danger-bg px-4 py-3 text-sm text-state-danger">{error}</p>}

      {podeGerir && openOrders.length > 0 && (
        <section className="rounded-[9px] border border-line bg-white p-3" aria-label="Impressão de ordens selecionadas">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink">{selectedCount} OS selecionada(s)</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">A impressão continua separada por placa.</p>
            </div>
            <button
              type="button"
              className="inline-flex min-h-action items-center gap-2 rounded-[8px] border border-line-strong bg-white px-3 text-sm font-semibold text-navy-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={documents.length === 0 || changing}
              onClick={() => {
                if (documents.length === 1) print(documents[0])
                else setShowDocuments(true)
              }}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir por placa
            </button>
          </div>

          {showDocuments && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line-soft pt-3">
              {documents.map((document) => (
                <button
                  type="button"
                  className="min-h-action rounded-[8px] bg-navy-50 px-3 text-sm font-semibold text-navy-700"
                  key={document.placa}
                  onClick={() => print(document)}
                >
                  Imprimir {document.placa}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {plates.map((plate) => {
        const queue = ordenarOrdensCarretas(visibleOrders.filter((order) => (order.veiculo?.placa ?? '') === plate))
        const openIds = queue.filter(ordemCarretasAberta).map((order) => order.id)

        return (
          <section key={plate} aria-label={plate || 'OS sem placa disponível'} className="overflow-hidden rounded-[9px] border border-line bg-white">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-subtle px-4 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Carreta</p>
                <h2 className="mt-0.5 text-lg font-bold tracking-[0.04em] text-ink">{plate || 'Placa indisponível'}</h2>
                <p className="text-[11px] text-ink-muted">{queue.length} ordem(ns) nesta fila</p>
              </div>
              {podeGerir && plate && openIds.length > 0 && (
                <label className="flex min-h-action cursor-pointer items-center gap-2 rounded-[8px] border border-line bg-white px-3 text-xs font-semibold text-ink-secondary">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-navy-700"
                    checked={openIds.every((id) => selection.has(id))}
                    onChange={(event) => select(openIds, event.target.checked)}
                  />
                  Selecionar todas
                </label>
              )}
            </header>

            <ul className="divide-y divide-line-soft">
              {queue.map((order) => {
                const stage = etapaOS(order) as StatusOSDetalhe
                const isOpen = ordemCarretasAberta(order)
                const actionLabel = proximaAcaoOS(stage) ?? 'Consultar histórico'

                return (
                  <li key={order.id} className="p-3 sm:p-4">
                    <article className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start">
                      {podeGerir && plate && isOpen && (
                        <label className="flex min-h-action items-center gap-2 text-xs text-ink-muted">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-navy-700"
                            aria-label={`Selecionar OS #${order.numero}`}
                            checked={selection.has(order.id)}
                            onChange={(event) => select([order.id], event.target.checked)}
                          />
                          <span className="sm:sr-only">Selecionar</span>
                        </label>
                      )}

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-ink">OS #{order.numero}</span>
                          <span className="rounded-full bg-navy-50 px-2.5 py-1 text-[10px] font-semibold text-navy-700">{ETAPAS_OS[stage]}</span>
                          <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold text-ink-secondary">{PRIORIDADES_CARRETAS[order.prioridade]}</span>
                        </div>
                        <p className="mt-2 break-words text-sm leading-relaxed text-ink-secondary">{order.problema}</p>

                        {podeGerir && isOpen && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <label className="grid gap-1 text-[11px] font-semibold text-ink-muted">
                              Prioridade
                              <select
                                aria-label={`Prioridade da OS #${order.numero}`}
                                className="min-h-action rounded-[8px] border border-line-strong bg-white px-2 text-sm text-ink"
                                value={order.prioridade}
                                disabled={changing}
                                onChange={(event) => updatePriority(order.id, event.target.value)}
                              >
                                {Object.entries(PRIORIDADES_CARRETAS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                              </select>
                            </label>
                            {plate && (
                              <button
                                type="button"
                                className="min-h-action self-end rounded-[8px] border border-line-strong bg-white px-3 text-sm font-semibold text-ink-secondary"
                                disabled={changing}
                                onClick={() => print({ placa: plate, ordens: [order] })}
                              >
                                Imprimir esta OS
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <Link
                        href={detailHref(order.id)}
                        className="flex min-h-action items-center justify-between gap-2 rounded-[8px] bg-navy-700 px-3 text-sm font-semibold text-white sm:justify-center"
                      >
                        {actionLabel}
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </article>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      {!mobile && ordens.some((order) => !ordemCarretasAberta(order)) && (
        <details className="rounded-[9px] border border-line bg-white p-3">
          <summary className="min-h-action cursor-pointer py-3 text-sm font-semibold text-ink-secondary">Ordens encerradas</summary>
          <ul className="mt-2 divide-y divide-line-soft">
            {ordens.filter((order) => !ordemCarretasAberta(order)).map((order) => (
              <li key={order.id}>
                <Link href={detailHref(order.id)} className="flex min-h-action items-center py-2 text-sm text-navy-700 hover:underline">
                  OS #{order.numero} · {order.veiculo?.placa} · {order.problema}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

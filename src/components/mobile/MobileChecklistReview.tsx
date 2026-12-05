'use client'

import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileCheck2,
  Loader2,
  Send,
} from 'lucide-react'

import type { ChecklistReview } from '@/lib/checklist-review'

type Props = {
  review: ChecklistReview
  vehiclePlate: string
  profileName: string
  contextName: string
  odometerLabel: string
  generalNotes: string
  sending: boolean
  onBack: () => void
  onConfirm: () => void
}

export function MobileChecklistReview({
  review,
  vehiclePlate,
  profileName,
  contextName,
  odometerLabel,
  generalNotes,
  sending,
  onBack,
  onConfirm,
}: Props) {
  return (
    <div className="min-h-[100dvh] bg-surface-muted pb-28">
      <header className="sticky top-0 z-30 border-b border-line bg-white px-3 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="mx-auto flex max-w-[480px] items-center gap-2">
          <button
            type="button"
            aria-label="Voltar para o checklist"
            onClick={onBack}
            disabled={sending}
            className="grid min-h-action min-w-action place-items-center rounded-[8px] border border-line bg-white text-ink-secondary active:bg-surface-muted"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} />
          </button>

          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-700">
              Antes do envio
            </p>
            <h1 className="truncate text-lg font-bold text-ink">Revisar checklist</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[480px] space-y-3 px-3 py-3">
        <section className="trz-workflow-band" aria-label="Etapa atual do fluxo">
          <div>
            <span className="trz-workflow-label">Etapa atual</span>
            <strong className="trz-workflow-value">Revisão</strong>
          </div>
          <div>
            <span className="trz-workflow-label">Responsável</span>
            <strong className="trz-workflow-value">Operador autorizado</strong>
          </div>
          <div>
            <span className="trz-workflow-label">Próxima ação</span>
            <strong className="trz-workflow-value">Confirmar envio</strong>
          </div>
        </section>

        <section className="trz-mobile-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Veículo</p>
              <p className="mt-1 text-xl font-bold tracking-[0.04em] text-ink">{vehiclePlate}</p>
            </div>
            <FileCheck2 className="h-6 w-6 text-navy-700" strokeWidth={1.75} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line-soft pt-3 text-xs">
            <div>
              <dt className="text-ink-muted">Perfil</dt>
              <dd className="mt-0.5 font-semibold text-ink">{profileName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Contexto</dt>
              <dd className="mt-0.5 font-semibold text-ink">{contextName}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Hodômetro</dt>
              <dd className="mt-0.5 font-semibold text-ink">{odometerLabel}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Evidências</dt>
              <dd className="mt-0.5 flex items-center gap-1 font-semibold text-ink">
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                {review.totals.photos} foto(s)
              </dd>
            </div>
          </dl>
        </section>

        <section className="trz-mobile-card overflow-hidden" aria-labelledby="review-summary-title">
          <div className="border-b border-line px-4 py-3">
            <h2 id="review-summary-title" className="text-sm font-semibold text-ink">Resumo para confirmação</h2>
          </div>
          <div className="grid grid-cols-2 divide-x divide-y divide-line-soft">
            <div className="px-2 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-state-ok">{review.totals.ok}</p>
              <p className="text-[10px] text-ink-muted">Conformes</p>
            </div>
            <div className="px-2 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-state-danger">{review.totals.nonConforming}</p>
              <p className="text-[10px] text-ink-muted">Não conformes</p>
            </div>
            <div className="px-2 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-ink">{review.totals.automatic}</p>
              <p className="text-[10px] text-ink-muted">Automáticos</p>
            </div>
            <div className="px-2 py-3 text-center">
              <p className="text-xl font-bold tabular-nums text-ink-secondary">{review.totals.notApplicable}</p>
              <p className="text-[10px] text-ink-muted">Não se aplica</p>
            </div>
          </div>
        </section>

        <section className="trz-mobile-card overflow-hidden" aria-labelledby="review-categories-title">
          <div className="border-b border-line px-4 py-3">
            <h2 id="review-categories-title" className="text-sm font-semibold text-ink">Categorias revisadas</h2>
          </div>
          <ul className="divide-y divide-line-soft">
            {review.categories.map((category) => (
              <li key={category.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{category.name}</p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {category.ok} OK · {category.nonConforming} reprovado(s) · {category.notApplicable} N/A
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-muted">
                    {category.automatic} automático(s) · {category.photos} foto(s)
                  </p>
                </div>
                <span className="inline-flex min-h-7 items-center gap-1 rounded-full bg-state-ok-bg px-2.5 text-[11px] font-semibold text-state-ok">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Incluída no resumo
                </span>
              </li>
            ))}
          </ul>
        </section>

        {review.nonConformities.length > 0 && (
          <section className="overflow-hidden rounded-[9px] border border-state-warn/30 bg-white" aria-labelledby="review-nonconformities-title">
            <div className="flex items-center gap-2 border-b border-state-warn/20 bg-state-warn-bg px-4 py-3">
              <AlertTriangle className="h-4 w-4 text-state-warn" aria-hidden="true" />
              <h2 id="review-nonconformities-title" className="text-sm font-semibold text-state-warn">
                Não conformidades registradas
              </h2>
            </div>
            <ul className="divide-y divide-line-soft">
              {review.nonConformities.map((item) => (
                <li key={item.itemId} className="px-4 py-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-muted">{item.categoryName}</p>
                  <p className="mt-1 text-sm font-semibold text-ink">{item.itemName}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{item.observation}</p>
                  <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-ink-muted">
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.evidenceRequired ? 'Evidência obrigatória' : 'Evidência'} · {item.photoCount} foto(s)
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {generalNotes.trim() && (
          <section className="trz-mobile-card p-4">
            <h2 className="text-sm font-semibold text-ink">Observações gerais</h2>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">{generalNotes.trim()}</p>
          </section>
        )}
      </main>

      <footer className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-line bg-white px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
          <button
            type="button"
            onClick={onBack}
            disabled={sending}
            className="min-h-action rounded-[8px] border border-line-strong bg-white px-3 text-sm font-semibold text-ink-secondary disabled:opacity-50"
          >
            Corrigir
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={sending}
            className="flex min-h-action items-center justify-center gap-2 rounded-[8px] bg-navy-700 px-3 text-sm font-semibold text-white disabled:bg-line-strong disabled:text-ink-muted"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {sending ? 'Enviando...' : 'Confirmar envio'}
          </button>
        </div>
      </footer>
    </div>
  )
}

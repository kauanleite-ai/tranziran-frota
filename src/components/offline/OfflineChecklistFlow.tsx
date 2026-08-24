'use client'

import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LockKeyhole,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { OfflineChecklistItemCard } from '@/components/offline/OfflineChecklistItemCard'
import { OfflinePhotoInput } from '@/components/offline/OfflinePhotoInput'
import { OfflineVisualDamage } from '@/components/offline/OfflineVisualDamage'
import { useToast } from '@/components/ui/Toast'
import { perfilPossuiMapaAvarias } from '@/lib/checklist-avarias'
import { getOfflineDatabase } from '@/lib/offline/database'
import {
  submissionFingerprintSource,
  sha256Hex,
} from '@/lib/offline/fingerprint'
import {
  freezeChecklist,
  saveAnswer,
  updateChecklistDraft,
} from '@/lib/offline/repository'
import { triggerOfflineSync } from '@/lib/offline/sync-runtime'
import {
  SYNC_STATUS,
  SYNC_STATUS_LABEL,
  type OfflineAnswer,
  type OfflineChecklist,
  type OfflineChecklistCategoria,
  type OfflineChecklistSubmission,
  type OfflinePhoto,
  type OfflineSnapshot,
} from '@/lib/offline/types'
import { pneuProblemaCompleto } from '@/types/checklist-defeitos'

type Step =
  | { kind: 'BASE'; label: string }
  | { kind: 'CATEGORY'; label: string; category: OfflineChecklistCategoria }
  | { kind: 'VISUAL_DAMAGE'; label: string }
  | { kind: 'REVIEW'; label: string }

function photoMetadata(photo: OfflinePhoto) {
  return {
    storage_path: photo.storagePath,
    nome_original: photo.originalName,
    tamanho_bytes: photo.sizeBytes,
    mime_type: photo.mimeType,
  }
}

export function OfflineChecklistFlow({
  initialChecklist,
  snapshot,
  onClose,
}: {
  initialChecklist: OfflineChecklist
  snapshot: OfflineSnapshot
  onClose: () => void
}) {
  const { success, error: toastError } = useToast()
  const [checklist, setChecklist] = useState(initialChecklist)
  const [answers, setAnswers] = useState<OfflineAnswer[]>([])
  const [photos, setPhotos] = useState<OfflinePhoto[]>([])
  const [loading, setLoading] = useState(true)
  const [finalizing, setFinalizing] = useState(false)
  const pendingWrites = useRef<Promise<void>>(Promise.resolve())

  const hasVisualMap = perfilPossuiMapaAvarias(snapshot.profileCode)
  const steps: Step[] = [
    ...(checklist.nature === 'inicial'
      ? [{ kind: 'BASE' as const, label: 'Fotos-base' }]
      : []),
    ...snapshot.payload.checklist.categorias.map((category) => ({
      kind: 'CATEGORY' as const,
      label: category.nome,
      category,
    })),
    ...(hasVisualMap
      ? [{ kind: 'VISUAL_DAMAGE' as const, label: 'Avarias visuais' }]
      : []),
    { kind: 'REVIEW' as const, label: 'Revisão' },
  ]
  const step = steps[Math.min(checklist.currentStep, steps.length - 1)]

  const refreshPhotos = useCallback(async () => {
    const stored = await getOfflineDatabase().photos
      .where('checklistId')
      .equals(checklist.id)
      .toArray()
    setPhotos(stored)
  }, [checklist.id])

  const refreshChecklist = useCallback(async () => {
    const database = getOfflineDatabase()
    const [storedChecklist, storedAnswers, storedPhotos] = await Promise.all([
      database.checklists.get(checklist.id),
      database.answers.where('checklistId').equals(checklist.id).toArray(),
      database.photos.where('checklistId').equals(checklist.id).toArray(),
    ])
    if (storedChecklist) setChecklist(storedChecklist)
    setAnswers(storedAnswers)
    setPhotos(storedPhotos)
    setLoading(false)
  }, [checklist.id])

  useEffect(() => {
    const load = window.setTimeout(() => void refreshChecklist(), 0)
    return () => window.clearTimeout(load)
  }, [refreshChecklist])

  function queueWrite(write: () => Promise<void>) {
    pendingWrites.current = pendingWrites.current.then(write, write)
    return pendingWrites.current
  }

  function changeAnswer(next: OfflineAnswer) {
    setAnswers((current) =>
      current.map((answer) => (answer.id === next.id ? next : answer))
    )
    void queueWrite(() => saveAnswer(next))
  }

  function changeChecklist(
    patch: Parameters<typeof updateChecklistDraft>[1]
  ) {
    setChecklist((current) => ({
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    }))
    void queueWrite(() => updateChecklistDraft(checklist.id, patch))
  }

  function validationMessage() {
    const allItems = snapshot.payload.checklist.categorias.flatMap(
      (category) => category.checklist_items
    )

    for (const item of allItems) {
      if (item.documento_central) continue
      const answer = answers.find((entry) => entry.itemId === item.id)
      if (!answer?.answer) return `Responda o item “${item.nome}”.`
      if (answer.answer === 'nao_ok' && !answer.notes.trim()) {
        return `Descreva a não conformidade em “${item.nome}”.`
      }
      if (
        answer.answer === 'nao_ok' &&
        (item.defeitos_possiveis?.length ?? 0) > 0 &&
        answer.defectIds.length === 0
      ) {
        return `Selecione o defeito em “${item.nome}”.`
      }
      if (
        answer.answer === 'nao_ok' &&
        item.tipo_detalhamento === 'pneu' &&
        (!answer.tires.length || answer.tires.some((tire) => !pneuProblemaCompleto(tire)))
      ) {
        return `Complete lado, eixo, posição e defeito dos pneus em “${item.nome}”.`
      }

      const itemPhotos = photos.filter(
        (photo) => photo.ownerType === 'ANSWER' && photo.ownerId === item.id
      )
      const photoRequired =
        item.foto_politica?.exige_na_natureza ||
        (answer.answer === 'nao_ok' &&
          item.foto_politica?.exige_se_nao_ok !== false)
      if (photoRequired && !itemPhotos.length) {
        return `Adicione a foto obrigatória em “${item.nome}”.`
      }
    }

    if (checklist.nature === 'inicial') {
      const requiredSlots = snapshot.payload.base_photo_slots.filter(
        (slot) => slot.obrigatoria
      )
      const missing = requiredSlots.filter(
        (slot) =>
          !photos.some(
            (photo) => photo.ownerType === 'BASE' && photo.ownerId === slot.id
          )
      )
      if (requiredSlots.length !== 10 || missing.length) {
        return `Checklist inicial exige 10 fotos-base; faltam ${missing.length}.`
      }
    }

    if (hasVisualMap) {
      if (checklist.visualDamages.modo === 'nao_informado') {
        return 'Confirme o mapa visual de avarias.'
      }
      if (
        checklist.visualDamages.modo === 'com_avarias' &&
        checklist.visualDamages.avarias.length === 0
      ) {
        return 'Adicione ao menos uma avaria visual ou marque “sem avarias”.'
      }
      for (const damage of checklist.visualDamages.avarias) {
        const evidence = photos.some(
          (photo) =>
            photo.ownerType === 'VISUAL_DAMAGE' && photo.ownerId === damage.local_id
        )
        if (!damage.tipo_avaria || !damage.descricao.trim() || !evidence) {
          return `Complete tipo, descrição e foto da avaria em ${damage.zona_nome}.`
        }
      }
    }

    return null
  }

  async function finalize() {
    await pendingWrites.current
    const error = validationMessage()
    if (error) {
      toastError(error)
      return
    }

    setFinalizing(true)
    try {
      const finalizedAt = new Date().toISOString()
      const selectedPending = new Set(checklist.inheritedValidationKeys)
      const submission: OfflineChecklistSubmission = {
        checklist_id: checklist.id,
        veiculo_id: checklist.vehicleId,
        motorista_id: checklist.driverId || undefined,
        template_version_id: snapshot.templateVersionId,
        checklist_perfil_id: snapshot.payload.checklist.perfil.id,
        contexto_id: checklist.contextId,
        tipo: checklist.nature,
        km: checklist.km ?? undefined,
        observacoes_gerais: checklist.generalNotes || undefined,
        respostas: answers.map((answer) => {
          const answerPhotos = photos.filter(
            (photo) =>
              photo.ownerType === 'ANSWER' && photo.ownerId === answer.itemId
          )
          return {
            item_id: answer.itemId,
            resposta: answer.answer,
            observacao: answer.notes || undefined,
            defeito_ids: answer.defectIds.length ? answer.defectIds : undefined,
            defeitos_contexto:
              Object.keys(answer.defectContext).length > 0
                ? answer.defectContext
                : undefined,
            pneus: answer.tires.length
              ? answer.tires.map((tire) => ({
                  lado: tire.lado,
                  eixo: tire.eixo ? Number(tire.eixo) : null,
                  posicao: tire.posicao,
                  defeito_ids: tire.defeito_ids,
                }))
              : undefined,
            fotos: answerPhotos.length
              ? answerPhotos.map(photoMetadata)
              : undefined,
          }
        }),
        fotos_base:
          checklist.nature === 'inicial'
            ? snapshot.payload.base_photo_slots
                .filter((slot) => slot.obrigatoria)
                .map((slot) => {
                  const photo = photos.find(
                    (entry) => entry.ownerType === 'BASE' && entry.ownerId === slot.id
                  )!
                  return { slot_id: slot.id, ...photoMetadata(photo) }
                })
            : undefined,
        pendencias_validacao: snapshot.payload.checklist.pendencias_ativas
          .filter((pending) => {
            const key = [
              pending.ordem_id,
              pending.item_id,
              pending.defeito_id,
              JSON.stringify(pending.contexto_chave ?? {}),
            ].join('|')
            return selectedPending.has(key)
          })
          .map((pending) => ({
            ordem_id: pending.ordem_id,
            item_id: pending.item_id,
            defeito_id: pending.defeito_id,
            contexto_chave: pending.contexto_chave,
          })),
        avarias_visuais: hasVisualMap
          ? {
              possui_avarias: checklist.visualDamages.modo === 'com_avarias',
              avarias: checklist.visualDamages.avarias.map((damage) => ({
                zona_codigo: damage.zona_codigo,
                tipo_avaria: damage.tipo_avaria,
                descricao: damage.descricao,
                fotos: photos
                  .filter(
                    (photo) =>
                      photo.ownerType === 'VISUAL_DAMAGE' &&
                      photo.ownerId === damage.local_id
                  )
                  .map(photoMetadata),
              })),
            }
          : undefined,
        offline: {
          operation_id: checklist.operationId,
          payload_hash: '',
          snapshot_version: snapshot.version,
          snapshot_at: snapshot.syncedAt,
          km_baseline: checklist.kmBaseline,
          started_at: checklist.createdAt,
          finalized_at: finalizedAt,
        },
      }

      const fingerprint = await sha256Hex(submissionFingerprintSource(submission))
      submission.offline.payload_hash = fingerprint
      await freezeChecklist(checklist.id, submission, fingerprint)
      await refreshChecklist()

      if (navigator.onLine) void triggerOfflineSync()
      success('Checklist congelado. Aguardando sincronização.')
    } catch (error) {
      toastError(
        error instanceof Error ? error.message : 'Erro ao finalizar checklist offline.'
      )
    } finally {
      setFinalizing(false)
    }
  }

  if (loading || !step) {
    return (
      <div className="grid min-h-[100dvh] place-items-center">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    )
  }

  if (checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
    return (
      <div className="min-h-[100dvh] bg-surface-muted px-4 pb-8 pt-[max(24px,env(safe-area-inset-top))]">
        <section className="rounded-[9px] border border-line bg-white p-5 text-center">
          {checklist.status === SYNC_STATUS.SYNCED ? (
            <CheckCircle2 className="mx-auto h-8 w-8 text-state-ok" />
          ) : (
            <LockKeyhole className="mx-auto h-8 w-8 text-navy-700" />
          )}
          <h1 className="mt-3 text-base font-semibold">
            {SYNC_STATUS_LABEL[checklist.status]}
          </h1>
          <p className="mt-2 text-xs leading-5 text-ink-muted">
            O payload está congelado e não pode sofrer alterações durante a
            sincronização.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 min-h-11 rounded-[8px] bg-navy-900 px-4 text-sm font-semibold text-white"
          >
            Voltar à fila
          </button>
        </section>
      </div>
    )
  }

  return (
    <div className="min-h-[100dvh] bg-surface-muted">
      <header className="sticky top-0 z-20 border-b border-line bg-white px-4 pb-3 pt-[max(10px,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Voltar"
            onClick={() => {
              if (checklist.currentStep === 0) onClose()
              else changeChecklist({ currentStep: checklist.currentStep - 1 })
            }}
            className="grid h-11 w-11 place-items-center rounded-[8px] border border-line"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold text-brand-red">
              SALVO NESTE DISPOSITIVO
            </p>
            <h1 className="truncate text-sm font-semibold">
              {snapshot.payload.checklist.veiculo.placa} · {step.label}
            </h1>
          </div>
          <span className="text-[10px] text-ink-muted">
            {checklist.currentStep + 1}/{steps.length}
          </span>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-line-soft">
          <div
            className="h-full bg-navy-800"
            style={{ width: `${((checklist.currentStep + 1) / steps.length) * 100}%` }}
          />
        </div>
      </header>

      <main className="space-y-3 px-4 py-4 pb-28">
        {step.kind === 'BASE' &&
          snapshot.payload.base_photo_slots.map((slot) => (
            <section key={slot.id} className="rounded-[9px] border border-line bg-white p-4">
              <h2 className="text-sm font-semibold">{slot.ordem}. {slot.nome}</h2>
              {slot.descricao && (
                <p className="mt-1 text-xs text-ink-muted">{slot.descricao}</p>
              )}
              <div className="mt-3">
                <OfflinePhotoInput
                  checklist={checklist}
                  ownerType="BASE"
                  ownerId={slot.id}
                  photos={photos.filter(
                    (photo) => photo.ownerType === 'BASE' && photo.ownerId === slot.id
                  )}
                  onChange={refreshPhotos}
                  required={slot.obrigatoria}
                  maxPhotos={1}
                />
              </div>
            </section>
          ))}

        {step.kind === 'CATEGORY' &&
          step.category.checklist_items.map((item) => (
            <OfflineChecklistItemCard
              key={item.id}
              item={item}
              answer={answers.find((answer) => answer.itemId === item.id)}
              checklist={checklist}
              photos={photos.filter(
                (photo) => photo.ownerType === 'ANSWER' && photo.ownerId === item.id
              )}
              inherited={snapshot.payload.checklist.pendencias_ativas.filter(
                (pending) => pending.item_id === item.id
              )}
              snapshotAt={snapshot.syncedAt}
              validationKeys={checklist.inheritedValidationKeys}
              onValidationKeysChange={(keys) =>
                changeChecklist({ inheritedValidationKeys: keys })
              }
              onAnswerChange={changeAnswer}
              onPhotosChange={refreshPhotos}
            />
          ))}

        {step.kind === 'VISUAL_DAMAGE' && (
          <OfflineVisualDamage
            value={checklist.visualDamages}
            checklist={checklist}
            photos={photos}
            onChange={(visualDamages) => changeChecklist({ visualDamages })}
            onPhotosChange={refreshPhotos}
          />
        )}

        {step.kind === 'REVIEW' && (
          <section className="space-y-4 rounded-[9px] border border-line bg-white p-4">
            <div className="flex gap-2 rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Ao finalizar, respostas e fotos serão congeladas. O servidor só
              mostrará o checklist como concluído depois da confirmação integral.
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Observações gerais</span>
              <textarea
                value={checklist.generalNotes}
                onChange={(event) =>
                  changeChecklist({ generalNotes: event.target.value })
                }
                rows={4}
                className="w-full resize-none rounded-[8px] border border-line-strong p-3 text-base"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-[8px] bg-surface-muted p-3 text-xs">
              <span>Respostas</span>
              <strong className="text-right">
                {answers.filter((answer) => answer.answer).length}/{answers.length}
              </strong>
              <span>Fotos locais</span>
              <strong className="text-right">{photos.length}</strong>
              <span>Não conformidades</span>
              <strong className="text-right">
                {answers.filter((answer) => answer.answer === 'nao_ok').length}
              </strong>
            </div>
          </section>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[480px] border-t border-line bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
        {step.kind === 'REVIEW' ? (
          <button
            type="button"
            onClick={finalize}
            disabled={finalizing}
            className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] bg-navy-900 text-sm font-semibold text-white disabled:opacity-50"
          >
            {finalizing && <Loader2 className="h-4 w-4 animate-spin" />}
            Finalizar offline
          </button>
        ) : (
          <button
            type="button"
            onClick={() => changeChecklist({ currentStep: checklist.currentStep + 1 })}
            className="flex min-h-action w-full items-center justify-center gap-2 rounded-[8px] bg-navy-900 text-sm font-semibold text-white"
          >
            Continuar
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </footer>
    </div>
  )
}

import type { FinalizarChecklistInput } from '../actions/checklists'
import type { ChecklistDraft, ChecklistDraftRepository, DraftPayload } from './repository'
import { decodeMobileDraftSnapshot, encodeMobileDraftSnapshot, restoreMobileWizardState, type MobileDraftHeader } from './mobile-snapshot'

export function initialMobileDraft(header: MobileDraftHeader, itemIds: readonly string[]): DraftPayload {
  return encodeMobileDraftSnapshot(header, {
    categoryIndex: 0, reviewing: false, basePhotosCompleted: header.nature !== 'inicial', observations: '',
    answers: new Map(itemIds.map(id => [id, { resposta: null, observacao: '', fotos: [] }])),
    selectedValidations: new Set(), basePhotos: {}, damage: { modo: 'nao_informado', avarias: [] },
  })
}

export function pendingMobileDraft(draft: ChecklistDraft): FinalizarChecklistInput {
  const payload = draft.payload
  const snapshot = decodeMobileDraftSnapshot(payload.snapshot)
  const input = payload.input as unknown as FinalizarChecklistInput
  if (payload.phase !== 'submitting' || payload.vehicleId !== snapshot.vehicleId || payload.profileCode !== snapshot.profileCode ||
    !input || input.checklist_id !== draft.id || input.veiculo_id !== snapshot.vehicleId ||
    input.template_version_id !== snapshot.templateVersionId || input.checklist_perfil_id !== snapshot.profileId ||
    input.contexto_id !== snapshot.contextId || input.tipo !== snapshot.nature || (input.motorista_id ?? '') !== snapshot.driverId ||
    input.offline !== undefined || !Array.isArray(input.respostas)) {
    throw new Error('Tentativa local incompatível. Registro preservado.')
  }
  return input
}

export function protectedMobilePayload(draft: ChecklistDraft, snapshotPayload: DraftPayload, input: FinalizarChecklistInput): DraftPayload {
  const snapshot = decodeMobileDraftSnapshot(snapshotPayload)
  const payload: DraftPayload = { phase: 'submitting', vehicleId: snapshot.vehicleId, profileCode: snapshot.profileCode,
    snapshot: snapshotPayload, input: JSON.parse(JSON.stringify(input)) }
  pendingMobileDraft({ ...draft, payload })
  return payload
}

export function rolledBackMobilePayload(draft: ChecklistDraft): DraftPayload {
  pendingMobileDraft(draft)
  const snapshot = decodeMobileDraftSnapshot(draft.payload.snapshot)
  const state = restoreMobileWizardState(snapshot)
  // O servidor pode ter removido as evidências desta tentativa. Não reutilizá-las.
  const { vehicleId, driverId, profileId, profileCode, contextId, templateVersionId, nature, km, kmOrigin, kmReadingId, kmReason, startedAt } = snapshot
  return encodeMobileDraftSnapshot({ vehicleId, driverId, profileId, profileCode, contextId, templateVersionId, nature, km, kmOrigin, kmReadingId, kmReason, startedAt }, {
    ...state, reviewing: false, basePhotosCompleted: nature !== 'inicial', basePhotos: {},
    answers: new Map([...state.answers].map(([id, answer]) => [id, { ...answer, fotos: [] }])),
    damage: { ...state.damage, avarias: state.damage.avarias.map(damage => ({ ...damage, fotos: [] })) },
  })
}

export async function assertNoProtectedDraft(repository: ChecklistDraftRepository, owner: string) {
  const list = await repository.list(owner)
  if (list.corruptedKeys.length || list.drafts.some(draft => draft.payload.phase !== 'editing')) {
    throw new Error('Há um envio pendente ou registro protegido. Verifique os rascunhos antes de iniciar outro checklist.')
  }
}

/** Serializa gravações da mesma instância, preservando revisão e identidade. */
export function createMobileDraftSession(repository: () => ChecklistDraftRepository, initial: ChecklistDraft) {
  let current = initial
  let closed = false
  let tail: Promise<unknown> = Promise.resolve()
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task)
    tail = result.catch(() => undefined)
    return result
  }
  function save(payload: DraftPayload) {
    return repository().save({ userId: current.userId, id: current.id, payload }, current.revision)
  }
  return {
    saveEditing(payload: DraftPayload) {
      return enqueue(async () => {
        if (closed || current.payload.phase !== 'editing') return
        decodeMobileDraftSnapshot(payload)
        if (JSON.stringify(payload) !== JSON.stringify(current.payload)) current = await save(payload)
      })
    },
    begin(payload: DraftPayload, input: FinalizarChecklistInput) {
      return enqueue(async () => {
        if (closed || current.payload.phase !== 'editing') throw new Error('Rascunho não está em edição.')
        await assertNoProtectedDraft(repository(), current.userId)
        current = await save(protectedMobilePayload(current, payload, input))
        return current
      })
    },
    confirmed() {
      return enqueue(async () => {
        pendingMobileDraft(current)
        // Não permitir que autosaves recriem um rascunho já confirmado.
        closed = true
        await repository().remove(current.userId, current.id, current.revision)
      })
    },
    rolledBack() {
      return enqueue(async () => {
        current = await save(rolledBackMobilePayload(current))
        return current
      })
    },
  }
}

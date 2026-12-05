import type { ChecklistDraft, ChecklistDraftRepository } from './repository'

export function isEditingDraft(draft: ChecklistDraft): boolean {
  return draft.payload.phase === 'editing' &&
    typeof draft.payload.vehicleId === 'string' && draft.payload.vehicleId.trim().length > 0
}

/** Never delete a submission or remote evidence from the draft list. */
export async function discardEditingDraft(
  repository: ChecklistDraftRepository,
  ownerId: string,
  draft: ChecklistDraft,
  hasPendingAttempt: () => boolean,
) {
  if (draft.userId !== ownerId || !isEditingDraft(draft)) {
    throw new Error('Este registro não pode ser descartado como rascunho em edição.')
  }
  const current = await repository.get(ownerId, draft.id)
  if (!current || current.revision !== draft.revision || !isEditingDraft(current)) {
    throw new Error('O rascunho foi alterado. Atualize a lista antes de descartar.')
  }
  if (hasPendingAttempt()) {
    throw new Error('Existe um envio pendente. Confirme o resultado antes de descartar rascunhos.')
  }
  await repository.remove(ownerId, current.id, current.revision)
}

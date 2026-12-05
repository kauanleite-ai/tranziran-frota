'use client'

import { enviarChecklistOnline, obterDonoDaTentativa } from '../enviar-checklist-online'
import { readChecklistAttempt } from '../checklist-submission-attempt'
import type { ChecklistDraft } from './repository'
import { pendingMobileDraft } from './mobile-session'

export async function submitProtectedMobileDraft(draft: ChecklistDraft) {
  if (await obterDonoDaTentativa() !== draft.userId) throw new Error('Sessão alterada. Entre novamente.')
  const input = pendingMobileDraft(draft)
  const previous = readChecklistAttempt(window.sessionStorage, draft.userId)
  if (previous && JSON.stringify(previous) !== JSON.stringify(input)) {
    throw new Error('Outra tentativa está pendente nesta sessão. Nenhum envio foi feito.')
  }
  return enviarChecklistOnline(input)
}

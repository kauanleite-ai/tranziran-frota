import type { FinalizarChecklistInput } from '@/lib/actions/checklists'

type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const storageKey = (userId: string) => `tranziran:checklist-envio:v1:${userId}`

export function readChecklistAttempt(storage: AttemptStorage, userId: string) {
  const value = storage.getItem(storageKey(userId))
  if (!value) return null
  try {
    const parsed = JSON.parse(value) as FinalizarChecklistInput | null
    return parsed?.checklist_id && Array.isArray(parsed.respostas) ? parsed : null
  } catch {
    return null
  }
}

export function freezeChecklistAttempt(
  storage: AttemptStorage,
  userId: string,
  input: FinalizarChecklistInput,
) {
  if (!input.checklist_id) throw new Error('Identificação da tentativa obrigatória.')
  const previous = readChecklistAttempt(storage, userId)
  if (previous) {
    if (previous.checklist_id !== input.checklist_id) {
      throw new Error('Retome o envio anterior na tela de novo checklist.')
    }
    return previous
  }
  storage.setItem(storageKey(userId), JSON.stringify(input))
  return input
}

export function clearChecklistAttempt(storage: AttemptStorage, userId: string, attemptId: string) {
  if (readChecklistAttempt(storage, userId)?.checklist_id === attemptId) {
    storage.removeItem(storageKey(userId))
  }
}

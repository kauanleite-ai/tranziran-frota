import type { FinalizarChecklistInput } from '@/lib/actions/checklists'

type AttemptStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const storageKey = (userId: string) => `tranziran:checklist-envio:v1:${userId}`

export class CorruptedChecklistAttemptError extends Error {
  constructor() {
    super('A tentativa de envio anterior está inválida neste dispositivo. Os dados foram preservados. Não limpe o armazenamento; solicite suporte antes de enviar outro checklist.')
    this.name = 'CorruptedChecklistAttemptError'
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

function hasAttemptEnvelope(value: unknown): value is FinalizarChecklistInput {
  return isRecord(value) &&
    isId(value.checklist_id) && isId(value.veiculo_id) && isId(value.template_version_id) &&
    typeof value.tipo === 'string' &&
    ['inicial', 'periodico', 'operacional', 'base', 'saida', 'retorno'].includes(value.tipo) &&
    Array.isArray(value.respostas) && value.respostas.every((answer: unknown) =>
      isRecord(answer) && isId(answer.item_id) &&
      (answer.resposta === null || (typeof answer.resposta === 'string' && ['ok', 'nao_tem', 'nao_ok', 'nao_aplica'].includes(answer.resposta))))
}

export function readChecklistAttempt(storage: AttemptStorage, userId: string) {
  const value = storage.getItem(storageKey(userId))
  if (value === null) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new CorruptedChecklistAttemptError()
  }
  if (!hasAttemptEnvelope(parsed)) throw new CorruptedChecklistAttemptError()
  return parsed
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

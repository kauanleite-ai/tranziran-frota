import type { ChecklistDraft, ChecklistDraftRepository, DraftJson, DraftPayload } from './repository'

type DraftStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>
const namespace = 'tranziran:checklist-draft:v1:'

function segment(value: string) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Identificação de rascunho obrigatória.')
  return encodeURIComponent(value)
}

function prefix(userId: string) {
  return `${namespace}${segment(userId)}:`
}

function keyFor(userId: string, id: string) {
  return `${prefix(userId)}${segment(id)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
}

/** Não serializa silenciosamente Blob, Map, Set, Date, undefined ou ciclos. */
function isJson(value: unknown, ancestors = new Set<object>()): value is DraftJson {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object' || ancestors.has(value)) return false
  if (!Array.isArray(value) && !isRecord(value)) return false
  ancestors.add(value)
  const valid = Array.isArray(value)
    ? Object.getPrototypeOf(value) === Array.prototype &&
      Reflect.ownKeys(value).length === value.length + 1 &&
      Array.from({ length: value.length }, (_, index) => {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
        return !!descriptor?.enumerable && 'value' in descriptor && isJson(descriptor.value, ancestors)
      }).every(Boolean)
    : Reflect.ownKeys(value).every((key) => {
      if (typeof key !== 'string') return false
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      return !!descriptor?.enumerable && 'value' in descriptor && isJson(descriptor.value, ancestors)
    })
  ancestors.delete(value)
  return valid
}

function isPayload(value: unknown): value is DraftPayload {
  return isRecord(value) && isJson(value)
}

function decode(raw: string, userId: string, key: string): ChecklistDraft | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || value.version !== 1 || value.userId !== userId ||
      typeof value.id !== 'string' || keyFor(userId, value.id) !== key ||
      typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 1 ||
      typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt)) ||
      !isPayload(value.payload)) return null
    return {
      version: 1, userId, id: value.id, revision: value.revision,
      updatedAt: value.updatedAt, payload: value.payload,
    }
  } catch {
    return null
  }
}

/** Um registro por chave: corrupção de um rascunho não esconde os outros. */
export function createLocalChecklistDraftRepository(storage: DraftStorage): ChecklistDraftRepository {
  function read(userId: string, id: string) {
    const key = keyFor(userId, id)
    const raw = storage.getItem(key)
    if (raw === null) return null
    const draft = decode(raw, userId, key)
    if (!draft) throw new Error('Rascunho corrompido. Registro original preservado.')
    return draft
  }

  function checkRevision(current: ChecklistDraft | null, expected: number | null) {
    if ((current?.revision ?? null) !== expected) {
      throw new Error('Rascunho alterado ou removido. Recarregue antes de continuar.')
    }
  }

  return {
    async get(userId, id) { return read(userId, id) },
    async list(userId) {
      const ownerPrefix = prefix(userId)
      const keys = new Set<string>()
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (key?.startsWith(ownerPrefix)) keys.add(key)
      }
      const drafts: ChecklistDraft[] = []
      const corruptedKeys: string[] = []
      for (const key of keys) {
        const raw = storage.getItem(key)
        if (raw === null) continue
        const draft = decode(raw, userId, key)
        if (draft) drafts.push(draft)
        else corruptedKeys.push(key)
      }
      drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
      return { drafts, corruptedKeys }
    },
    async save(input, expectedRevision) {
      const key = keyFor(input.userId, input.id)
      const current = read(input.userId, input.id)
      checkRevision(current, expectedRevision)
      if (!isPayload(input.payload)) throw new Error('Dados de rascunho não serializáveis.')
      const revision = (current?.revision ?? 0) + 1
      if (!Number.isSafeInteger(revision)) throw new Error('Limite de revisões atingido.')
      const draft: ChecklistDraft = {
        version: 1, userId: input.userId, id: input.id, revision,
        updatedAt: new Date().toISOString(), payload: input.payload,
      }
      const serialized = JSON.stringify(draft)
      // Quota/indisponibilidade propagam erro; nunca reportar sucesso falso.
      storage.setItem(key, serialized)
      return JSON.parse(serialized) as ChecklistDraft
    },
    async remove(userId, id, expectedRevision) {
      const current = read(userId, id)
      if (!current) throw new Error('Rascunho não encontrado.')
      checkRevision(current, expectedRevision)
      storage.removeItem(keyFor(userId, id))
    },
  }
}

// Shared format for the transactional migration. Keep legacy validation intact.
export { prefix as draftStoragePrefix, keyFor as draftStorageKey, decode as decodeStoredDraft, isPayload as isDraftPayload }

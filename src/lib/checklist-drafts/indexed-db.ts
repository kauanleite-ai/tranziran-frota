import type { ChecklistDraft, ChecklistDraftRepository, DraftList } from './repository'
import { decodeStoredDraft, draftStorageKey, draftStoragePrefix, isDraftPayload } from './local-storage'

export const ONLINE_DRAFT_DATABASE = 'tranziran-frota-online-drafts'
const RECORDS = 'drafts'
const MIGRATIONS = 'legacyImports'
type LegacyStorage = Pick<Storage, 'length' | 'key' | 'getItem'>
type Options = { indexedDB: IDBFactory; keyRange: typeof IDBKeyRange; legacy: LegacyStorage; name?: string }

function request<T>(operation: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result)
    operation.onerror = () => reject(operation.error ?? new Error('Falha no IndexedDB.'))
  })
}

function open(options: Options): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const operation = options.indexedDB.open(options.name ?? ONLINE_DRAFT_DATABASE, 1)
    let blocked = false
    operation.onupgradeneeded = () => {
      operation.result.createObjectStore(RECORDS)
      operation.result.createObjectStore(MIGRATIONS)
    }
    operation.onblocked = () => { blocked = true; reject(new Error('Feche outras abas do ERP para liberar os rascunhos.')) }
    operation.onerror = () => reject(operation.error ?? new Error('Não foi possível abrir os rascunhos.'))
    operation.onsuccess = () => {
      const database = operation.result
      if (blocked) { database.close(); return }
      database.onversionchange = () => database.close()
      resolve(database)
    }
  })
}

function legacyEntries(storage: LegacyStorage, prefix: string): [string, string][] {
  const entries = new Map<string, string>()
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i)
    if (!key?.startsWith(prefix)) continue
    const raw = storage.getItem(key)
    if (raw !== null) entries.set(key, raw)
  }
  return [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
}

export function createIndexedChecklistDraftRepository(options: Options): ChecklistDraftRepository {
  async function transact<T>(userId: string, work: (records: IDBObjectStore, range: IDBKeyRange) => Promise<T>): Promise<T> {
    const prefix = draftStoragePrefix(userId)
    const range = options.keyRange.bound(prefix, prefix + '\uffff')
    const database = await open(options)
    try {
      const transaction = database.transaction([RECORDS, MIGRATIONS], 'readwrite')
      const completed = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error ?? new Error('Gravação local cancelada.'))
      })
      // Observe abort immediately, including failures before work() is reached.
      void completed.catch(() => undefined)
      try {
        const records = transaction.objectStore(RECORDS)
        const migrations = transaction.objectStore(MIGRATIONS)
        const marker: unknown = await request(migrations.get(userId))
        const entries = legacyEntries(options.legacy, prefix)
        const manifest = JSON.stringify(entries)
        if (marker === undefined) {
          if (await request(records.count(range))) throw new Error('Migração sem marcador. Registros preservados.')
          for (const [key, raw] of entries) await request(records.add(raw, key))
          await request(migrations.add(manifest, userId))
        } else if (marker !== manifest) {
          // A stale application wrote to LocalStorage after migration. Never silently discard it.
          throw new Error('Rascunhos da versão anterior foram alterados. Feche outras abas e solicite recuperação. Dados preservados.')
        }
        const result = await work(records, range)
        await completed
        return result
      } catch (error) {
        try { transaction.abort() } catch { /* already aborted or complete */ }
        await completed.catch(() => undefined)
        throw error
      }
    } finally { database.close() }
  }

  async function read(records: IDBObjectStore, userId: string, id: string) {
    const key = draftStorageKey(userId, id)
    const raw: unknown = await request(records.get(key))
    if (raw === undefined) return null
    const draft = typeof raw === 'string' ? decodeStoredDraft(raw, userId, key) : null
    if (!draft) throw new Error('Rascunho corrompido. Registro original preservado.')
    return draft
  }

  async function listRecords(records: IDBObjectStore, range: IDBKeyRange, userId: string): Promise<DraftList> {
    const keys = await request(records.getAllKeys(range))
    const drafts: ChecklistDraft[] = []
    const corruptedKeys: string[] = []
    for (const rawKey of keys) {
      const key = String(rawKey)
      const raw: unknown = await request(records.get(rawKey))
      const draft = typeof raw === 'string' ? decodeStoredDraft(raw, userId, key) : null
      if (draft) drafts.push(draft)
      else corruptedKeys.push(key)
    }
    drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
    return { drafts, corruptedKeys }
  }

  async function assertNoOtherProtected(records: IDBObjectStore, range: IDBKeyRange, userId: string, id: string) {
    const list = await listRecords(records, range, userId)
    if (list.corruptedKeys.length || list.drafts.some(draft => draft.id !== id && draft.payload.phase !== 'editing')) {
      throw new Error('Há outro registro protegido. Verifique os rascunhos antes de continuar.')
    }
  }

  function checkRevision(current: ChecklistDraft | null, expected: number | null) {
    if ((current?.revision ?? null) !== expected) throw new Error('Rascunho alterado ou removido. Recarregue antes de continuar.')
  }

  return {
    get(userId, id) { return transact(userId, records => read(records, userId, id)) },
    list(userId) { return transact(userId, (records, range) => listRecords(records, range, userId)) },
    async save(input, expectedRevision) {
      if (!isDraftPayload(input.payload)) throw new Error('Dados de rascunho não serializáveis.')
      // Capture the exact input before waiting on a transaction in another tab.
      const payload = JSON.parse(JSON.stringify(input.payload)) as ChecklistDraft['payload']
      const { userId, id } = input
      return transact(userId, async (records, range) => {
        const current = await read(records, userId, id)
        checkRevision(current, expectedRevision)
        if (!current || (current.payload.phase === 'editing' && payload.phase === 'submitting')) {
          await assertNoOtherProtected(records, range, userId, id)
        }
        const revision = (current?.revision ?? 0) + 1
        if (!Number.isSafeInteger(revision)) throw new Error('Limite de revisões atingido.')
        const draft: ChecklistDraft = { version: 1, userId, id, revision, updatedAt: new Date().toISOString(), payload }
        await request(records.put(JSON.stringify(draft), draftStorageKey(userId, id)))
        return draft
      })
    },
    remove(userId, id, expectedRevision) {
      return transact(userId, async (records, range) => {
        const current = await read(records, userId, id)
        if (!current) throw new Error('Rascunho não encontrado.')
        checkRevision(current, expectedRevision)
        if (current.payload.phase === 'editing') await assertNoOtherProtected(records, range, userId, id)
        await request(records.delete(draftStorageKey(userId, id)))
      })
    },
  }
}

/** Only the online draft consumers use this database. No silent fallback to the old store. */
export function getBrowserChecklistDraftRepository(): ChecklistDraftRepository {
  if (typeof window === 'undefined' || !window.indexedDB || !window.IDBKeyRange) {
    throw new Error('IndexedDB indisponível. Nenhum rascunho foi alterado.')
  }
  return createIndexedChecklistDraftRepository({ indexedDB: window.indexedDB, keyRange: window.IDBKeyRange, legacy: window.localStorage })
}

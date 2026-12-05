import type { ChecklistDraft, ChecklistDraftRepository, DraftList } from './repository'
import { decodeMobileDraftSnapshot } from './mobile-snapshot'
import { isDraftPhoto, photoAcknowledged, photoPathMatchesDraft, sameSlot, slotPhotos, type DraftPhoto, type DraftPhotoCapture } from './photo-queue'
import { decodeStoredDraft, draftStorageKey, draftStoragePrefix, isDraftPayload } from './local-storage'

export const ONLINE_DRAFT_DATABASE = 'tranziran-frota-online-drafts'
const RECORDS = 'drafts'
const MIGRATIONS = 'legacyImports'
const PHOTOS = 'photos'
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
    const operation = options.indexedDB.open(options.name ?? ONLINE_DRAFT_DATABASE, 2)
    let blocked = false
    operation.onupgradeneeded = () => {
      const db = operation.result
      if (!db.objectStoreNames.contains(RECORDS)) db.createObjectStore(RECORDS)
      if (!db.objectStoreNames.contains(MIGRATIONS)) db.createObjectStore(MIGRATIONS)
      if (!db.objectStoreNames.contains(PHOTOS)) db.createObjectStore(PHOTOS)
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

export type MobileDraftStartResult = { kind: 'created'; draft: ChecklistDraft } | { kind: 'existing'; drafts: ChecklistDraft[] }

export function createIndexedChecklistDraftRepository(options: Options): ChecklistDraftRepository & {
  startMobileDraft(input: Pick<ChecklistDraft, 'userId' | 'id' | 'payload'>): Promise<MobileDraftStartResult>
  listPhotos(userId: string, id: string): Promise<DraftPhoto[]>
  capturePhotos(userId: string, id: string, captures: readonly DraftPhotoCapture[], max: number, visibleCount: number): Promise<DraftPhoto[]>
  markPhotoUploaded(userId: string, id: string, photoId: string): Promise<void>
  discardPhoto(userId: string, id: string, photoId: string): Promise<void>
} {
  async function transact<T>(userId: string, work: (records: IDBObjectStore, range: IDBKeyRange, photos: IDBObjectStore) => Promise<T>): Promise<T> {
    const prefix = draftStoragePrefix(userId)
    const range = options.keyRange.bound(prefix, prefix + '\uffff')
    const database = await open(options)
    try {
      const transaction = database.transaction([RECORDS, MIGRATIONS, PHOTOS], 'readwrite')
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
        const result = await work(records, range, transaction.objectStore(PHOTOS))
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

  function photoPrefix(userId: string, id: string) { return draftStorageKey(userId, id) + ':' }
  function photoKey(userId: string, id: string, photoId: string) { return photoPrefix(userId, id) + photoId }
  function photoRange(userId: string, id: string) {
    const prefix = photoPrefix(userId, id)
    return options.keyRange.bound(prefix, prefix + '\uffff')
  }
  async function readPhotos(photos: IDBObjectStore, userId: string, id: string): Promise<DraftPhoto[]> {
    const keys = await request(photos.getAllKeys(photoRange(userId, id)))
    const result: DraftPhoto[] = []
    for (const key of keys) {
      const value: unknown = await request(photos.get(key))
      if (!isDraftPhoto(value) || key !== photoKey(userId, id, value.id)) throw new Error('Foto local corrompida. Dados preservados.')
      result.push(value)
    }
    return result
  }
  async function requireEditing(records: IDBObjectStore, userId: string, id: string) {
    const draft = await read(records, userId, id)
    if (!draft || draft.payload.phase !== 'editing') throw new Error('Rascunho não está em edição. Foto preservada.')
    return draft
  }

  return {
    async startMobileDraft(input) {
      if (!isDraftPayload(input.payload)) throw new Error('Dados de rascunho não serializáveis.')
      const payload = JSON.parse(JSON.stringify(input.payload)) as ChecklistDraft['payload']
      const target = decodeMobileDraftSnapshot(payload)
      const { userId, id } = input
      // A busca e a criação usam a mesma transação readwrite, inclusive entre abas.
      return transact(userId, async (records, range, photos): Promise<MobileDraftStartResult> => {
        const list = await listRecords(records, range, userId)
        if (list.corruptedKeys.length || list.drafts.some(draft => draft.payload.phase !== 'editing')) {
          throw new Error('Há um envio pendente ou registro protegido. Verifique os rascunhos antes de iniciar.')
        }
        const matches = list.drafts.filter(draft => {
          // Não ignorar snapshots inválidos: não é possível identificar sua inspeção com segurança.
          const existing = decodeMobileDraftSnapshot(draft.payload)
          return existing.vehicleId === target.vehicleId && existing.profileCode === target.profileCode &&
            existing.contextId === target.contextId && existing.nature === target.nature
        })
        if (matches.length) return { kind: 'existing', drafts: matches }
        checkRevision(await read(records, userId, id), null)
        if ((await readPhotos(photos, userId, id)).length) throw new Error('Há fotos locais para esta identificação. Dados preservados.')
        const draft: ChecklistDraft = { version: 1, userId, id, revision: 1, updatedAt: new Date().toISOString(), payload }
        await request(records.add(JSON.stringify(draft), draftStorageKey(userId, id)))
        return { kind: 'created', draft }
      })
    },
    listPhotos(userId, id) {
      return transact(userId, async (records, _range, photos) => {
        const list = await readPhotos(photos, userId, id)
        if (!list.length) return list
        const draft = await read(records, userId, id)
        if (!draft || !list.every(photo => photoPathMatchesDraft(draft.payload, id, photo))) throw new Error('Foto local incompatível. Dados preservados.')
        return list
      })
    },
    capturePhotos(userId, id, captures, max, visibleCount) {
      return transact(userId, async (records, _range, photos) => {
        const draft = await requireEditing(records, userId, id)
        const batch = captures.map(capture => ({ ...capture, uploaded: false }))
        if (!batch.length || !batch.every(isDraftPhoto) || !batch.every(photo => sameSlot(photo.slot, batch[0].slot) && photoPathMatchesDraft(draft.payload, id, photo)) ||
          new Set(batch.map(photo => photo.id)).size !== batch.length || !Number.isSafeInteger(max) || max < 1 ||
          !Number.isSafeInteger(visibleCount) || visibleCount < 0) throw new Error('Lote de fotos inválido.')
        const slot = slotPhotos(draft.payload, batch[0].slot)
        if (!slot || Math.max(slot.length, visibleCount) + batch.length > max) throw new Error('Limite ou item de fotos inválido.')
        const pending = await readPhotos(photos, userId, id)
        if (pending.some(photo => sameSlot(photo.slot, batch[0].slot))) throw new Error('Recupere as fotos locais deste item antes de adicionar novas.')
        for (const photo of batch) await request(photos.add(photo, photoKey(userId, id, photo.id)))
        return batch
      })
    },
    markPhotoUploaded(userId, id, photoId) {
      return transact(userId, async (records, _range, photos) => {
        await requireEditing(records, userId, id)
        const value = (await readPhotos(photos, userId, id)).find(photo => photo.id === photoId)
        if (!value) throw new Error('Foto local não encontrada.')
        await request(photos.put({ ...value, uploaded: true }, photoKey(userId, id, photoId)))
      })
    },
    discardPhoto(userId, id, photoId) {
      return transact(userId, async (records, _range, photos) => {
        await requireEditing(records, userId, id)
        const value = (await readPhotos(photos, userId, id)).find(photo => photo.id === photoId)
        if (!value) throw new Error('Foto local não encontrada.')
        await request(photos.delete(photoKey(userId, id, photoId)))
      })
    },
    get(userId, id) { return transact(userId, records => read(records, userId, id)) },
    list(userId) { return transact(userId, (records, range) => listRecords(records, range, userId)) },
    async save(input, expectedRevision) {
      if (!isDraftPayload(input.payload)) throw new Error('Dados de rascunho não serializáveis.')
      // Capture the exact input before waiting on a transaction in another tab.
      const payload = JSON.parse(JSON.stringify(input.payload)) as ChecklistDraft['payload']
      const { userId, id } = input
      return transact(userId, async (records, range, photos) => {
        const current = await read(records, userId, id)
        checkRevision(current, expectedRevision)
        if (!current || (current.payload.phase === 'editing' && payload.phase === 'submitting')) {
          await assertNoOtherProtected(records, range, userId, id)
        }
        const pending = await readPhotos(photos, userId, id)
        for (const photo of pending) {
          if (photoAcknowledged(payload, photo)) await request(photos.delete(photoKey(userId, id, photo.id)))
          else if (payload.phase === 'submitting') throw new Error('Existem fotos locais sem confirmação. Recupere-as antes de enviar o checklist.')
        }
        const revision = (current?.revision ?? 0) + 1
        if (!Number.isSafeInteger(revision)) throw new Error('Limite de revisões atingido.')
        const draft: ChecklistDraft = { version: 1, userId, id, revision, updatedAt: new Date().toISOString(), payload }
        await request(records.put(JSON.stringify(draft), draftStorageKey(userId, id)))
        return draft
      })
    },
    remove(userId, id, expectedRevision) {
      return transact(userId, async (records, range, photos) => {
        const current = await read(records, userId, id)
        if (!current) throw new Error('Rascunho não encontrado.')
        checkRevision(current, expectedRevision)
        if (current.payload.phase === 'editing') await assertNoOtherProtected(records, range, userId, id)
        await readPhotos(photos, userId, id)
        await request(records.delete(draftStorageKey(userId, id)))
        await request(photos.delete(photoRange(userId, id)))
      })
    },
  }
}

/** Only the online draft consumers use this database. No silent fallback to the old store. */
export function getBrowserChecklistDraftRepository() {
  if (typeof window === 'undefined' || !window.indexedDB || !window.IDBKeyRange) {
    throw new Error('IndexedDB indisponível. Nenhum rascunho foi alterado.')
  }
  return createIndexedChecklistDraftRepository({ indexedDB: window.indexedDB, keyRange: window.IDBKeyRange, legacy: window.localStorage })
}

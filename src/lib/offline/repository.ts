import { getOfflineDatabase } from '@/lib/offline/database'
import {
  OPERATION_STAGE,
  PHOTO_SYNC_STATUS,
  SYNC_STATUS,
  type OfflineAnswer,
  type OfflineChecklist,
  type OfflineChecklistSubmission,
  type OfflineOperation,
  type OfflinePhoto,
  type OfflinePhotoOwner,
  type OfflineSnapshot,
} from '@/lib/offline/types'

export const OFFLINE_CHANGE_EVENT = 'trz:offline-change'

export function notifyOfflineChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OFFLINE_CHANGE_EVENT))
  }
}

const emitChange = notifyOfflineChange

function now() {
  return new Date().toISOString()
}

export async function storeSnapshot(
  snapshot: OfflineSnapshot,
  database = getOfflineDatabase()
) {
  await database.snapshots.put(snapshot)
  await database.metadata.put({
    key: 'active-user',
    value: snapshot.userId,
    updatedAt: now(),
  })
  emitChange()
  return snapshot
}

export async function listSnapshots(database = getOfflineDatabase()) {
  const activeUser = await database.metadata.get('active-user')
  const userId = typeof activeUser?.value === 'string' ? activeUser.value : null
  const snapshots = await database.snapshots.orderBy('syncedAt').reverse().toArray()

  return userId
    ? snapshots.filter((snapshot) => snapshot.userId === userId)
    : []
}

export async function createChecklistDraft(
  input: {
    snapshot: OfflineSnapshot
    driverId?: string
    km: number | null
  },
  database = getOfflineDatabase()
) {
  const existing = await database.checklists
    .where('vehicleId')
    .equals(input.snapshot.vehicleId)
    .and(
      (checklist) =>
        checklist.userId === input.snapshot.userId &&
        checklist.status === SYNC_STATUS.LOCAL_DRAFT
    )
    .first()

  if (existing) return existing

  const timestamp = now()
  const checklist: OfflineChecklist = {
    id: crypto.randomUUID(),
    operationId: crypto.randomUUID(),
    snapshotId: input.snapshot.id,
    userId: input.snapshot.userId,
    vehicleId: input.snapshot.vehicleId,
    driverId: input.driverId || null,
    nature: input.snapshot.payload.checklist.natureza,
    contextId: input.snapshot.payload.checklist.contexto.contexto_id,
    km: input.km,
    kmBaseline: input.snapshot.payload.checklist.veiculo.km_atual,
    currentStep: 0,
    generalNotes: '',
    inheritedValidationKeys: [],
    visualDamages: { modo: 'nao_informado', avarias: [] },
    status: SYNC_STATUS.LOCAL_DRAFT,
    createdAt: timestamp,
    updatedAt: timestamp,
    finalizedAt: null,
    syncedAt: null,
    frozenPayload: null,
    fingerprint: null,
    serverChecklistId: null,
  }

  const answers: OfflineAnswer[] = input.snapshot.payload.checklist.categorias
    .flatMap((category) => category.checklist_items)
    .filter((item) => !item.documento_central)
    .map((item) => ({
      id: `${checklist.id}:${item.id}`,
      checklistId: checklist.id,
      itemId: item.id,
      answer: null,
      notes: '',
      defectIds: [],
      defectContext: {},
      tires: [],
      updatedAt: timestamp,
    }))

  await database.transaction(
    'rw',
    database.checklists,
    database.answers,
    async () => {
      await database.checklists.add(checklist)
      await database.answers.bulkAdd(answers)
    }
  )

  emitChange()
  return checklist
}

export async function updateChecklistDraft(
  checklistId: string,
  patch: Partial<
    Pick<
      OfflineChecklist,
      | 'currentStep'
      | 'driverId'
      | 'km'
      | 'generalNotes'
      | 'inheritedValidationKeys'
      | 'visualDamages'
    >
  >,
  database = getOfflineDatabase()
) {
  const checklist = await database.checklists.get(checklistId)
  if (!checklist || checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
    throw new Error('O checklist já foi congelado e não pode mais ser alterado.')
  }

  await database.checklists.update(checklistId, {
    ...patch,
    updatedAt: now(),
  })
  emitChange()
}

export async function saveAnswer(
  answer: OfflineAnswer,
  database = getOfflineDatabase()
) {
  const checklist = await database.checklists.get(answer.checklistId)
  if (!checklist || checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
    throw new Error('O checklist já foi congelado e não aceita novas respostas.')
  }

  await database.transaction(
    'rw',
    database.answers,
    database.checklists,
    async () => {
      await database.answers.put({ ...answer, updatedAt: now() })
      await database.checklists.update(answer.checklistId, { updatedAt: now() })
    }
  )
  emitChange()
}

export async function addPhoto(
  input: {
    checklist: OfflineChecklist
    ownerType: OfflinePhotoOwner
    ownerId: string
    fileName: string
    mimeType: string
    blob: Blob
  },
  database = getOfflineDatabase()
) {
  if (input.checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
    throw new Error('O checklist já foi congelado e não aceita novas fotos.')
  }

  const photoId = crypto.randomUUID()
  const extension = input.mimeType === 'image/jpeg' ? 'jpg' : 'png'
  const storagePath = [
    input.checklist.vehicleId,
    `${input.checklist.nature}-offline-${input.checklist.id}`,
    input.ownerType.toLowerCase(),
    input.ownerId,
    `${photoId}.${extension}`,
  ].join('/')

  const photo: OfflinePhoto = {
    id: photoId,
    checklistId: input.checklist.id,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    storagePath,
    originalName: input.fileName,
    sizeBytes: input.blob.size,
    mimeType: input.mimeType,
    blob: input.blob,
    status: PHOTO_SYNC_STATUS.PENDING,
    createdAt: now(),
    uploadedAt: null,
    lastError: null,
  }

  await database.photos.add(photo)
  await database.checklists.update(input.checklist.id, { updatedAt: now() })
  emitChange()
  return photo
}

export async function removePhoto(
  checklistId: string,
  photoId: string,
  database = getOfflineDatabase()
) {
  const checklist = await database.checklists.get(checklistId)
  if (!checklist || checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
    throw new Error('O checklist já foi congelado e a foto precisa ser preservada.')
  }

  await database.photos.delete(photoId)
  await database.checklists.update(checklistId, { updatedAt: now() })
  emitChange()
}

export async function freezeChecklist(
  checklistId: string,
  submission: OfflineChecklistSubmission,
  fingerprint: string,
  database = getOfflineDatabase()
) {
  const timestamp = now()

  await database.transaction(
    'rw',
    database.checklists,
    database.operations,
    async () => {
      const checklist = await database.checklists.get(checklistId)
      if (!checklist) throw new Error('Checklist local não encontrado.')

      if (checklist.status !== SYNC_STATUS.LOCAL_DRAFT) {
        if (checklist.fingerprint === fingerprint) return
        throw new Error('O checklist já foi congelado com outro payload.')
      }

      const operation: OfflineOperation = {
        id: checklist.operationId,
        checklistId,
        userId: checklist.userId,
        type: 'FINALIZE_CHECKLIST',
        stage: OPERATION_STAGE.PHOTOS,
        status: SYNC_STATUS.PENDING_SYNC,
        attempts: 0,
        createdAt: timestamp,
        updatedAt: timestamp,
        lastAttemptAt: null,
        nextAttemptAt: null,
        errorKind: null,
        errorMessage: null,
      }

      await database.checklists.update(checklistId, {
        status: SYNC_STATUS.PENDING_SYNC,
        finalizedAt: submission.offline.finalized_at,
        updatedAt: timestamp,
        frozenPayload: submission,
        fingerprint,
      })
      await database.operations.put(operation)
    }
  )

  emitChange()
}

export async function recoverInterruptedSync(database = getOfflineDatabase()) {
  const operations = await database.operations
    .where('status')
    .equals(SYNC_STATUS.SYNCING)
    .toArray()
  const photos = await database.photos
    .where('status')
    .equals(PHOTO_SYNC_STATUS.UPLOADING)
    .toArray()

  await database.transaction(
    'rw',
    database.operations,
    database.checklists,
    database.photos,
    async () => {
      for (const operation of operations) {
        await database.operations.update(operation.id, {
          status: SYNC_STATUS.PENDING_SYNC,
          updatedAt: now(),
          errorMessage: 'Sincronização retomada após reinício da aplicação.',
        })
        await database.checklists.update(operation.checklistId, {
          status: SYNC_STATUS.PENDING_SYNC,
          updatedAt: now(),
        })
      }

      for (const photo of photos) {
        await database.photos.update(photo.id, {
          status: PHOTO_SYNC_STATUS.PENDING,
        })
      }
    }
  )

  if (operations.length || photos.length) emitChange()
}

export async function cleanupConfirmedPayload(
  checklistId: string,
  database = getOfflineDatabase()
) {
  const checklist = await database.checklists.get(checklistId)
  if (!checklist || checklist.status !== SYNC_STATUS.SYNCED) {
    throw new Error('A limpeza só é permitida após confirmação completa do servidor.')
  }

  await database.transaction(
    'rw',
    database.answers,
    database.photos,
    async () => {
      await database.answers.where('checklistId').equals(checklistId).delete()
      await database.photos.where('checklistId').equals(checklistId).delete()
    }
  )
  emitChange()
}

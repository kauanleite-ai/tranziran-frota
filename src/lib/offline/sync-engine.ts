import type { FrotaOfflineDatabase } from '@/lib/offline/database'
import {
  cleanupConfirmedPayload,
  notifyOfflineChange,
  recoverInterruptedSync,
} from '@/lib/offline/repository'
import {
  OPERATION_STAGE,
  PHOTO_SYNC_STATUS,
  SYNC_ERROR_KIND,
  SYNC_STATUS,
  type OfflineChecklistSubmission,
  type OfflinePhoto,
  type SyncErrorKind,
} from '@/lib/offline/types'

export type SyncFailure = {
  kind: SyncErrorKind
  message: string
}

export function classifySyncError(error: unknown): SyncFailure {
  const message = error instanceof Error ? error.message : String(error)
  const normalized = message.toLowerCase()

  if (
    normalized.includes('offline_conflict') ||
    normalized.includes('conflito') ||
    normalized.includes('template informado não pertence') ||
    normalized.includes('perfil do checklist não corresponde') ||
    normalized.includes('km do checklist')
  ) {
    return { kind: SYNC_ERROR_KIND.CONFLICT, message }
  }

  if (
    normalized.includes('usuário não autenticado') ||
    normalized.includes('usuario nao autenticado') ||
    normalized.includes('sessão inválida') ||
    normalized.includes('jwt') ||
    normalized.includes('401') ||
    normalized.includes('403')
  ) {
    return { kind: SYNC_ERROR_KIND.AUTH_REQUIRED, message }
  }

  if (
    normalized.includes('offline_permanent_error') ||
    normalized.includes('payload não corresponde') ||
    normalized.includes('validation') ||
    normalized.includes('obrigatório') ||
    normalized.includes('obrigatoria')
  ) {
    return { kind: SYNC_ERROR_KIND.PERMANENT_ERROR, message }
  }

  return { kind: SYNC_ERROR_KIND.RETRYABLE, message }
}

export type SyncDependencies = {
  database: FrotaOfflineDatabase
  isOnline: () => boolean
  uploadPhoto: (photo: OfflinePhoto) => Promise<void>
  submitChecklist: (
    payload: OfflineChecklistSubmission
  ) => Promise<{ checklistId: string }>
  now: () => Date
}

function retryAt(attempt: number, date: Date) {
  const delaySeconds = Math.min(300, 2 ** Math.min(attempt, 8))
  return new Date(date.getTime() + delaySeconds * 1000).toISOString()
}

export async function runPendingSync(
  dependencies: SyncDependencies,
  options: { force?: boolean } = {}
) {
  const { database } = dependencies
  await recoverInterruptedSync(database)

  if (!dependencies.isOnline()) return { processed: 0, synced: 0 }

  const candidates = await database.operations
    .filter(
      (operation) =>
        operation.status === SYNC_STATUS.PENDING_SYNC ||
        operation.status === SYNC_STATUS.SYNC_ERROR
    )
    .sortBy('createdAt')

  let processed = 0
  let synced = 0

  for (const operation of candidates) {
    const currentTime = dependencies.now()
    if (
      !options.force &&
      operation.nextAttemptAt &&
      new Date(operation.nextAttemptAt) > currentTime
    ) {
      continue
    }

    processed += 1
    const attempts = operation.attempts + 1
    const attemptAt = currentTime.toISOString()

    await database.transaction(
      'rw',
      database.operations,
      database.checklists,
      async () => {
        await database.operations.update(operation.id, {
          status: SYNC_STATUS.SYNCING,
          attempts,
          lastAttemptAt: attemptAt,
          updatedAt: attemptAt,
          errorKind: null,
          errorMessage: null,
        })
        await database.checklists.update(operation.checklistId, {
          status: SYNC_STATUS.SYNCING,
          updatedAt: attemptAt,
        })
      }
    )
    notifyOfflineChange()

    try {
      const checklist = await database.checklists.get(operation.checklistId)
      if (!checklist?.frozenPayload) {
        throw new Error(
          'OFFLINE_PERMANENT_ERROR: payload congelado não encontrado.'
        )
      }

      const photos = await database.photos
        .where('checklistId')
        .equals(operation.checklistId)
        .sortBy('createdAt')

      for (const photo of photos) {
        if (photo.status === PHOTO_SYNC_STATUS.UPLOADED) continue
        if (!dependencies.isOnline()) throw new Error('Dispositivo offline.')

        await database.photos.update(photo.id, {
          status: PHOTO_SYNC_STATUS.UPLOADING,
          lastError: null,
        })
        notifyOfflineChange()

        try {
          await dependencies.uploadPhoto(photo)
          await database.photos.update(photo.id, {
            status: PHOTO_SYNC_STATUS.UPLOADED,
            uploadedAt: dependencies.now().toISOString(),
            lastError: null,
          })
        } catch (photoError) {
          const message =
            photoError instanceof Error ? photoError.message : String(photoError)
          await database.photos.update(photo.id, {
            status: PHOTO_SYNC_STATUS.PENDING,
            lastError: message,
          })
          throw photoError
        }
      }

      await database.operations.update(operation.id, {
        stage: OPERATION_STAGE.DATABASE,
        updatedAt: dependencies.now().toISOString(),
      })
      notifyOfflineChange()

      const result = await dependencies.submitChecklist(checklist.frozenPayload)
      const confirmedAt = dependencies.now().toISOString()

      await database.transaction(
        'rw',
        database.operations,
        database.checklists,
        async () => {
          await database.operations.update(operation.id, {
            stage: OPERATION_STAGE.CONFIRMED,
            status: SYNC_STATUS.SYNCED,
            updatedAt: confirmedAt,
            nextAttemptAt: null,
            errorKind: null,
            errorMessage: null,
          })
          await database.checklists.update(operation.checklistId, {
            status: SYNC_STATUS.SYNCED,
            syncedAt: confirmedAt,
            updatedAt: confirmedAt,
            serverChecklistId: result.checklistId,
          })
        }
      )

      await cleanupConfirmedPayload(operation.checklistId, database)
      synced += 1
      notifyOfflineChange()
    } catch (error) {
      const failure = classifySyncError(error)
      const failedAt = dependencies.now()
      const status =
        failure.kind === SYNC_ERROR_KIND.CONFLICT
          ? SYNC_STATUS.CONFLICT
          : SYNC_STATUS.SYNC_ERROR

      await database.transaction(
        'rw',
        database.operations,
        database.checklists,
        database.photos,
        async () => {
          if (failure.message.includes('CHECKLIST_ROLLED_BACK:')) {
            await database.photos.where('checklistId').equals(operation.checklistId)
              .modify({ status: PHOTO_SYNC_STATUS.PENDING, uploadedAt: null, lastError: null })
          }
          await database.operations.update(operation.id, {
            status,
            updatedAt: failedAt.toISOString(),
            nextAttemptAt:
              failure.kind === SYNC_ERROR_KIND.RETRYABLE
                ? retryAt(attempts, failedAt)
                : null,
            errorKind: failure.kind,
            errorMessage: failure.message,
          })
          await database.checklists.update(operation.checklistId, {
            status,
            updatedAt: failedAt.toISOString(),
          })
        }
      )
      notifyOfflineChange()
    }
  }

  return { processed, synced }
}

import Dexie, { type Table } from 'dexie'

import type {
  OfflineAnswer,
  OfflineChecklist,
  OfflineOperation,
  OfflinePhoto,
  OfflineSnapshot,
  SyncMetadata,
} from '@/lib/offline/types'

export const OFFLINE_DATABASE_NAME = 'tranziran-frota-offline'

export class FrotaOfflineDatabase extends Dexie {
  snapshots!: Table<OfflineSnapshot, string>
  checklists!: Table<OfflineChecklist, string>
  answers!: Table<OfflineAnswer, string>
  photos!: Table<OfflinePhoto, string>
  operations!: Table<OfflineOperation, string>
  metadata!: Table<SyncMetadata, string>

  constructor(
    name = OFFLINE_DATABASE_NAME,
    options?: ConstructorParameters<typeof Dexie>[1]
  ) {
    super(name, options)

    this.version(1).stores({
      snapshots:
        'id, userId, vehicleId, profileCode, templateVersionId, syncedAt',
      checklists:
        'id, operationId, snapshotId, userId, vehicleId, status, updatedAt',
      answers: 'id, checklistId, itemId, updatedAt, &[checklistId+itemId]',
      photos:
        'id, checklistId, ownerType, ownerId, status, createdAt, [checklistId+ownerType+ownerId]',
      operations:
        'id, &checklistId, userId, status, stage, nextAttemptAt, updatedAt',
      metadata: 'key, updatedAt',
    })
  }
}

let browserDatabase: FrotaOfflineDatabase | null = null

export function getOfflineDatabase() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB não está disponível neste ambiente.')
  }

  if (!browserDatabase) {
    browserDatabase = new FrotaOfflineDatabase()
  }

  return browserDatabase
}

export function closeOfflineDatabase() {
  browserDatabase?.close()
  browserDatabase = null
}
